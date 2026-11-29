import type { AppView, VisualTheme } from '../types/accessibility';

export interface VoiceCommandCallbacks {
  onNavigateView: (view: AppView) => void;
  onGoBack: () => void;
  onFinishOnboarding: () => void;
  onSetTheme: (theme: VisualTheme) => void;
  onReadPage: () => void;
  onStopSpeaking: () => void;
  onDisableVoiceover: () => void;
}

export interface VoiceCommandResult {
  handled: boolean;
  feedback: string;
}

/**
 * Strips Greek diacritics/accents, lowercases, and normalizes punctuation
 * for resilient Greek speech recognition matching.
 */
export function normalizeGreek(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[.,!?;:«»"'()[\]-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Checks if the spoken transcript contains the Greek/English trigger word "ΣΤΟΠ" / "STOP".
 * Returns the text spoken BEFORE the trigger word so it can be executed immediately.
 */
export function extractCommandBeforeStop(rawText: string): {
  triggered: boolean;
  commandBeforeStop: string;
} {
  // Match standalone "στοπ" / "στόπ" / "stop" (with optional punctuation)
  const stopRegex = /(?:^|[\s.,!?;:«»"'-])(στοπ|στόπ|stop)(?:$|[\s.,!?;:«»"'-])/i;
  const match = stopRegex.exec(rawText);
  if (!match) {
    return { triggered: false, commandBeforeStop: rawText.trim() };
  }
  const before = rawText.slice(0, match.index).trim();
  return { triggered: true, commandBeforeStop: before };
}

/**
 * Strips Greek imperative/filler phrases like "πάτησε το κουμπί", "πάτα", "άνοιξε",
 * "θέλω να", "επέλεξε", articles ("το", "την", "στο") so button names match reliably.
 */
function stripCommandFillers(norm: string): string {
  let cleaned = norm;
  const leadingPhrases = [
    /^θελω να\s+/,
    /^μπορεις να\s+/,
    /^κανε κλικ\s+/,
    /^πατησε\s+/,
    /^πατα\s+/,
    /^κλικ\s+/,
    /^ανοιξε\s+/,
    /^πηγαινε\s+/,
    /^πας\s+/,
    /^μεταβαση\s+/,
    /^επελεξε\s+/,
    /^διαλεξε\s+/,
    /^βαλε\s+/,
    /^ενεργοποιησε\s+/,
    /^απενεργοποιησε\s+/,
    /^δειξε\s+/,
    /^σε\s+/,
    /^στο\s+/,
    /^στην\s+/,
    /^στη\s+/,
    /^στον\s+/,
    /^στα\s+/,
    /^το κουμπι\s+/,
    /^κουμπι\s+/,
    /^την επιλογη\s+/,
    /^επιλογη\s+/,
    /^την καρτα\s+/,
    /^το\s+/,
    /^την\s+/,
    /^τη\s+/,
    /^τον\s+/,
    /^τα\s+/,
    /^τις\s+/,
    /^τους\s+/,
    /^μου\s+/,
  ];

  // Apply repeatedly to peel layered phrasing like "θέλω να πατήσεις το κουμπί συνέχεια"
  for (let pass = 0; pass < 5; pass++) {
    const before = cleaned;
    for (const rx of leadingPhrases) {
      cleaned = cleaned.replace(rx, '').trim();
    }
    if (cleaned === before) break;
  }

  return cleaned;
}

function setReactInputValue(el: HTMLInputElement | HTMLTextAreaElement, nextValue: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function isElementVisible(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function getClickableLabel(el: HTMLElement): string {
  const ariaLabel = el.getAttribute('aria-label') || '';
  const textContent = el.textContent || '';
  return (textContent.trim() || ariaLabel.trim()).replace(/\s+/g, ' ').trim();
}

function findMatchingVisibleButton(normalizedSpoken: string): HTMLElement | null {
  const stripped = stripCommandFillers(normalizedSpoken);
  const candidates = [stripped, normalizedSpoken].filter((s) => s.length >= 2);
  if (!candidates.length) return null;

  // Search ALL visible interactive buttons/tabs/switches across the ENTIRE document
  // (including TopBar, BottomDock, Onboarding, and #main-content), excluding only the VoiceoverBar itself.
  const allButtons = Array.from(
    document.querySelectorAll<HTMLElement>('button, [role="button"], [role="tab"], [role="switch"]')
  ).filter((el) => {
    if ((el as HTMLButtonElement).disabled) return false;
    if (el.closest('[data-voiceover-bar="true"]')) return false;
    return isElementVisible(el);
  });

  let bestBtn: HTMLElement | null = null;
  let bestScore = 0;

  for (const btn of allButtons) {
    const labelText = normalizeGreek(btn.textContent || '');
    const ariaText = normalizeGreek(btn.getAttribute('aria-label') || '');
    const labels = [labelText, ariaText].filter((l) => l.length > 0);
    if (!labels.length) continue;

    for (const spoken of candidates) {
      const spokenWords = spoken.split(' ').filter((w) => w.length >= 2);

      for (const normLabel of labels) {
        // Exact match
        if (normLabel === spoken) {
          return btn;
        }

        // Prefix/startsWith match (e.g. "συνεχεια" matches "συνεχεια 1 3")
        if (normLabel.startsWith(spoken) && spoken.length >= 3) {
          const score = 95 + spoken.length;
          if (score > bestScore) {
            bestScore = score;
            bestBtn = btn;
          }
          continue;
        }

        // Substring match
        if (normLabel.length >= 3 && spoken.includes(normLabel)) {
          const score = 85 + normLabel.length;
          if (score > bestScore) {
            bestScore = score;
            bestBtn = btn;
          }
          continue;
        }

        if (spoken.length >= 3 && normLabel.includes(spoken)) {
          const score = 78 + spoken.length;
          if (score > bestScore) {
            bestScore = score;
            bestBtn = btn;
          }
          continue;
        }

        // Fuzzy Greek stem / word overlap match
        if (spokenWords.length > 0) {
          const labelWords = normLabel.split(' ').filter((w) => w.length >= 2);
          const matches = spokenWords.filter((sw) =>
            labelWords.some(
              (lw) =>
                lw === sw ||
                (sw.length >= 4 && lw.startsWith(sw.slice(0, Math.max(4, sw.length - 1)))) ||
                (lw.length >= 4 && sw.startsWith(lw.slice(0, Math.max(4, lw.length - 1))))
            )
          );
          if (matches.length > 0) {
            const ratio = matches.length / Math.max(spokenWords.length, labelWords.length);
            const score = Math.round(ratio * 68) + matches.length * 10;
            if (score >= 38 && score > bestScore) {
              bestScore = score;
              bestBtn = btn;
            }
          }
        }
      }
    }
  }

  return bestBtn;
}

function getPrimaryVisibleInput(): HTMLInputElement | HTMLTextAreaElement | null {
  const active = document.activeElement;
  if (
    (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) &&
    active.type !== 'file' &&
    active.type !== 'range' &&
    isElementVisible(active)
  ) {
    return active;
  }

  const mainEl = document.getElementById('main-content') || document.body;
  const textarea = Array.from(mainEl.querySelectorAll('textarea')).find(
    (el) => isElementVisible(el) && !el.disabled
  );
  if (textarea) return textarea;

  const textInput = Array.from(
    mainEl.querySelectorAll<HTMLInputElement>('input[type="text"], input:not([type])')
  ).find((el) => isElementVisible(el) && !el.disabled);

  return textInput || null;
}

/**
 * Executes a spoken Greek voice command (captured before the user said "ΣΤΟΠ").
 */
export function executeVoiceCommand(
  rawTranscript: string,
  isOnboarding: boolean,
  callbacks: VoiceCommandCallbacks
): VoiceCommandResult {
  const trimmed = rawTranscript.trim();
  const norm = normalizeGreek(trimmed);
  const core = stripCommandFillers(norm);

  if (!norm) {
    callbacks.onStopSpeaking();
    return { handled: true, feedback: 'Παύση.' };
  }

  // 1. Voiceover self-control commands
  if (core === 'παυση' || core === 'σταματα' || core === 'σιωπη' || core === 'ησυχια') {
    callbacks.onStopSpeaking();
    return { handled: true, feedback: 'Παύση φωνητικής ανάγνωσης.' };
  }

  if (
    core.includes('διαβασε σελιδα') ||
    core === 'διαβασε' ||
    core === 'επαναληψη' ||
    core.includes('τι γραφει')
  ) {
    callbacks.onReadPage();
    return { handled: true, feedback: 'Ανάγνωση σελίδας.' };
  }

  if (core.includes('κλεισε φωνη') || core.includes('απενεργοποιηση φωνη')) {
    callbacks.onDisableVoiceover();
    return { handled: true, feedback: 'Απενεργοποίηση φωνητικής ανάγνωσης.' };
  }

  // 2. Explicit dictation prefix: "Γράψε ..."
  const writeMatch = trimmed.match(/^(?:γράψε|γραψε|σημείωσε|σημειωσε|πρόσθεσε|προσθεσε)\s+(.+)$/i);
  if (writeMatch?.[1]) {
    const textToWrite = writeMatch[1].trim();
    const input = getPrimaryVisibleInput();
    if (input) {
      const nextVal = input.value ? `${input.value} ${textToWrite}` : textToWrite;
      setReactInputValue(input, nextVal);
      input.focus();
      return { handled: true, feedback: `Έγραψα: «${textToWrite}»` };
    }
  }

  // 3. Theme commands
  if (core.includes('σκοτεινο') || core === 'dark') {
    callbacks.onSetTheme('dark');
    return { handled: true, feedback: 'Ενεργοποιήθηκε το σκοτεινό θέμα.' };
  }
  if (core.includes('φωτεινο') || core === 'light') {
    callbacks.onSetTheme('light');
    return { handled: true, feedback: 'Ενεργοποιήθηκε το φωτεινό θέμα.' };
  }
  if (core.includes('ηπιο')) {
    callbacks.onSetTheme('calm');
    return { handled: true, feedback: 'Ενεργοποιήθηκε το ήπιο θέμα.' };
  }
  if (core.includes('υψηλη αντιθεση')) {
    callbacks.onSetTheme('high-contrast');
    return { handled: true, feedback: 'Ενεργοποιήθηκε η υψηλή αντίθεση.' };
  }

  // 4. First try matching ANY currently visible button on screen!
  //    (Handles "Συνέχεια", "Skip", "Παράλειψη", "Όραση", "Ακοή", "Μεγάλα γράμματα",
  //     "Εξήγηση", "Κάρτες Ανάγνωσης", "Επίλυση βήμα-βήμα", "Χαμηλή", "Επόμενο", etc.)
  const visibleMatch = findMatchingVisibleButton(norm);
  if (visibleMatch) {
    const label = getClickableLabel(visibleMatch);
    visibleMatch.scrollIntoView({ behavior: 'smooth', block: 'center' });
    visibleMatch.click();
    return { handled: true, feedback: `Πάτησα: «${label}»` };
  }

  // 5. Global route navigation commands (work even if the destination button isn't on current screen)
  const goTo = (view: AppView, label: string): VoiceCommandResult => {
    if (isOnboarding) {
      callbacks.onFinishOnboarding();
    }
    callbacks.onNavigateView(view);
    return { handled: true, feedback: `Άνοιγμα: ${label}` };
  };

  if (core === 'αρχικη' || core.includes('αρχικη οθονη') || core === 'σπιτι' || core === 'home') {
    return goTo('home', 'Αρχική οθόνη');
  }
  if (core.includes('καθοδηγησε') || core.includes('καθοδηγηση')) {
    return goTo('start', 'Καθοδήγησέ με');
  }
  if (core.includes('οργανωση χρονου') || core.includes('οργανωση') || core.includes('εχω χαθει')) {
    return goTo('lost', 'Οργάνωση χρόνου');
  }
  if (core.includes('βοηθεια μελετης') || core.includes('μελετη') || core === 'διαβασμα') {
    return goTo('read', 'Βοήθεια Μελέτης');
  }
  if (core.includes('λιστα εργασιων') || core === 'λιστα' || core === 'εργασιες') {
    return goTo('todo', 'Λίστα Εργασιών');
  }
  if (core.includes('buddy') || core.includes('μπαντι') || core.includes('μπατι') || core.includes('βοηθος')) {
    return goTo('buddy', 'Ο Buddy μου');
  }
  if (core.includes('ερωτηματολογιο')) {
    if (isOnboarding) {
      callbacks.onFinishOnboarding();
    }
    callbacks.onNavigateView('survey');
    return { handled: true, feedback: 'Άνοιγμα ερωτηματολογίου' };
  }
  if (core.includes('εξατομικευση') || core.includes('ρυθμισεις') || core.includes('προφιλ')) {
    return goTo('personalise', 'Εξατομίκευση Εμπειρίας');
  }
  if (core.includes('απορρητο') || core.includes('δεδομενα')) {
    return goTo('privacy', 'Απόρρητο και Δεδομένα');
  }
  if (core === 'πισω' || core === 'επιστροφη' || core === 'back') {
    if (isOnboarding) {
      const backBtn = findMatchingVisibleButton('προηγουμενο βημα');
      if (backBtn) {
        backBtn.click();
        return { handled: true, feedback: 'Προηγούμενο βήμα.' };
      }
    } else {
      callbacks.onGoBack();
      return { handled: true, feedback: 'Επιστροφή πίσω.' };
    }
  }

  // 6. If a text input / textarea is visible and the user spoke a phrase, dictate directly into it!
  const visibleInput = getPrimaryVisibleInput();
  if (visibleInput && core.split(' ').length >= 2) {
    const nextVal = visibleInput.value ? `${visibleInput.value} ${trimmed}` : trimmed;
    setReactInputValue(visibleInput, nextVal);
    return { handled: true, feedback: `Καταχωρήθηκε κείμενο: «${trimmed}»` };
  }

  return {
    handled: false,
    feedback: `Δεν βρέθηκε κουμπί για «${trimmed}». Δοκίμασε π.χ. «Πάτησε Συνέχεια ΣΤΟΠ» ή «Αρχική ΣΤΟΠ».`,
  };
}
