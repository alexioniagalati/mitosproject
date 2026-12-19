import {
  DEFAULT_LIFT_ME_UP,
  type LiftMeUpMode,
  type LiftMeUpPreferences,
  type LiftMeUpTone,
} from '../types/accessibility';

export interface LiftMeUpMessageCard {
  mode: LiftMeUpMode;
  tone: LiftMeUpTone;
  pageSubtitle: string;
  kicker: string;
  headline: string;
  body: string;
  whyReasons: Array<{ label: string; detail: string }>;
}

export const LIFT_TONES: Array<{ id: LiftMeUpTone; label: string }> = [
  { id: 'gentle', label: 'Ήπιος' },
  { id: 'direct', label: 'Άμεσος' },
  { id: 'playful', label: 'Παιχνιδιάρικος' },
];

export const LIFT_MODES: Array<{
  id: LiftMeUpMode;
  title: string;
  subtitle: string;
}> = [
  {
    id: 'reassurance',
    title: 'Καθησυχασμός',
    subtitle: 'Μια πιο απαλή στιγμή για μια δύσκολη μέρα.',
  },
  {
    id: 'motivation',
    title: 'Κίνητρο',
    subtitle: 'Μια μικρή ώθηση προς όσα έχουν σημασία για σένα.',
  },
  {
    id: 'one-small-step',
    title: 'Ένα μικρό βήμα',
    subtitle: 'Κάτι μικρό, συνδεδεμένο με τον στόχο σου.',
  },
];

const CURATED_DEFAULT_CARDS: Record<
  LiftMeUpMode,
  Record<LiftMeUpTone, { headline: string; body: string }>
> = {
  reassurance: {
    gentle: {
      headline: 'Μπορείς να πας απαλά σήμερα.',
      body: 'Μοιράστηκες ότι το ξεκίνημα είναι δύσκολο. Ο στόχος σου για τη μελέτη χωράει και πιο αργές μέρες. Σήμερα, ακόμα και το να ανοίξεις τις σημειώσεις σου αρκεί. Η ξεκούραση είναι επίσης επιλογή.',
    },
    direct: {
      headline: 'Και μια πιο αργή μέρα μετράει.',
      body: 'Ένα δύσκολο ξεκίνημα δεν σβήνει την προσπάθειά σου. Θέλεις μια διαχειρίσιμη ρουτίνα μελέτης. Διάλεξε έναν ρυθμό που αντέχεις σήμερα· ένα μικρό ξεκίνημα ή ένα διάλειμμα είναι δική σου επιλογή.',
    },
    playful: {
      headline: 'Και οι μέρες χαμηλής μπαταρίας μετράνε.',
      body: 'Ακόμα και το καλύτερο πλάνο μελέτης έχει μέρες με χαμηλή μπαταρία. Το ξεκίνημα είναι το δύσκολο κομμάτι, οπότε μια απαλή αρχή είναι καλοδεχούμενη. Ένα ανοιχτό τετράδιο ή μια καλή παύση μετράνε σήμερα.',
    },
  },
  motivation: {
    gentle: {
      headline: 'Μια μικρή αρχή μετράει.',
      body: 'Θέλεις η μελέτη να είναι διαχειρίσιμη, και το ξεκίνημα είναι το πιο απαιτητικό βήμα. Άνοιξε τις σημειώσεις σου και διάλεξε μία μόνο ερώτηση. Μπορείς να αποφασίσεις τι θα κάνεις μετά από αυτό.',
    },
    direct: {
      headline: 'Ξεκίνα με μία ερώτηση.',
      body: 'Στόχος σου είναι μια ρουτίνα μελέτης στην οποία μπορείς να επιστρέφεις. Ξεκίνα με μία ερώτηση και πέντε λεπτά. Σταμάτα εκεί ή συνέχισε μόνο αν έχεις ενέργεια.',
    },
    playful: {
      headline: 'Μια μικροσκοπική αποστολή μελέτης.',
      body: 'Η σημερινή αποστολή μπορεί να είναι μικρή: άνοιξε τις σημειώσεις, βρες μία ερώτηση, δώσε της πέντε λεπτά. Μας είπες ότι το ξεκίνημα είναι το δύσκολο. Αυτή είναι η μικρή σου είσοδος.',
    },
  },
  'one-small-step': {
    gentle: {
      headline: 'Μία ερώτηση. Πέντε λεπτά.',
      body: 'Άνοιξε τις σημειώσεις σου και διάλεξε μία ερώτηση. Αυτό είναι ένα ξεκίνημα πέντε λεπτών προς τη συνήθεια μελέτης που θέλεις. Μετά, διάλεξε εσύ αν θέλεις να συνεχίσεις.',
    },
    direct: {
      headline: 'Ορίστε το επόμενο βήμα σου.',
      body: 'Βάλε στην άκρη πέντε λεπτά. Άνοιξε τις σημειώσεις σου. Διάλεξε μία ερώτηση. Δούλεψε πάνω σε αυτή μέχρι να περάσουν τα πέντε λεπτά και μετά αποφάσισε τι νιώθεις διαχειρίσιμο.',
    },
    playful: {
      headline: 'Η πεντάλεπτη αποστολή σου.',
      body: 'Η μίνι αποστολή σου: μία ερώτηση, πέντε λεπτά και πλήρης άδεια για παύση. Ακόμα και το να ανοίξεις τις σημειώσεις είναι μέρος της αποστολής, ειδικά όταν το ξεκίνημα είναι το δύσκολο.',
    },
  },
};

