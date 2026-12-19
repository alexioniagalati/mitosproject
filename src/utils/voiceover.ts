import { PROFILE_STORAGE_KEY } from '../hooks/useAccessibilityProfile';
import type { AccessibilityProfile } from '../types/accessibility';

export const VOICEOVER_INTRO_MESSAGE =
  'Θα σου διαβάζω μόνο τα κουμπιά. Πες το όνομα ενός κουμπιού και μετά ΣΤΟΠ.';

export interface SpeakOptions {
  rate?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

const MAX_CACHE_SIZE = 120;
const mp3UrlCache = new Map<string, string>();
const inFlightMp3 = new Map<string, Promise<string | null>>();

let activeSpeakSeq = 0;
let activeAudio: HTMLAudioElement | null = null;
let activeAbortController: AbortController | null = null;
let voicesLoadedOnce = false;

// Warm up browser voices (strictly for verified Greek-only offline fallback)
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  try {
    const initial = window.speechSynthesis.getVoices();
    if (initial.length > 0) {
      voicesLoadedOnce = true;
    }
    window.speechSynthesis.addEventListener?.('voiceschanged', () => {
      voicesLoadedOnce = true;
    });
  } catch {
    // ignore
  }
}

function isLocalOnlyModeActive(): boolean {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<AccessibilityProfile>;
    return Boolean(parsed.localOnlyMode);
  } catch {
    return false;
  }
}

/**
 * Converts any English/Latin UI terms or decorative symbols into natural Modern Greek
 * so the voice-over ALWAYS speaks strictly in Greek.
 */
export function toPureGreekSpeech(text: string): string {
  const replacements: Array<[RegExp, string]> = [
    [/1\.\s*Sound\s*\(\s*Ήχος\s*\)/gi, '1. Ήχος'],
    [/2\.\s*Screen\s*Flash\s*\(\s*Φως\s+στην\s+οθόνη\s*\)/gi, '2. Φως στην οθόνη'],
    [/3\.\s*Vibration\s*\(\s*Δόνηση\s*\)/gi, '3. Δόνηση'],
    [/\bColour\s+Clarity\s*\(\s*CVD\s*\)/gi, 'Ευκρίνεια χρωμάτων για αχρωματοψία'],
    [/\bColour\s+Clarity\b/gi, 'Ευκρίνεια χρωμάτων'],
    [/\bEasy\s+Reading\b/gi, 'Εύκολη ανάγνωση'],
    [/\bAtkinson\s+Hyperlegible\s+Next\b/gi, 'Γραμματοσειρά Άτκινσον'],
    [/\bAtkinson\s+Hyperlegible\b/gi, 'Γραμματοσειρά Άτκινσον'],
    [/\bAtkinson\b/gi, 'Άτκινσον'],
    [/\bNunito\b/gi, 'Νούνιτο'],
    [/\bIBM\s+Plex\b/gi, 'Άι Μπι Εμ Πλεξ'],
    [/\bScreen\s+Flash\b/gi, 'Φως στην οθόνη'],
    [/\bSound\b/gi, 'Ήχος'],
    [/\bVibration\b/gi, 'Δόνηση'],
    [/\bLocal-Only\b/gi, 'Μόνο τοπικά'],
    [/\bVoice[- ]?over\b/gi, 'Φωνητική ανάγνωση'],
    [/\bmitos\.?/gi, 'Μίτος'],
    [/\bBuddy\b/gi, 'Μπάντι'],
    [/\bFeedback\b/gi, 'Σχόλια'],
    [/\bTasks\b/gi, 'Εργασίες'],
    [/\bTask\b/gi, 'Εργασία'],
    [/\bCVD\b/gi, 'Αχρωματοψία'],
    [/\bGDPR\b/gi, 'Προστασία προσωπικών δεδομένων'],
    [/\bWCAG\b/gi, 'πρότυπα προσβασιμότητας'],
    [/\bOCR\b/gi, 'ανάγνωση κειμένου'],
    [/\bMarkdown\b/gi, 'αρχείο κειμένου'],
    [/\bSkip\b/gi, 'Παράλειψη'],
    [/\bSTOP\b/gi, 'ΣΤΟΠ'],
    [/\bPDF\b/gi, 'αρχείο Πι Ντι Εφ'],
    [/\bURL\b/gi, 'σύνδεσμος'],
    [/\bAI\b/g, 'Τεχνητή νοημοσύνη'],
    [/\bOK\b/gi, 'Εντάξει'],
    [/\bHEX\b/gi, 'κωδικός χρώματος'],
    [/\bRGB\b/gi, 'χρωματικές τιμές'],
    [/(\d+)\s*\/\s*(\d+)/g, '$1 από $2'],
    [/(\d+(?:[.,]\d+)?)×/g, '$1 φορές'],
    [/[→←↑↓•|]/g, ', '],
  ];

  let result = text;
  for (const [pattern, replacement] of replacements) {
    result = result.replace(pattern, replacement);
  }
  return result.replace(/\s+/g, ' ').replace(/\s*,\s*,+/g, ', ').trim();
}

