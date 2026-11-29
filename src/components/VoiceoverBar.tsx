import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Volume2,
  Square,
  RotateCcw,
  Captions,
  MousePointerClick,
  Gauge,
  Mic,
  MicOff,
  Check,
  X,
} from 'lucide-react';
import type { AppView, VisualTheme } from '../types/accessibility';
import {
  VOICEOVER_INTRO_MESSAGE,
  extractPageSummary,
  speakGreek,
  stopVoiceover,
  toPureGreekSpeech,
} from '../utils/voiceover';
import {
  executeVoiceCommand,
  extractCommandBeforeStop,
} from '../utils/voiceCommands';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

interface VoiceoverBarProps {
  enabled: boolean;
  isOnboarding: boolean;
  routeKey: string;
  pageLabel: string;
  onNavigateView: (view: AppView) => void;
  onGoBack: () => void;
  onFinishOnboarding: () => void;
  onSetTheme: (theme: VisualTheme) => void;
  onDisable: () => void;
}

export function VoiceoverBar({
  enabled,
  isOnboarding,
  routeKey,
  pageLabel,
  onNavigateView,
  onGoBack,
  onFinishOnboarding,
  onSetTheme,
  onDisable,
}: VoiceoverBarProps) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [captionText, setCaptionText] = useState<string>('');
  const [slowRate, setSlowRate] = useState<boolean>(false);
  const [announceControls, setAnnounceControls] = useState<boolean>(true);

  // Hands-free Voice Navigation Mic State ("<εντολή> ΣΤΟΠ")
  const [micEnabled, setMicEnabled] = useState<boolean>(true);
  const [micListening, setMicListening] = useState<boolean>(false);
  const [liveBuffer, setLiveBuffer] = useState<string>('');
  const [lastExecuted, setLastExecuted] = useState<string>('');
  const [micError, setMicError] = useState<string | null>(null);

  const lastSpokenRef = useRef<string>('');
  const isSpeakingRef = useRef<boolean>(false);
  const micEnabledRef = useRef<boolean>(true);
  const enabledRef = useRef<boolean>(enabled);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const restartTimeoutRef = useRef<number | null>(null);
  const finalizedChunksRef = useRef<string>('');
  const lastTriggerTimeRef = useRef<number>(0);
  const hasSpokenIntroRef = useRef<boolean>(false);
  const pendingClickSpeakRef = useRef<number | null>(null);

  const speechRate = slowRate ? 0.85 : 1.02;

  useEffect(() => {
    enabledRef.current = enabled;
    if (enabled) {
      setMicEnabled(true);
      micEnabledRef.current = true;
      setMicError(null);
    } else {
      hasSpokenIntroRef.current = false;
    }
  }, [enabled]);

  useEffect(() => {
    micEnabledRef.current = micEnabled;
  }, [micEnabled]);

  const stopMic = useCallback(() => {
    if (restartTimeoutRef.current) {
      window.clearTimeout(restartTimeoutRef.current);
      restartTimeoutRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setMicListening(false);
  }, []);

  const startMicRef = useRef<() => void>(() => {});

  const speakAndCaption = useCallback(
    (text: string) => {
      const clean = toPureGreekSpeech(text);
      if (!clean) return;
      lastSpokenRef.current = clean;
      setCaptionText(clean);

      // Pause mic while Greek TTS prepares & speaks so it never hears itself
      stopMic();
      isSpeakingRef.current = true;
      setIsSpeaking(true);

      const scheduleMicRestart = () => {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        if (enabledRef.current && micEnabledRef.current) {
          if (restartTimeoutRef.current) {
            window.clearTimeout(restartTimeoutRef.current);
          }
          restartTimeoutRef.current = window.setTimeout(() => {
            startMicRef.current();
          }, 80);
        }
      };

      speakGreek(clean, {
        rate: speechRate,
        onStart: () => {
          isSpeakingRef.current = true;
          setIsSpeaking(true);
        },
        onEnd: scheduleMicRestart,
        onError: scheduleMicRestart,
      });
    },
    [speechRate, stopMic]
  );

  const readCurrentPage = useCallback(
    (includeParagraphs = false, withIntro = false) => {
      const mainEl = document.getElementById('main-content');
      const summary = extractPageSummary(mainEl, includeParagraphs);
      const pageText = summary
        ? `${pageLabel}. ${summary}`
        : `Βρίσκεσαι στη σελίδα: ${pageLabel}.`;
      const fullText = withIntro ? `${VOICEOVER_INTRO_MESSAGE} ${pageText}` : pageText;
      speakAndCaption(fullText);
    },
    [pageLabel, speakAndCaption]
  );

  const commandHandlersRef = useRef({
    isOnboarding,
    onNavigateView,
    onGoBack,
    onFinishOnboarding,
    onSetTheme,
    readCurrentPage,
    onDisable,
  });

  useEffect(() => {
    commandHandlersRef.current = {
      isOnboarding,
      onNavigateView,
      onGoBack,
      onFinishOnboarding,
      onSetTheme,
      readCurrentPage,
      onDisable,
    };
  }, [
    isOnboarding,
    onNavigateView,
    onGoBack,
    onFinishOnboarding,
    onSetTheme,
    readCurrentPage,
    onDisable,
  ]);

  const runBufferedCommand = useCallback(
    (commandText: string) => {
      const cleanCmd = commandText.replace(/\s+/g, ' ').trim();
      finalizedChunksRef.current = '';
      setLiveBuffer('');

      // Flush active SpeechRecognition buffer so the same "ΣΤΟΠ" never fires twice
      stopMic();

      const h = commandHandlersRef.current;
      const result = executeVoiceCommand(cleanCmd, h.isOnboarding, {
        onNavigateView: h.onNavigateView,
        onGoBack: h.onGoBack,
        onFinishOnboarding: h.onFinishOnboarding,
        onSetTheme: h.onSetTheme,
        onReadPage: () => h.readCurrentPage(true, false),
        onStopSpeaking: () => {
          stopVoiceover();
          isSpeakingRef.current = false;
          setIsSpeaking(false);
        },
        onDisableVoiceover: () => {
          stopVoiceover();
          stopMic();
          h.onDisable();
        },
      });

      if (result.feedback) {
        setLastExecuted(result.feedback);
        setCaptionText(result.feedback);
      }

      // Speak confirmation for non-navigation or failed actions, otherwise restart mic quickly
      if (
        result.feedback &&
        (!result.handled ||
          result.feedback.startsWith('Έγραψα') ||
          result.feedback.startsWith('Καταχωρήθηκε') ||
          result.feedback.startsWith('Ενεργοποιήθηκε') ||
          result.feedback.startsWith('Πάτησα'))
      ) {
        speakAndCaption(result.feedback);
      } else if (enabledRef.current && micEnabledRef.current && !isSpeakingRef.current) {
        restartTimeoutRef.current = window.setTimeout(() => {
          startMicRef.current();
        }, 350);
      }
    },
    [stopMic, speakAndCaption]
  );

  const startMic = useCallback(() => {
    if (!enabledRef.current || !micEnabledRef.current || isSpeakingRef.current) return;

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setMicError(
        'Η φωνητική πλοήγηση απαιτεί Chrome ή Edge με υποστήριξη αναγνώρισης ομιλίας.'
      );
      setMicListening(false);
      return;
    }

    stopMic();

    try {
      const rec = new Ctor();
      rec.lang = 'el-GR';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onstart = () => {
        setMicListening(true);
        setMicError(null);
      };

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        if (isSpeakingRef.current) return;

        let interimText = '';
        let newlyFinalized = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = (res[0]?.transcript || '').trim();
          if (!text) continue;
          if (res.isFinal) {
            newlyFinalized = `${newlyFinalized} ${text}`.trim();
          } else {
            interimText = `${interimText} ${text}`.trim();
          }
        }

        if (newlyFinalized) {
          finalizedChunksRef.current = `${finalizedChunksRef.current} ${newlyFinalized}`.trim();
        }

        const combined = `${finalizedChunksRef.current} ${interimText}`.replace(/\s+/g, ' ').trim();
        if (!combined) return;

        // Check IMMEDIATELY (in BOTH interim and final speech!) for trigger word "ΣΤΟΠ" / "STOP"
        const { triggered, commandBeforeStop } = extractCommandBeforeStop(combined);
        if (triggered) {
          const now = Date.now();
          if (now - lastTriggerTimeRef.current < 650) return;
          lastTriggerTimeRef.current = now;
          runBufferedCommand(commandBeforeStop);
          return;
        }

        // Keep showing the user what is currently buffered while waiting for "ΣΤΟΠ"
        setLiveBuffer(combined);
      };

      rec.onerror = (ev: SpeechRecognitionErrorEventLike) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setMicError(
            'Δεν δόθηκε άδεια μικροφώνου. Πάτησε το κουμπί «Μικρόφωνο» για ενεργοποίηση.'
          );
          setMicListening(false);
          setMicEnabled(false);
          micEnabledRef.current = false;
          return;
        }
        if (ev.error === 'no-speech' || ev.error === 'aborted') {
          return;
        }
        setMicListening(false);
      };

      rec.onend = () => {
        setMicListening(false);
        if (enabledRef.current && micEnabledRef.current && !isSpeakingRef.current) {
          restartTimeoutRef.current = window.setTimeout(() => {
            startMicRef.current();
          }, 350);
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setMicListening(false);
      setMicError('Πάτησε «Μικρόφωνο» για να ξεκινήσει η φωνητική πλοήγηση.');
    }
  }, [stopMic, runBufferedCommand]);

  useEffect(() => {
    startMicRef.current = startMic;
  }, [startMic]);

  // Auto-announce concisely on page change, then automatically open mic for "<εντολή> ΣΤΟΠ"
  useEffect(() => {
    if (!enabled) {
      stopVoiceover();
      stopMic();
      setIsSpeaking(false);
      isSpeakingRef.current = false;
      finalizedChunksRef.current = '';
      setLiveBuffer('');
      return;
    }

    // Cancel any pending click-label announcement when navigating to a new page
    if (pendingClickSpeakRef.current) {
      window.clearTimeout(pendingClickSpeakRef.current);
      pendingClickSpeakRef.current = null;
    }

    const timer = window.setTimeout(() => {
      const shouldSpeakIntro = !hasSpokenIntroRef.current;
      if (shouldSpeakIntro) {
        hasSpokenIntroRef.current = true;
      }
      readCurrentPage(false, shouldSpeakIntro);
    }, 20);

    return () => {
      window.clearTimeout(timer);
    };
  }, [enabled, routeKey, readCurrentPage, stopMic]);

  // React to manual mic toggle
  useEffect(() => {
    if (!enabled) return;
    if (micEnabled && !isSpeakingRef.current) {
      startMic();
    } else if (!micEnabled) {
      stopMic();
    }
  }, [enabled, micEnabled, startMic, stopMic]);

  useEffect(() => {
    return () => {
      stopVoiceover();
      stopMic();
    };
  }, [stopMic]);

  // Announce manually focused or clicked interactive controls across EVERY page
  useEffect(() => {
    if (!enabled || !announceControls) return;

    const extractControlLabel = (target: EventTarget | null): string | null => {
      if (!(target instanceof HTMLElement)) return null;
      if (target.closest('[data-voiceover-bar="true"]')) return null;

      const interactive = target.closest(
        'button, a, input, textarea, [role="switch"], [role="tab"]'
      ) as HTMLElement | null;
      if (!interactive) return null;

      const ariaLabel = interactive.getAttribute('aria-label');
      const ariaPressed = interactive.getAttribute('aria-pressed');
      const ariaChecked = interactive.getAttribute('aria-checked');
      const placeholder = interactive.getAttribute('placeholder');
      const rawText = (ariaLabel || interactive.textContent || placeholder || '')
        .replace(/\s+/g, ' ')
        .trim();

      if (!rawText || rawText.length > 110) return null;

      const stateSuffix =
        ariaPressed === 'true' || ariaChecked === 'true'
          ? ' — ενεργό'
          : ariaPressed === 'false' || ariaChecked === 'false'
          ? ' — ανενεργό'
          : '';

      return `${rawText}${stateSuffix}`;
    };

    const handleClick = (e: MouseEvent) => {
      if (!e.isTrusted) return;
      const label = extractControlLabel(e.target);
      if (label) {
        if (pendingClickSpeakRef.current) {
          window.clearTimeout(pendingClickSpeakRef.current);
        }
        // Defer by 35ms so if this click triggers a route change, the new page speaks immediately without a wasted intermediate TTS call
        pendingClickSpeakRef.current = window.setTimeout(() => {
          pendingClickSpeakRef.current = null;
          speakAndCaption(label);
        }, 35);
      }
    };

    document.addEventListener('click', handleClick, true);
    return () => {
      if (pendingClickSpeakRef.current) {
        window.clearTimeout(pendingClickSpeakRef.current);
        pendingClickSpeakRef.current = null;
      }
      document.removeEventListener('click', handleClick, true);
    };
  }, [enabled, announceControls, speakAndCaption]);

  if (!enabled) return null;

  return (
    <aside
      data-voiceover-bar="true"
      aria-label="Γραμμή φωνητικής ανάγνωσης, υποτίτλων και φωνητικής πλοήγησης"
      className="w-full max-w-xl mx-auto px-5 pt-2 pb-1"
    >
      <div
        className="p-3.5 rounded-[22px] border-2 space-y-2.5 shadow-sm"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: micListening
            ? 'var(--tile-guide-sub)'
            : isSpeaking
            ? 'var(--accent-primary)'
            : 'var(--border-strong)',
        }}
      >
        {/* Top Row: Badge + Hands-Free Mic + Action Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5">
            <span
              className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
              style={{
                backgroundColor: isSpeaking ? 'var(--accent-primary)' : 'var(--tile-guide-bg)',
                color: isSpeaking ? 'var(--accent-text)' : 'var(--tile-guide-sub)',
              }}
            >
              <Captions className="w-4 h-4" aria-hidden="true" />
            </span>
            <span
              className="text-xs font-extrabold uppercase tracking-wide font-display"
              style={{ color: 'var(--brand-ink)' }}
            >
              Φωνητική Ανάγνωση & Εντολές
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Hands-free Mic Toggle */}
            <button
              type="button"
              onClick={() => {
                if (micEnabled) {
                  setMicEnabled(false);
                  micEnabledRef.current = false;
                  stopMic();
                } else {
                  setMicError(null);
                  setMicEnabled(true);
                  micEnabledRef.current = true;
                  stopVoiceover();
                  isSpeakingRef.current = false;
                  setIsSpeaking(false);
                  startMic();
                }
              }}
              aria-pressed={micEnabled}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer"
              style={{
                backgroundColor: micListening
                  ? 'var(--action-sage)'
                  : micEnabled
                  ? 'var(--tile-guide-bg)'
                  : 'var(--bg-subtle)',
                color: micListening
                  ? 'var(--action-sage-text)'
                  : micEnabled
                  ? 'var(--tile-guide-sub)'
                  : 'var(--text-secondary)',
              }}
            >
              {micEnabled ? (
                <Mic
                  className={`w-3.5 h-3.5 ${micListening ? 'animate-pulse' : ''}`}
                  aria-hidden="true"
                />
              ) : (
                <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {micListening
                  ? 'Ακούω... (πες «ΣΤΟΠ»)'
                  : micEnabled && isSpeaking
                  ? 'Μικρ. σε αναμονή'
                  : micEnabled
                  ? 'Μικρόφωνο'
                  : 'Μικρ. κλειστό'}
              </span>
            </button>

            {isSpeaking ? (
              <button
                type="button"
                onClick={() => {
                  stopVoiceover();
                  isSpeakingRef.current = false;
                  setIsSpeaking(false);
                  if (micEnabledRef.current) {
                    window.setTimeout(() => startMicRef.current(), 200);
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer"
                style={{
                  backgroundColor: 'var(--status-alert-bg)',
                  color: 'var(--status-alert)',
                }}
              >
                <Square className="w-3 h-3" aria-hidden="true" />
                <span>Παύση</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => readCurrentPage(true, false)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-text)',
                }}
              >
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Διάβασε</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => speakAndCaption(lastSpokenRef.current || pageLabel)}
              aria-label="Επανάληψη φωνητικής ανάγνωσης"
              title="Επανάληψη"
              className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setSlowRate((v) => !v)}
              aria-pressed={slowRate}
              title="Ταχύτητα ομιλίας"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-bold cursor-pointer"
              style={{
                backgroundColor: slowRate ? 'var(--tile-study-bg)' : 'var(--bg-subtle)',
                color: slowRate ? 'var(--tile-study-sub)' : 'var(--text-secondary)',
              }}
            >
              <Gauge className="w-3 h-3" aria-hidden="true" />
              <span>{slowRate ? 'Αργά' : 'Κανονικά'}</span>
            </button>

            <button
              type="button"
              onClick={() => setAnnounceControls((v) => !v)}
              aria-pressed={announceControls}
              title="Ανάγνωση κουμπιών στο πάτημα"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-bold cursor-pointer"
              style={{
                backgroundColor: announceControls ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                color: announceControls ? 'var(--tile-guide-sub)' : 'var(--text-secondary)',
              }}
            >
              <MousePointerClick className="w-3 h-3" aria-hidden="true" />
              <span>Κουμπιά</span>
            </button>

            <button
              type="button"
              onClick={() => {
                stopVoiceover();
                stopMic();
                onDisable();
              }}
              aria-label="Απενεργοποίηση φωνητικής ανάγνωσης"
              title="Απενεργοποίηση"
              className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Synchronized Visual Captions & Live Spoken Command Buffer */}
        <div
          role="status"
          aria-live="polite"
          className="px-3.5 py-2.5 rounded-[14px] text-sm font-semibold leading-snug space-y-1.5"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <div>{captionText || `Σελίδα: ${pageLabel}`}</div>

          {liveBuffer && (
            <div
              className="p-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2"
              style={{
                backgroundColor: 'var(--tile-guide-bg)',
                color: 'var(--tile-guide-sub)',
              }}
            >
              <span className="text-xs font-extrabold">
                Εντολή: «{liveBuffer}» — πες «ΣΤΟΠ»
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => runBufferedCommand(liveBuffer)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--tile-guide-sub)',
                    color: '#ffffff',
                  }}
                >
                  <Check className="w-3 h-3" aria-hidden="true" />
                  <span>Εκτέλεση</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    finalizedChunksRef.current = '';
                    setLiveBuffer('');
                  }}
                  aria-label="Καθαρισμός εντολής"
                  className="px-2 py-1 rounded-full text-[11px] font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Άκυρο
                </button>
              </div>
            </div>
          )}

          {!liveBuffer && lastExecuted && (
            <div className="text-xs font-bold" style={{ color: 'var(--tile-guide-sub)' }}>
              {lastExecuted}
            </div>
          )}
        </div>

        {micError ? (
          <p className="text-xs font-semibold px-1" style={{ color: 'var(--status-alert)' }}>
            {micError}
          </p>
        ) : (
          <p className="text-[11px] px-1" style={{ color: 'var(--text-muted)' }}>
            Πες την εντολή σου και τελείωσε με <strong>«ΣΤΟΠ»</strong> (π.χ. «Πάτησε Συνέχεια
            ΣΤΟΠ», «Καθοδήγησέ με ΣΤΟΠ», «Εξήγηση ΣΤΟΠ», «Πίσω ΣΤΟΠ»).
          </p>
        )}
      </div>
    </aside>
  );
}
