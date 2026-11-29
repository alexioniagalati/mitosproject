import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Mic } from 'lucide-react';
import { MitosBuddyMascot } from './MitosIcons';
import {
  VOICEOVER_INTRO_MESSAGE,
  prefetchGreekSpeech,
  speakGreek,
  stopVoiceover,
} from '../utils/voiceover';
import { normalizeGreek } from '../utils/voiceCommands';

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

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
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

interface AudioSupportPromptViewProps {
  onChooseYes: () => void;
  onChooseNo: () => void;
}

const PROMPT_SPOKEN_TEXT = 'Θες ηχητική υποστήριξη; Πες ή πάτησε Ναι ή Όχι.';

export function AudioSupportPromptView({
  onChooseYes,
  onChooseNo,
}: AudioSupportPromptViewProps) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState<string>('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const decidedRef = useRef(false);

  const stopListening = () => {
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
    setListening(false);
  };

  const handleYes = () => {
    if (decidedRef.current) return;
    decidedRef.current = true;
    stopVoiceover();
    stopListening();
    onChooseYes();
  };

  const handleNo = () => {
    if (decidedRef.current) return;
    decidedRef.current = true;
    stopVoiceover();
    stopListening();
    onChooseNo();
  };

  const startVoiceAnswerListener = () => {
    if (decidedRef.current) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    stopListening();
    try {
      const rec = new Ctor();
      rec.lang = 'el-GR';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onstart = () => setListening(true);
      rec.onend = () => setListening(false);
      rec.onerror = () => setListening(false);

      rec.onresult = (ev: SpeechRecognitionEventLike) => {
        if (decidedRef.current) return;
        let combined = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          combined += ` ${ev.results[i][0]?.transcript || ''}`;
        }
        const clean = combined.trim();
        if (!clean) return;
        setHeard(clean);

        const norm = normalizeGreek(clean);
        const words = norm.split(' ');

        if (
          words.includes('ναι') ||
          words.includes('yes') ||
          norm.includes('θελω') ||
          norm.includes('ενεργοποιησε')
        ) {
          handleYes();
        } else if (
          words.includes('οχι') ||
          words.includes('no') ||
          norm.includes('δεν θελω')
        ) {
          handleNo();
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const speakPrompt = () => {
    stopListening();
    const spoke = speakGreek(PROMPT_SPOKEN_TEXT, {
      rate: 0.98,
      onEnd: () => {
        if (!decidedRef.current) {
          startVoiceAnswerListener();
        }
      },
      onError: () => {
        if (!decidedRef.current) {
          startVoiceAnswerListener();
        }
      },
    });
    if (!spoke) {
      startVoiceAnswerListener();
    }
  };

  useEffect(() => {
    decidedRef.current = false;
    prefetchGreekSpeech(VOICEOVER_INTRO_MESSAGE);

    const timer = window.setTimeout(() => {
      speakPrompt();
    }, 20);

    return () => {
      window.clearTimeout(timer);
      stopVoiceover();
      stopListening();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      aria-label="Επιλογή ηχητικής υποστήριξης"
      className="min-h-screen max-w-md mx-auto px-5 py-10 flex flex-col items-center justify-center gap-6"
    >
      <div className="flex flex-col items-center gap-2 text-center">
        <span
          className="text-4xl font-extrabold tracking-tight font-display select-none"
          style={{ color: 'var(--brand-ink)' }}
        >
          mitos.
        </span>
        <MitosBuddyMascot size={120} className="mitos-float" />
      </div>

      {/* Main Prompt Card */}
      <section
        className="w-full p-6 sm:p-7 rounded-[28px] border space-y-5 shadow-sm text-center"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <button
          type="button"
          onClick={speakPrompt}
          className="w-full p-4 rounded-[22px] flex flex-col items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.99]"
          style={{
            backgroundColor: 'var(--tile-lost-bg)',
            color: 'var(--brand-ink)',
          }}
        >
          <Volume2 className="w-7 h-7" aria-hidden="true" />
          <h1 className="text-2xl font-extrabold font-display leading-snug">
            Θες ηχητική υποστήριξη;
          </h1>
        </button>

        {/* Big Accessible YES / NO Buttons */}
        <div className="grid grid-cols-2 gap-3.5 pt-1">
          <button
            type="button"
            onClick={handleYes}
            className="mitos-tile py-4 px-5 rounded-full text-lg font-extrabold font-display inline-flex items-center justify-center gap-2 cursor-pointer min-h-[60px] shadow-sm transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-text)',
            }}
          >
            <Volume2 className="w-5 h-5" aria-hidden="true" />
            <span>ΝΑΙ</span>
          </button>

          <button
            type="button"
            onClick={handleNo}
            className="mitos-tile py-4 px-5 rounded-full text-lg font-extrabold font-display inline-flex items-center justify-center gap-2 cursor-pointer min-h-[60px] border-2 transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--brand-ink)',
            }}
          >
            <VolumeX className="w-5 h-5" aria-hidden="true" />
            <span>ΟΧΙ</span>
          </button>
        </div>

        {/* Live Voice Status Indicator */}
        <div className="flex items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={startVoiceAnswerListener}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer"
            style={{
              backgroundColor: listening ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
              color: listening ? 'var(--tile-guide-sub)' : 'var(--text-muted)',
            }}
          >
            <Mic className={`w-3.5 h-3.5 ${listening ? 'animate-pulse' : ''}`} aria-hidden="true" />
            <span>
              {listening
                ? heard
                  ? `Άκουσα: «${heard}»`
                  : 'Ακούω... πες «Ναι» ή «Όχι»'
                : 'Πάτησε για φωνητική απάντηση'}
            </span>
          </button>
        </div>
      </section>
    </div>
  );
}
