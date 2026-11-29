import { useState, useEffect } from 'react';
import { Volume2, Square, Loader2 } from 'lucide-react';
import { speakGreek, stopVoiceover, toPureGreekSpeech } from '../utils/voiceover';

interface ReadAloudButtonProps {
  text: string;
  autoPlay?: boolean;
  label?: string;
  compact?: boolean;
}

export function ReadAloudButton({
  text,
  label = 'Ανάγνωση',
  compact = false,
}: ReadAloudButtonProps) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopPlayback = () => {
    stopVoiceover();
    setStatus('idle');
  };

  const playText = (targetText: string) => {
    const clean = toPureGreekSpeech(targetText);
    if (!clean) return;
    setErrorMsg(null);
    setStatus('loading');

    const started = speakGreek(clean, {
      onStart: () => setStatus('playing'),
      onEnd: () => setStatus('idle'),
      onError: () => {
        setStatus('idle');
        setErrorMsg('Αδυναμία φωνητικής ανάγνωσης σε αυτή τη συσκευή.');
      },
    });
    if (!started) {
      setStatus('idle');
    }
  };

  useEffect(() => {
    return () => {
      stopVoiceover();
    };
  }, []);

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => (status === 'playing' ? stopPlayback() : playText(text))}
        disabled={status === 'loading' || !text.trim()}
        aria-pressed={status === 'playing'}
        className={`inline-flex items-center justify-center gap-2 rounded-full border font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
          compact ? 'px-3.5 py-2 text-sm' : 'px-4 py-2 text-sm'
        }`}
        style={{
          backgroundColor: status === 'playing' ? 'var(--accent-soft)' : 'var(--bg-surface)',
          borderColor: status === 'playing' ? 'var(--accent-primary)' : 'var(--border-strong)',
          color: status === 'playing' ? 'var(--accent-primary)' : 'var(--text-primary)',
        }}
      >
        {status === 'loading' ? (
          <>
            <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
            <span>Προετοιμασία...</span>
          </>
        ) : status === 'playing' ? (
          <>
            <Square className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Διακοπή ήχου</span>
          </>
        ) : (
          <>
            <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </>
        )}
      </button>
      {errorMsg && (
        <span className="text-xs" style={{ color: 'var(--status-alert)' }}>
          {errorMsg}
        </span>
      )}
    </div>
  );
}