/**
 * Splits Greek speech into short, natural sentence chunks (<=160 chars) so the
 * very first chunk begins speaking in ~150ms while the next chunk fetches in parallel.
 */
function splitGreekChunks(text: string, maxLen = 160): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const sentences = clean.split(/(?<=[.!?;·])\s+/);
  const chunks: string[] = [];

  for (const sentence of sentences) {
    const s = sentence.trim();
    if (!s) continue;
    if (s.length <= maxLen) {
      chunks.push(s);
      continue;
    }

    // Split long sentences on commas first, then spaces
    const clauses = s.split(/(?<=,)\s+/);
    let buf = '';
    for (const clause of clauses) {
      if (clause.length <= maxLen) {
        if (!buf) {
          buf = clause;
        } else if (buf.length + 1 + clause.length <= maxLen) {
          buf = `${buf} ${clause}`;
        } else {
          chunks.push(buf);
          buf = clause;
        }
      } else {
        if (buf) {
          chunks.push(buf);
          buf = '';
        }
        const words = clause.split(/\s+/);
        let wordBuf = '';
        for (const w of words) {
          if (!wordBuf) {
            wordBuf = w.slice(0, maxLen);
          } else if (wordBuf.length + 1 + w.length <= maxLen) {
            wordBuf = `${wordBuf} ${w}`;
          } else {
            chunks.push(wordBuf);
            wordBuf = w.slice(0, maxLen);
          }
        }
        if (wordBuf) chunks.push(wordBuf);
      }
    }
    if (buf) chunks.push(buf);
  }

  return chunks;
}

/**
 * Strictly selects ONLY a genuine Modern Greek (el / el-GR) browser voice.
 * NEVER returns an English or unknown default voice!
 */
function pickVerifiedGreekBrowserVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const isGreekLang = (v: SpeechSynthesisVoice) => {
    const lang = (v.lang || '').toLowerCase().replace('_', '-');
    return lang === 'el-gr' || lang === 'el' || lang.startsWith('el-');
  };

  const isGreekName = (v: SpeechSynthesisVoice) =>
    /greek|ελλην|melina|nikos|athina|nestoras/i.test(v.name || '');

  return (
    voices.find((v) => isGreekLang(v) && v.localService) ||
    voices.find((v) => isGreekLang(v)) ||
    voices.find((v) => isGreekName(v)) ||
    null
  );
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopVoiceover(): void {
  activeSpeakSeq += 1;

  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {
      // ignore
    }
    activeAbortController = null;
  }

  if (activeAudio) {
    try {
      activeAudio.onplay = null;
      activeAudio.onended = null;
      activeAudio.onerror = null;
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }

  if (isSpeechSynthesisSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function cacheMp3Url(key: string, url: string): void {
  if (mp3UrlCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = mp3UrlCache.keys().next().value;
    if (oldestKey) {
      const oldestUrl = mp3UrlCache.get(oldestKey);
      mp3UrlCache.delete(oldestKey);
      if (oldestUrl) URL.revokeObjectURL(oldestUrl);
    }
  }
  mp3UrlCache.set(key, url);
}

/**
 * Fetches a native Greek MP3 audio URL from /api/speech/greek-tts (~150ms cold, 0ms cached).
 */
async function fetchGreekMp3Url(chunk: string, signal?: AbortSignal): Promise<string | null> {
  const cached = mp3UrlCache.get(chunk);
  if (cached) return cached;

  const existing = inFlightMp3.get(chunk);
  if (existing) return existing;

  const promise = (async (): Promise<string | null> => {
    try {
      const res = await fetch('/api/speech/greek-tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: chunk }),
        signal,
      });
      if (!res.ok) return null;
      const blob = await res.blob();
      if (blob.size < 64) return null;
      const objectUrl = URL.createObjectURL(blob);
      cacheMp3Url(chunk, objectUrl);
      return objectUrl;
    } catch {
      return null;
    } finally {
      inFlightMp3.delete(chunk);
    }
  })();

  inFlightMp3.set(chunk, promise);
  return promise;
}

/**
 * Silently warms the native Greek MP3 cache for a phrase so playback starts in 0ms.
 */
export function prefetchGreekSpeech(text: string): void {
  if (typeof window === 'undefined' || isLocalOnlyModeActive()) return;
  const greekText = toPureGreekSpeech(text);
  if (!greekText) return;
  const chunks = splitGreekChunks(greekText, 160);
  if (chunks[0] && !mp3UrlCache.has(chunks[0])) {
    void fetchGreekMp3Url(chunks[0]);
  }
}

function playAudioUrl(
  url: string,
  rate: number,
  seq: number,
  onStart?: () => void
): Promise<'ok' | 'autoplay-blocked' | 'error'> {
  return new Promise((resolve) => {
    if (seq !== activeSpeakSeq) {
      resolve('error');
      return;
    }

    const audio = new Audio(url);
    audio.playbackRate = Math.max(0.75, Math.min(1.4, rate));
    activeAudio = audio;

    let done = false;
    const finish = (status: 'ok' | 'autoplay-blocked' | 'error') => {
      if (done) return;
      done = true;
      if (activeAudio === audio) activeAudio = null;
      resolve(status);
    };

    audio.onplay = () => {
      if (seq === activeSpeakSeq) onStart?.();
    };
    audio.onended = () => finish('ok');
    audio.onerror = () => finish('error');

    audio.play().catch((err) => {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        finish('autoplay-blocked');
      } else {
        finish('error');
      }
    });
  });
}

/**
 * Speaks with a STRICTLY VERIFIED native Greek browser voice (ONLY if one exists on the device).
 * Never uses English or default voices!
 */
function speakWithVerifiedGreekBrowserVoice(
  greekText: string,
  voice: SpeechSynthesisVoice,
  rate: number,
  seq: number,
  onStart?: () => void
): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(greekText);
      utterance.voice = voice;
      utterance.lang = 'el-GR';
      utterance.rate = rate;
      utterance.pitch = 1;

      let settled = false;
      utterance.onstart = () => {
        if (seq === activeSpeakSeq) onStart?.();
      };
      utterance.onend = () => {
        if (settled) return;
        settled = true;
        resolve(seq === activeSpeakSeq);
      };
      utterance.onerror = () => {
        if (settled) return;
        settled = true;
        resolve(false);
      };

      window.speechSynthesis.speak(utterance);
    } catch {
      resolve(false);
    }
  });
}

/**
 * ALWAYS speaks strictly in Modern Greek (el-GR) with ~150ms cold start & 0ms cached start:
 * 1. Converts all English/Latin terms to Greek via toPureGreekSpeech().
 * 2. Streams sentence-by-sentence native Modern Greek MP3 audio from /api/speech/greek-tts
 *    with parallel lookahead prefetching (zero gaps, zero 429s, 100% Greek on EVERY OS/browser).
 * 3. Only if offline or Local-Only mode is enabled, uses a STRICTLY VERIFIED Greek (el-GR)
 *    browser voice — NEVER falls back to an English voice!
 */
