import { useState, useRef } from 'react';
import { Mic, Square, Loader2 } from 'lucide-react';
import { blobToBase64 } from '../utils/mediaHelpers';
import { transcribeAudioApi } from '../utils/apiClient';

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
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const startRecording = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        onError?.('Ο περιηγητής δεν υποστηρίζει πρόσβαση σε μικρόφωνο.');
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

  const handleClick = () => {
    if (status === 'recording') {
      stopRecording();
    } else if (status === 'idle') {
      startRecording();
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