export function isDefaultStudyGoal(goal: string): boolean {
  const normalized = goal.trim().toLowerCase();
  return (
    normalized === DEFAULT_LIFT_ME_UP.goalText.toLowerCase() ||
    normalized === 'make studying feel manageable'
  );
}

export function isDefaultHurdle(hurdle: string): boolean {
  const normalized = hurdle.trim().toLowerCase();
  return (
    normalized === DEFAULT_LIFT_ME_UP.whatFeelsHardText.toLowerCase() ||
    normalized === 'getting started feels hardest'
  );
}

export function getDisplayGoalText(goal: string): string {
  const trimmed = goal.trim();
  if (!trimmed || isDefaultStudyGoal(trimmed)) {
    return DEFAULT_LIFT_ME_UP.goalText;
  }
  return trimmed;
}

export function getDisplayHurdleText(hurdle: string): string {
  const trimmed = hurdle.trim();
  if (!trimmed || isDefaultHurdle(trimmed)) {
    return DEFAULT_LIFT_ME_UP.whatFeelsHardText;
  }
  return trimmed;
}

function lowercaseFirst(str: string): string {
  const trimmed = str.trim().replace(/[.!?·;]+$/, '');
  if (!trimmed) return '';
  return trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
}

/**
 * Generates an instant, consent-respecting Greek Lift me up card tailored to
 * the user's chosen mode, tone, and active personalisation toggles.
 */