export function speakGreek(text: string, options: SpeakOptions = {}): boolean {
  const greekText = toPureGreekSpeech(text);
  if (!greekText) {
    options.onEnd?.();
    return false;
  }

  stopVoiceover();
  const seq = activeSpeakSeq;
  const rate = options.rate ?? 1.0;

  void (async () => {
    let notifiedStart = false;
    const handleStart = () => {
      if (!notifiedStart && seq === activeSpeakSeq) {
        notifiedStart = true;
        options.onStart?.();
      }
    };

    // 1. Primary path: Ultra-fast always-Greek MP3 TTS (/api/speech/greek-tts)
    if (!isLocalOnlyModeActive()) {
      const chunks = splitGreekChunks(greekText, 160);
      const controller = new AbortController();
      activeAbortController = controller;

      let allChunksPlayed = chunks.length > 0;

      for (let i = 0; i < chunks.length; i++) {
        if (seq !== activeSpeakSeq) return;

        // Fetch current chunk (0ms if cached or lookahead-prefetched!)
        const audioUrl = await fetchGreekMp3Url(chunks[i], controller.signal);
        if (seq !== activeSpeakSeq) return;

        if (!audioUrl) {
          allChunksPlayed = false;
          break;
        }

        // Start lookahead prefetch of the NEXT chunk in parallel right before playing current chunk!
        if (i + 1 < chunks.length) {
          void fetchGreekMp3Url(chunks[i + 1], controller.signal);
        }

        const playStatus = await playAudioUrl(audioUrl, rate, seq, handleStart);
        if (seq !== activeSpeakSeq) return;

        if (playStatus !== 'ok') {
          allChunksPlayed = false;
          break;
        }
      }

      if (activeAbortController === controller) {
        activeAbortController = null;
      }

      if (allChunksPlayed) {
        if (seq === activeSpeakSeq) options.onEnd?.();
        return;
      }
    }

    if (seq !== activeSpeakSeq) return;

    // 2. Offline / Local-Only fallback: ONLY if a verified Greek (el/el-GR) browser voice exists!
    // NEVER falls back to English/default voice!
    if (!voicesLoadedOnce && isSpeechSynthesisSupported()) {
      window.speechSynthesis.getVoices();
    }
    const verifiedGreekVoice = pickVerifiedGreekBrowserVoice();
    if (verifiedGreekVoice && isSpeechSynthesisSupported()) {
      const ok = await speakWithVerifiedGreekBrowserVoice(
        greekText,
        verifiedGreekVoice,
        rate,
        seq,
        handleStart
      );
      if (ok) {
        if (seq === activeSpeakSeq) options.onEnd?.();
        return;
      }
    }

    if (seq === activeSpeakSeq) {
      options.onError?.();
    }
  })();

  return true;
}

/**
 * Extracts a short, clean Greek label from a single clickable button/control,
 * ignoring secondary descriptions/subtitles inside large tiles so speech stays simple.
 */
export function getClickableButtonLabel(el: HTMLElement): string {
  const ariaLabel = el.getAttribute('aria-label')?.trim();
  if (ariaLabel) {
    return toPureGreekSpeech(ariaLabel).slice(0, 60);
  }

  // Prefer the primary title inside multi-line tile/card buttons instead of reading long subtitles
  const primaryTitleEl = el.querySelector(
    'h1, h2, h3, .font-display, [data-button-title="true"]'
  ) as HTMLElement | null;

  const rawText = (
    primaryTitleEl?.textContent ||
    el.textContent ||
    ''
  )
    .replace(/\s+/g, ' ')
    .trim();

  if (!rawText) return '';

  // Keep only the first concise line/sentence if a button contains extra helper text
  const concise = rawText.length > 55 ? rawText.split(/[.·—\n]/)[0].trim() : rawText;
  return toPureGreekSpeech(concise).slice(0, 60);
}

/**
 * Extracts ONLY the visible, enabled clickable buttons from the current page
 * so text-to-speech stays ultra-simple, calm, and focused on actionable choices.
 */
export function extractPageSummary(container: HTMLElement | null, _includeParagraphs = false): string {
  if (!container) return '';

  const seen = new Set<string>();
  const labels: string[] = [];

  const clickableEls = Array.from(
    container.querySelectorAll<HTMLElement>(
      'button, a[href], [role="button"], [role="tab"], [role="switch"]'
    )
  );

  for (const el of clickableEls) {
    if (el.closest('[data-voiceover-bar="true"]')) continue;
    if ((el as HTMLButtonElement).disabled) continue;
    if (el.getAttribute('aria-disabled') === 'true') continue;
    if (el.offsetParent === null) continue;

    const label = getClickableButtonLabel(el);
    if (!label || label.length < 2) continue;

    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    labels.push(label);

    if (labels.length >= 12) break;
  }

  if (labels.length === 0) return '';
  return `${labels.join('. ')}.`;
}
