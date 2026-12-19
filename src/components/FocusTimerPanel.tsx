import { useState, useEffect } from 'react';
import { Clock, Play, Pause, RotateCcw, X, VolumeX } from 'lucide-react';
import type { AccessibilityProfile } from '../types/accessibility';
import {
  playAlarmClockSound,
  stopAlarmClockSound,
  triggerVibration,
  unlockAudioAlerts,
} from '../utils/sensoryAlerts';

interface FocusTimerPanelProps {
  profile: AccessibilityProfile;
  onTriggerScreenFlash?: () => void;
  /** Optional contextual initial minutes suggestion */
  suggestedMinutes?: number;
  /** Optional custom label (retained for compatibility) */
  suggestedLabel?: string;
}

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function parseDurationSeconds(minStr: string, secStr: string): number {
  const mins = Math.min(999, Math.max(0, parseInt(minStr, 10) || 0));
  const secs = Math.min(59, Math.max(0, parseInt(secStr, 10) || 0));
  return mins * 60 + secs;
}

export function FocusTimerPanel({
  profile,
  onTriggerScreenFlash,
  suggestedMinutes,
}: FocusTimerPanelProps) {
  const initialMins =
    suggestedMinutes && suggestedMinutes > 0
      ? suggestedMinutes
      : profile.defaultTimerMinutes > 0
      ? profile.defaultTimerMinutes
      : 15;

  const [isOpen, setIsOpen] = useState(false);
  const [minutesInput, setMinutesInput] = useState<string>(String(initialMins));
  const [secondsInput, setSecondsInput] = useState<string>('00');
  const [secondsLeft, setSecondsLeft] = useState<number>(initialMins * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [alarmRinging, setAlarmRinging] = useState(false);
  const [hasCustomInput, setHasCustomInput] = useState(false);
  const [inputHint, setInputHint] = useState<string | null>(null);

  // Stop alarm cleanly if component unmounts
  useEffect(() => {
    return () => {
      stopAlarmClockSound();
    };
  }, []);

  // Sync initial default only while closed and before user types their own time
  useEffect(() => {
    if (!isRunning && !isOpen && !hasCustomInput) {
      const next =
        suggestedMinutes && suggestedMinutes > 0
          ? suggestedMinutes
          : profile.defaultTimerMinutes > 0
          ? profile.defaultTimerMinutes
          : 15;
      setMinutesInput(String(next));
      setSecondsInput('00');
      setSecondsLeft(next * 60);
      setIsDone(false);
    }
  }, [profile.defaultTimerMinutes, suggestedMinutes, isRunning, isOpen, hasCustomInput]);

  // Countdown tick & alarm clock trigger
  useEffect(() => {
    if (!isRunning) return;
    if (secondsLeft <= 0) {
      setIsRunning(false);
      setIsDone(true);
      setAlarmRinging(true);
      playAlarmClockSound(() => setAlarmRinging(false));
      if (profile.alertScreenFlash && onTriggerScreenFlash) {
        onTriggerScreenFlash();
      }
      if (profile.alertVibration) {
        triggerVibration();
      }
      return;
    }
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning, secondsLeft, profile.alertScreenFlash, profile.alertVibration, onTriggerScreenFlash]);

  const handleMinutesChange = (raw: string) => {
    stopAlarmClockSound();
    const digitsOnly = raw.replace(/\D/g, '').slice(0, 3);
    setHasCustomInput(true);
    setMinutesInput(digitsOnly);
    setIsRunning(false);
    setIsDone(false);
    setAlarmRinging(false);
    setInputHint(null);
    setSecondsLeft(parseDurationSeconds(digitsOnly, secondsInput));
  };

  const handleSecondsChange = (raw: string) => {
    stopAlarmClockSound();
    const digitsOnly = raw.replace(/\D/g, '').slice(0, 2);
    let normalized = digitsOnly;
    if (digitsOnly.length === 2 && Number(digitsOnly) > 59) {
      normalized = '59';
    }
    setHasCustomInput(true);
    setSecondsInput(normalized);
    setIsRunning(false);
    setIsDone(false);
    setAlarmRinging(false);
    setInputHint(null);
    setSecondsLeft(parseDurationSeconds(minutesInput, normalized));
  };

  const handleToggleRun = () => {
    stopAlarmClockSound();
    setAlarmRinging(false);
    if (isRunning) {
      setIsRunning(false);
      return;
    }

    const configuredTotal = parseDurationSeconds(minutesInput, secondsInput);
    const nextSeconds = secondsLeft > 0 ? secondsLeft : configuredTotal;
    if (nextSeconds <= 0) {
      setInputHint('Γράψε τουλάχιστον 1 δευτερόλεπτο για να ξεκινήσει.');
      return;
    }

    unlockAudioAlerts();
    setInputHint(null);
    setIsDone(false);
    if (secondsLeft <= 0) {
      setSecondsLeft(configuredTotal);
    }
    setIsRunning(true);
  };

  const handleReset = () => {
    stopAlarmClockSound();
    setAlarmRinging(false);
    setIsRunning(false);
    setIsDone(false);
    setInputHint(null);
    setSecondsLeft(parseDurationSeconds(minutesInput, secondsInput));
  };

  const handleClose = () => {
    stopAlarmClockSound();
    setAlarmRinging(false);
    setIsRunning(false);
    setIsOpen(false);
  };

  if (!isOpen) {
    return (
      <div className="flex items-center justify-start">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-expanded={false}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-full border text-xs sm:text-sm font-extrabold font-display cursor-pointer shadow-xs transition-transform active:scale-[0.98]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--brand-ink)',
          }}
        >
          <Clock className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
          <span>Άνοιγμα χρονομέτρου</span>
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="Χρονόμετρο συγκέντρωσης"
      className="p-4 sm:p-5 rounded-[24px] border space-y-3.5 shadow-sm"
      style={{
        backgroundColor: isDone ? 'var(--tile-guide-bg)' : 'var(--bg-surface)',
        borderColor: isDone ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
      }}
    >
      {/* Top row: live time + status + Close button */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
            style={{
              backgroundColor: isRunning ? 'var(--tile-todo-bg)' : 'var(--tile-guide-bg)',
              color: isRunning ? 'var(--tile-todo-sub)' : 'var(--tile-guide-sub)',
            }}
          >
            <Clock className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div
              className="text-2xl font-extrabold font-mono-tabular leading-none"
              style={{ color: 'var(--brand-ink)' }}
            >
              {formatTime(secondsLeft)}
            </div>
            <div
              role="status"
              className="text-xs font-semibold mt-1 truncate"
              style={{ color: isDone ? 'var(--tile-guide-sub)' : 'var(--text-muted)' }}
            >
              {isDone
                ? 'Ο χρόνος ολοκληρώθηκε!'
                : isRunning
                ? 'Χρονόμετρο σε εξέλιξη'
                : 'Γράψε λεπτά και δευτερόλεπτα'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {alarmRinging && (
            <button
              type="button"
              onClick={() => {
                stopAlarmClockSound();
                setAlarmRinging(false);
              }}
              aria-label="Σίγαση ξυπνητηριού"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold cursor-pointer"
              style={{
                backgroundColor: 'var(--tile-todo-bg)',
                color: 'var(--tile-todo-sub)',
              }}
            >
              <VolumeX className="w-4 h-4" aria-hidden="true" />
              <span>Σίγαση</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleClose}
            aria-label="Κλείσιμο χρονομέτρου"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <X className="w-4 h-4" aria-hidden="true" />
            <span>Κλείσιμο</span>
          </button>
        </div>
      </div>

      {/* Open-entry Minutes & Seconds inputs + Play/Pause/Reset */}
      <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <div className="flex items-end gap-2" role="group" aria-label="Ρύθμιση διάρκειας χρονομέτρου">
          <div className="space-y-1">
            <label
              htmlFor="focus-timer-minutes"
              className="block text-[11px] font-bold px-1"
              style={{ color: 'var(--text-secondary)' }}
            >
              Λεπτά
            </label>
            <input
              id="focus-timer-minutes"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={3}
              disabled={isRunning}
              value={minutesInput}
              onChange={(e) => handleMinutesChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleToggleRun();
                }
              }}
              placeholder="00"
              aria-label="Λεπτά"
              className="w-18 px-3 py-2 rounded-[14px] border text-center text-sm font-extrabold font-mono-tabular focus:outline-none disabled:opacity-55"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <span
            aria-hidden="true"
            className="pb-2 text-lg font-extrabold font-mono-tabular"
            style={{ color: 'var(--text-muted)' }}
          >
            :
          </span>

          <div className="space-y-1">
            <label
              htmlFor="focus-timer-seconds"
              className="block text-[11px] font-bold px-1"
              style={{ color: 'var(--text-secondary)' }}
            >
              Δευτερόλεπτα
            </label>
            <input
              id="focus-timer-seconds"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={2}
              disabled={isRunning}
              value={secondsInput}
              onChange={(e) => handleSecondsChange(e.target.value)}
              onBlur={() => {
                if (secondsInput.length === 1) {
                  setSecondsInput(secondsInput.padStart(2, '0'));
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleToggleRun();
                }
              }}
              placeholder="00"
              aria-label="Δευτερόλεπτα"
              className="w-18 px-3 py-2 rounded-[14px] border text-center text-sm font-extrabold font-mono-tabular focus:outline-none disabled:opacity-55"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleRun}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs sm:text-sm font-extrabold font-display cursor-pointer"
            style={{
              backgroundColor: isRunning ? 'var(--tile-todo-bg)' : 'var(--accent-primary)',
              color: isRunning ? 'var(--tile-todo-sub)' : 'var(--accent-text)',
            }}
          >
            {isRunning ? (
              <>
                <Pause className="w-4 h-4" aria-hidden="true" />
                <span>Παύση</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>Έναρξη</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Επαναφορά χρονομέτρου"
            className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {inputHint && (
        <p
          role="alert"
          className="text-xs font-bold px-3 py-2 rounded-[14px]"
          style={{
            backgroundColor: 'var(--tile-todo-bg)',
            color: 'var(--tile-todo-sub)',
          }}
        >
          {inputHint}
        </p>
      )}
    </section>
  );
}