export function buildLiftMeUpCard(
  mode: LiftMeUpMode,
  tone: LiftMeUpTone,
  prefs: LiftMeUpPreferences
): LiftMeUpMessageCard {
  const goalActive = prefs.useGoal && prefs.goalText.trim().length > 0;
  const hardActive = prefs.useWhatFeelsHard && prefs.whatFeelsHardText.trim().length > 0;
  const interestsActive = prefs.useInterests && prefs.interestsText.trim().length > 0;
  const winsActive = prefs.useSmallWins && prefs.smallWins.length > 0;

  const latestWin = winsActive ? prefs.smallWins[0] : '';
  const cleanGoal = getDisplayGoalText(prefs.goalText).replace(/[.!?·;]+$/, '');
  const cleanHard = getDisplayHurdleText(prefs.whatFeelsHardText).replace(/[.!?·;]+$/, '');
  const cleanInterest = prefs.interestsText.trim().replace(/[.!?·;]+$/, '');

  const usesExactDefaultProfile =
    goalActive &&
    hardActive &&
    !interestsActive &&
    !winsActive &&
    isDefaultStudyGoal(cleanGoal) &&
    isDefaultHurdle(cleanHard);

  const kicker = goalActive
    ? isDefaultStudyGoal(cleanGoal)
      ? 'Για τον στόχο μελέτης σου'
      : 'Για τον στόχο σου'
    : mode === 'reassurance'
    ? 'Μια πιο απαλή στιγμή'
    : mode === 'motivation'
    ? 'Για σήμερα'
    : 'Ένα ήπιο βήμα';

  const pageSubtitle =
    mode === 'reassurance'
      ? goalActive
        ? 'Μια πιο απαλή υπενθύμιση, προσαρμοσμένη στους στόχους σου.'
        : 'Μια πιο απαλή υπενθύμιση, στον δικό σου ρυθμό.'
      : mode === 'motivation'
      ? 'Μια μικρή ώθηση προς όσα έχουν σημασία για σένα.'
      : goalActive
      ? isDefaultStudyGoal(cleanGoal)
        ? 'Κάτι μικρό, συνδεδεμένο με τον στόχο μελέτης σου.'
        : 'Κάτι μικρό, συνδεδεμένο με τον στόχο σου.'
      : 'Κάτι μικρό που μπορείς να δοκιμάσεις στον δικό σου ρυθμό.';

  const whyReasons: Array<{ label: string; detail: string }> = [
    {
      label: 'Είδος υποστήριξης',
      detail:
        mode === 'reassurance'
          ? 'Καθησυχασμός — εστίαση στην ηρεμία χωρίς πίεση'
          : mode === 'motivation'
          ? 'Κίνητρο — μια ήπια ώθηση προς όσα σε ενδιαφέρουν'
          : 'Ένα μικρό βήμα — μια συγκεκριμένη αρχή 5 λεπτών',
    },
    {
      label: 'Τόνος',
      detail:
        tone === 'gentle'
          ? 'Ήπιος — ήρεμη, καθησυχαστική διατύπωση χωρίς βιασύνη'
          : tone === 'direct'
          ? 'Άμεσος — καθαρή, πρακτική και γειωμένη διατύπωση'
          : 'Παιχνιδιάρικος — ανάλαφρο, φιλικό ύφος χωρίς πίεση',
    },
  ];

  if (goalActive) {
    whyReasons.push({ label: 'Ο στόχος μου (Ενεργό)', detail: cleanGoal });
  }
  if (hardActive) {
    whyReasons.push({ label: 'Τι με δυσκολεύει (Ενεργό)', detail: cleanHard });
  }
  if (interestsActive) {
    whyReasons.push({ label: 'Τα ενδιαφέροντά μου (Ενεργό)', detail: cleanInterest });
  }
  if (winsActive) {
    whyReasons.push({
      label: 'Μικρές επιτυχίες (Ενεργό)',
      detail: `Πρόσφατη επιτυχία: «${latestWin}»`,
    });
  }
  if (!goalActive && !hardActive && !interestsActive && !winsActive) {
    whyReasons.push({
      label: 'Εξατομίκευση',
      detail: 'Όλες οι προσωπικές επιλογές είναι ανενεργές, οπότε το μήνυμα είναι γενικό.',
    });
  }

  if (usesExactDefaultProfile) {
    const curated = CURATED_DEFAULT_CARDS[mode][tone];
    return {
      mode,
      tone,
      pageSubtitle,
      kicker,
      headline: curated.headline,
      body: curated.body,
      whyReasons,
    };
  }

  const baseHeadline = CURATED_DEFAULT_CARDS[mode][tone].headline;
  const parts: string[] = [];

  if (mode === 'reassurance') {
    if (tone === 'gentle') {
      if (hardActive) parts.push(`Μοιράστηκες ότι ${lowercaseFirst(cleanHard)}.`);
      if (goalActive) {
        parts.push(`Ο στόχος σου («${cleanGoal}») χωράει και πιο αργές μέρες.`);
      } else {
        parts.push('Σήμερα μπορεί να είναι μια πιο αργή μέρα χωρίς να χάνεις τον ρυθμό σου.');
      }
      parts.push('Ένα μικροσκοπικό βήμα — ή ένα πραγματικό διάλειμμα — αρκεί για σήμερα.');
    } else if (tone === 'direct') {
      if (hardActive) {
        parts.push(`Ακόμα κι όταν ${lowercaseFirst(cleanHard)}, μια δύσκολη αρχή δεν ακυρώνει την προσπάθειά σου.`);
      }
      if (goalActive) {
        parts.push(`Δουλεύεις προς τον στόχο σου: ${lowercaseFirst(cleanGoal)}.`);
      }
      parts.push('Διάλεξε τον ρυθμό που αντέχεις σήμερα· ένα μικρό ξεκίνημα ή μια παύση είναι δική σου επιλογή.');
    } else {
      if (goalActive) {
        parts.push(`Ακόμα και ένα καλό πλάνο για «${cleanGoal}» έχει μέρες χαμηλής μπαταρίας.`);
      } else {
        parts.push('Ακόμα και οι πιο σταθερές ρουτίνες έχουν μέρες χαμηλής μπαταρίας.');
      }
      if (hardActive) parts.push(`Αφού ${lowercaseFirst(cleanHard)}, μια απαλή αρχή είναι καλοδεχούμενη.`);
      parts.push('Μια γρήγορη ματιά ή μια σωστή φόρτιση μετράνε σήμερα.');
    }
  } else if (mode === 'motivation') {
    if (tone === 'gentle') {
      if (goalActive) parts.push(`Ο στόχος σου είναι: ${lowercaseFirst(cleanGoal)}.`);
      if (hardActive) parts.push(`Επειδή ${lowercaseFirst(cleanHard)}, κράτησε το πρώτο βήμα πολύ ελαφρύ.`);
      parts.push('Άνοιξε μόνο ένα μικρό κομμάτι και αποφάσισε για τη συνέχεια μόνο αφού ξεκινήσεις.');
    } else if (tone === 'direct') {
      if (goalActive) parts.push(`Στόχος σου είναι: ${lowercaseFirst(cleanGoal)}.`);
      parts.push('Ξεκίνα με ένα ξεκάθαρο κομμάτι για πέντε λεπτά. Σταμάτα εκεί ή συνέχισε αν έχεις ενέργεια.');
    } else {
      parts.push('Η σημερινή αποστολή μπορεί να είναι μικροσκοπική: διάλεξε ένα μικρό κομμάτι και δώσε του πέντε λεπτά.');
      if (hardActive) parts.push(`Μοιράστηκες ότι ${lowercaseFirst(cleanHard)} — αυτή είναι η μικρή σου είσοδος.`);
    }
  } else {
    if (tone === 'gentle') {
      parts.push('Διάλεξε ένα μικρό στοιχείο και αφιέρωσε μόνο πέντε λεπτά.');
      if (goalActive) {
        parts.push(`Είναι μια ήπια αρχή προς τον στόχο σου («${cleanGoal}»).`);
      }
      parts.push('Μετά τα πέντε λεπτά, διάλεξε εσύ αν θέλεις να συνεχίσεις ή να κάνεις παύση.');
    } else if (tone === 'direct') {
      parts.push('Βάλε πέντε λεπτά. Διάλεξε ένα μόνο στοιχείο και μείνε σε αυτό μέχρι να τελειώσει ο χρόνος.');
      if (goalActive) {
        parts.push(`Μετά αποφάσισε τι νιώθεις διαχειρίσιμο για τον στόχο σου («${cleanGoal}»).`);
      } else {
        parts.push('Μετά αποφάσισε τι νιώθεις διαχειρίσιμο ως επόμενο βήμα.');
      }
    } else {
      parts.push('Η μίνι αποστολή σου: ένα μικρό βήμα, πέντε λεπτά και πλήρης άδεια για διάλειμμα.');
      if (hardActive) {
        parts.push(`Ακόμα και η προετοιμασία μετράει στην αποστολή, ειδικά όταν ${lowercaseFirst(cleanHard)}.`);
      }
    }
  }

  if (winsActive && latestWin) {
    parts.push(`Θυμήσου την πρόσφατη επιτυχία σου: «${latestWin}».`);
  }

  if (interestsActive && cleanInterest) {
    parts.push(
      tone === 'playful'
        ? `Συνδύασέ το μετά με μια μικρή ανταμοιβή γύρω από: ${cleanInterest}.`
        : `Μπορείς αμέσως μετά να κάνεις ένα μικρό διάλειμμα με: ${cleanInterest}.`
    );
  }

  return {
    mode,
    tone,
    pageSubtitle,
    kicker,
    headline: baseHeadline,
    body: parts.join(' '),
    whyReasons,
  };
}
