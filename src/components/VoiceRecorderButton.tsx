import { useState, useRef, useEffect } from 'react';
import { Mic, Square, Loader2 } from 'lucide-react';
import { blobToBase64 } from '../utils/mediaHelpers';
import { transcribeAudioApi } from '../utils/apiClient';

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type BrowserSpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): BrowserSpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: BrowserSpeechRecognitionCtor;
    webkitSpeechRecognition?: BrowserSpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

interface VoiceRecorderButtonProps {
  onTranscript: (text: string) => void;
  label?: string;
  compact?: boolean;
  variant?: 'default' | 'green-pill' | 'plum-circle';
  onError?: (message: string) => void;
}

export function VoiceRecorderButton({
  onTranscript,
  label = 'Φωνητική εγγραφή',
  compact = false,
  variant = 'default',
  onError,
}: VoiceRecorderButtonProps) {
  const [status, setStatus] = useState<'idle' | 'recording' | 'transcribing'>('idle');

  // Primary zero-credit browser Web Speech API refs
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const speechFinalRef = useRef<string>('');
  const speechInterimRef = useRef<string>('');
  const speechFallbackTriggeredRef = useRef<boolean>(false);

  // Seamless fallback MediaRecorder + Gemini transcription refs
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onresult = null;
          recognitionRef.current.onend = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  const stopRecording = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        recognitionRef.current = null;
        setStatus('idle');
      }
      return;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const startMediaRecorderFallback = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        onError?.('Ο περιηγητής δεν υποστηρίζει πρόσβαση σε μικρόφωνο.');
        setStatus('idle');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        recorderRef.current = null;
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size < 250) {
          setStatus('idle');
          return;
        }
        setStatus('transcribing');
        try {
          const cleanMime = mimeType.split(';')[0];
          const base64 = await blobToBase64(blob);
          const { transcript } = await transcribeAudioApi(base64, cleanMime);
          if (transcript) {
            onTranscript(transcript);
          } else {
            onError?.('Δεν ακούστηκε καθαρή ομιλία. Δοκίμασε ξανά πιο κοντά στο μικρόφωνο.');
          }
        } catch (err) {
          onError?.(err instanceof Error ? err.message : 'Σφάλμα κατά τη μεταγραφή φωνής.');
        } finally {
          setStatus('idle');
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setStatus('recording');
    } catch {
      onError?.('Δεν δόθηκε άδεια μικροφώνου. Μπορείς να πληκτρολογήσεις κανονικά.');
      setStatus('idle');
    }
  };

  const startRecording = async () => {
    const SpeechRecCtor = getSpeechRecognitionCtor();

    // Primary path: Free browser-native Greek SpeechRecognition (0 AI credits, instant)
    if (SpeechRecCtor) {
      try {
        const rec = new SpeechRecCtor();
        rec.lang = 'el-GR';
        rec.continuous = true;
        rec.interimResults = true;

        speechFinalRef.current = '';
        speechInterimRef.current = '';
        speechFallbackTriggeredRef.current = false;

        rec.onstart = () => {
          setStatus('recording');
        };

        rec.onresult = (event) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            const piece = (res[0]?.transcript || '').trim();
            if (!piece) continue;
            if (res.isFinal) {
              speechFinalRef.current = `${speechFinalRef.current} ${piece}`.trim();
            } else {
              interim = `${interim} ${piece}`.trim();
            }
          }
          speechInterimRef.current = interim;
        };

        rec.onerror = (ev) => {
          if (ev.error === 'not-allowed') {
            recognitionRef.current = null;
            setStatus('idle');
            onError?.('Δεν δόθηκε άδεια μικροφώνου. Μπορείς να πληκτρολογήσεις κανονικά.');
            return;
          }
          if (ev.error === 'no-speech' || ev.error === 'aborted') {
            return;
          }
          // Non-permission browser speech error (e.g., network/service-not-allowed/language-not-supported):
          // seamlessly fall back to MediaRecorder + server transcription
          const alreadyCaptured = `${speechFinalRef.current} ${speechInterimRef.current}`.trim();
          if (!alreadyCaptured && !speechFallbackTriggeredRef.current) {
            speechFallbackTriggeredRef.current = true;
            try {
              rec.onend = null;
              rec.abort();
            } catch {
              // ignore
            }
            recognitionRef.current = null;
            void startMediaRecorderFallback();
          }
        };

        rec.onend = () => {
          if (speechFallbackTriggeredRef.current) return;
          recognitionRef.current = null;
          const combined = `${speechFinalRef.current} ${speechInterimRef.current}`
            .replace(/\s+/g, ' ')
            .trim();
          speechFinalRef.current = '';
          speechInterimRef.current = '';
          setStatus('idle');
          if (combined) {
            onTranscript(combined);
          } else {
            onError?.('Δεν ακούστηκε καθαρή ομιλία. Δοκίμασε ξανά πιο κοντά στο μικρόφωνο.');
          }
        };

        recognitionRef.current = rec;
        rec.start();
        setStatus('recording');
        return;
      } catch {
        recognitionRef.current = null;
        // Fall through cleanly to MediaRecorder fallback
      }
    }

    await startMediaRecorderFallback();
  };

  const handleClick = () => {
    if (status === 'recording') {
      stopRecording();
    } else if (status === 'idle') {
      void startRecording();
    }
  };

  if (variant === 'plum-circle') {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={status === 'transcribing'}
        aria-pressed={status === 'recording'}
        aria-label={
          status === 'recording'
            ? 'Διακοπή φωνητικής εγγραφής'
            : status === 'transcribing'
            ? 'Μεταγραφή φωνής'
            : label
        }
        className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 disabled:opacity-60"
        style={{
          backgroundColor:
            status === 'recording' ? 'var(--status-alert)' : 'var(--accent-primary)',
          color: status === 'recording' ? '#ffffff' : 'var(--accent-text)',
        }}
      >
        {status === 'recording' ? (
          <Square className="w-5 h-5" aria-hidden="true" />
        ) : status === 'transcribing' ? (
          <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
        ) : (
          <Mic className="w-5 h-5" aria-hidden="true" />
        )}
      </button>
    );
  }

  const isGreen = variant === 'green-pill';

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={status === 'transcribing'}
      aria-pressed={status === 'recording'}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        isGreen
          ? 'px-4 py-2 text-sm min-h-[38px]'
          : compact
          ? 'px-3.5 py-2 text-sm border min-h-[40px]'
          : 'px-4 py-2 text-sm border min-h-[42px]'
      }`}
      style={
        status === 'recording'
          ? {
              backgroundColor: 'var(--status-alert-bg)',
              borderColor: 'var(--status-alert)',
              color: 'var(--status-alert)',
            }
          : isGreen
          ? {
              backgroundColor: 'var(--tile-guide-bg)',
              color: 'var(--tile-guide-sub)',
            }
          : {
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }
      }
    >
      {status === 'recording' ? (
        <>
          <Square className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Διακοπή</span>
        </>
      ) : status === 'transcribing' ? (
        <>
          <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
          <span>Μεταγραφή...</span>
        </>
      ) : (
        <>
          <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
