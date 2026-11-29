import { useState } from 'react';
import {
  Check,
  RefreshCw,
  RotateCcw,
  Loader2,
  ChevronDown,
  ChevronUp,
  Clock,
  ArrowRight,
} from 'lucide-react';
import type {
  AccessibilityProfile,
  EnergyLevel,
  PrioritizeResponse,
} from '../types/accessibility';
import { prioritizeBrainDumpApi } from '../utils/apiClient';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import { ReadAloudButton } from './ReadAloudButton';

const SAMPLE_BRAIN_DUMP = `Έχω την εργασία στις Βάσεις Δεδομένων για την Πέμπτη και δεν έχω καν ανοίξει το αρχείο με την εκφώνηση, πρέπει να κάνω τη δήλωση μαθημάτων πριν κλείσει η πλατφόρμα αύριο το βράδυ, έχω να στείλω ένα email στη γραμματεία για μια βεβαίωση, πρέπει να πάω σούπερ μάρκετ γιατί δεν έχω φαγητό για αύριο, και νιώθω υπερβολικά κουρασμένος/η από το πρωί.`;

interface LostPriorityViewProps {
  profile: AccessibilityProfile;
  onGuideTask?: (taskText: string) => void;
  onBackHome: () => void;
}

const ENERGY_OPTIONS: Array<{ id: EnergyLevel; label: string }> = [
  { id: 'low', label: 'Χαμηλή' },
  { id: 'medium', label: 'Μέτρια' },
  { id: 'high', label: 'Καλή' },
];

const TIME_OPTIONS = [
  { minutes: 15, label: '15 λ.' },
  { minutes: 45, label: '45 λ.' },
  { minutes: 120, label: '2 ώρες' },
];

export function LostPriorityView({ profile, onGuideTask }: LostPriorityViewProps) {
  const [brainDump, setBrainDump] = useState('');
  const [energyLevel, setEnergyLevel] = useState<EnergyLevel>('medium');
  const [availableMinutes, setAvailableMinutes] = useState<number>(45);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [result, setResult] = useState<PrioritizeResponse | null>(null);
  const [completedTitles, setCompletedTitles] = useState<string[]>([]);
  const [skippedTitles, setSkippedTitles] = useState<string[]>([]);
  const [showQueue, setShowQueue] = useState(false);

  const runPrioritize = async (opts?: {
    nextEnergy?: EnergyLevel;
    nextMinutes?: number;
    nextCompleted?: string[];
    nextSkipped?: string[];
  }) => {
    if (!brainDump.trim()) {
      setError('Γράψε ή πες ελεύθερα όσα σε απασχολούν — δεν χρειάζεται καμία σειρά.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await prioritizeBrainDumpApi({
        brainDump: brainDump.trim(),
        energyLevel: opts?.nextEnergy ?? energyLevel,
        availableMinutes: opts?.nextMinutes ?? availableMinutes,
        completedTitles: opts?.nextCompleted ?? completedTitles,
        skippedTitles: opts?.nextSkipped ?? skippedTitles,
        profile,
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Αδυναμία οργάνωσης προτεραιοτήτων.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteCurrent = () => {
    if (!result?.topPriority) return;
    const updated = [...completedTitles, result.topPriority.title];
    setCompletedTitles(updated);
    void runPrioritize({ nextCompleted: updated });
  };

  const handleRequestAlternative = () => {
    if (!result?.topPriority) return;
    const updated = [...skippedTitles, result.topPriority.title];
    setSkippedTitles(updated);
    void runPrioritize({ nextSkipped: updated });
  };

  const handleEnergyReplan = (nextEnergy: EnergyLevel) => {
    setEnergyLevel(nextEnergy);
    if (result) {
      void runPrioritize({ nextEnergy });
    }
  };

  const handleTimeReplan = (nextMinutes: number) => {
    setAvailableMinutes(nextMinutes);
    if (result) {
      void runPrioritize({ nextMinutes });
    }
  };

  const handleReset = () => {
    setResult(null);
    setCompletedTitles([]);
    setSkippedTitles([]);
    setShowQueue(false);
    setError(null);
  };

  return (
    <div className="max-w-xl mx-auto px-5 pt-2 pb-8 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1
          className="text-3xl font-extrabold tracking-tight font-display"
          style={{ color: 'var(--brand-ink)' }}
        >
          Οργάνωση χρόνου
        </h1>

        {result && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Νέα καταγραφή</span>
          </button>
        )}
      </div>

      {/* Stage 1: Brain Dump Card in mitos style */}
      {!result && (
        <section
          className="p-5 sm:p-6 rounded-[28px] border space-y-5 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div
            className="p-4 rounded-[22px] space-y-3"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            <label htmlFor="brain-dump-textarea" className="sr-only">
              Όλα όσα έχεις στο μυαλό σου
            </label>
            <textarea
              id="brain-dump-textarea"
              rows={5}
              value={brainDump}
              onChange={(e) => setBrainDump(e.target.value)}
              placeholder="Άδειασε εδώ όσα έχεις στο μυαλό σου χωρίς σειρά... θα διαλέξουμε μόνο ένα πράγμα για τώρα."
              className="w-full bg-transparent text-base resize-y focus:outline-none placeholder:opacity-70"
              style={{ color: 'var(--text-primary)' }}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setBrainDump(SAMPLE_BRAIN_DUMP);
                  setEnergyLevel('low');
                  setAvailableMinutes(45);
                  setError(null);
                }}
                className="px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--tile-todo-bg)',
                  color: 'var(--tile-todo-sub)',
                }}
              >
                Δοκίμασε παράδειγμα
              </button>

              <VoiceRecorderButton
                variant="green-pill"
                label="Πες το δυνατά"
                onTranscript={(txt) =>
                  setBrainDump((prev) => (prev ? `${prev} ${txt}` : txt))
                }
                onError={setError}
              />
            </div>
          </div>

          {/* Energy Pills */}
          <div className="space-y-2">
            <div
              className="text-sm font-bold font-display"
              style={{ color: 'var(--text-secondary)' }}
            >
              Επίπεδο ενέργειας
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {ENERGY_OPTIONS.map((opt) => {
                const active = energyLevel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEnergyLevel(opt.id)}
                    aria-pressed={active}
                    className="py-2.5 px-3 rounded-full text-sm font-bold cursor-pointer min-h-[44px] transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--tile-lost-bg)' : 'var(--bg-subtle)',
                      color: active ? 'var(--tile-lost-sub)' : 'var(--text-secondary)',
                      border: active ? '2px solid var(--tile-lost-sub)' : '2px solid transparent',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Time Pills */}
          <div className="space-y-2">
            <div
              className="text-sm font-bold font-display"
              style={{ color: 'var(--text-secondary)' }}
            >
              Διαθέσιμος χρόνος
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {TIME_OPTIONS.map((opt) => {
                const active = availableMinutes === opt.minutes;
                return (
                  <button
                    key={opt.minutes}
                    type="button"
                    onClick={() => setAvailableMinutes(opt.minutes)}
                    aria-pressed={active}
                    className="py-2.5 px-3 rounded-full text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px] tabular-nums transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--tile-study-bg)' : 'var(--bg-subtle)',
                      color: active ? 'var(--tile-study-sub)' : 'var(--text-secondary)',
                      border: active ? '2px solid var(--tile-study-sub)' : '2px solid transparent',
                    }}
                  >
                    <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl border text-sm"
              style={{
                backgroundColor: 'var(--status-alert-bg)',
                borderColor: 'var(--status-alert)',
                color: 'var(--status-alert)',
              }}
            >
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={() => runPrioritize()}
            disabled={loading}
            className="w-full py-3.5 px-6 rounded-full text-base font-extrabold font-display inline-flex items-center justify-center gap-2 cursor-pointer min-h-[54px] disabled:opacity-60 transition-transform active:scale-[0.99]"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-text)',
            }}
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Τακτοποιώ τις σκέψεις σου...</span>
              </>
            ) : (
              <span>Βρες τη μία προτεραιότητα</span>
            )}
          </button>
        </section>
      )}

      {/* Stage 2: Single Recommended Priority */}
      {result && (
        <section className="space-y-5" aria-live="polite">
          <p className="text-sm text-center" style={{ color: 'var(--text-secondary)' }}>
            {result.acknowledgement}
          </p>

          {/* Compact quick recalibration row */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {ENERGY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleEnergyReplan(opt.id)}
                disabled={loading}
                className="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor:
                    energyLevel === opt.id ? 'var(--tile-lost-bg)' : 'var(--bg-surface)',
                  color: energyLevel === opt.id ? 'var(--tile-lost-sub)' : 'var(--text-muted)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                {opt.label}
              </button>
            ))}
            <span aria-hidden="true" style={{ color: 'var(--border-strong)' }}>
              ·
            </span>
            {TIME_OPTIONS.map((opt) => (
              <button
                key={opt.minutes}
                type="button"
                onClick={() => handleTimeReplan(opt.minutes)}
                disabled={loading}
                className="px-3 py-1.5 rounded-full text-xs font-bold tabular-nums cursor-pointer"
                style={{
                  backgroundColor:
                    availableMinutes === opt.minutes ? 'var(--tile-study-bg)' : 'var(--bg-surface)',
                  color:
                    availableMinutes === opt.minutes ? 'var(--tile-study-sub)' : 'var(--text-muted)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Focal Single-Priority Card */}
          <article
            className="p-6 sm:p-8 rounded-[28px] space-y-5 adaptive-prose shadow-sm"
            style={{
              backgroundColor: 'var(--tile-lost-bg)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className="px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--brand-ink)',
                }}
              >
                Μία προτεραιότητα τώρα
              </span>
              <span
                className="text-xs font-bold font-mono-tabular"
                style={{ color: 'var(--tile-lost-sub)' }}
              >
                ~{result.topPriority.estimatedMinutes} λ. · {result.topPriority.urgency}
              </span>
            </div>

            <h2
              className="text-2xl sm:text-[26px] font-extrabold leading-snug font-display"
              style={{ color: 'var(--brand-ink)' }}
            >
              {result.topPriority.title}
            </h2>

            <p className="text-base" style={{ color: 'var(--text-secondary)' }}>
              {result.topPriority.whyNow}
            </p>

            <div
              className="p-4 rounded-[20px] space-y-1"
              style={{ backgroundColor: 'var(--bg-surface)' }}
            >
              <div
                className="text-xs font-extrabold uppercase tracking-wide"
                style={{ color: 'var(--tile-guide-sub)' }}
              >
                Πρώτη μικρή κίνηση
              </div>
              <p className="text-base font-semibold">{result.topPriority.firstAction}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ReadAloudButton
                compact
                text={`Η επόμενη προτεραιότητα είναι: ${result.topPriority.title}. ${result.topPriority.whyNow} Πρώτη κίνηση: ${result.topPriority.firstAction}`}
                autoPlay={profile.autoReadAloud}
                label="Ανάγνωση"
              />
              {onGuideTask && (
                <button
                  type="button"
                  onClick={() =>
                    onGuideTask(
                      `${result.topPriority.title}. Πρώτο βήμα: ${result.topPriority.firstAction}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-bold cursor-pointer min-h-[40px]"
                  style={{
                    backgroundColor: 'var(--tile-guide-bg)',
                    color: 'var(--tile-guide-sub)',
                  }}
                >
                  <span>Σπάσε το σε βήματα</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-2xl border text-sm"
                style={{
                  backgroundColor: 'var(--status-alert-bg)',
                  borderColor: 'var(--status-alert)',
                  color: 'var(--status-alert)',
                }}
              >
                {error}
              </div>
            )}
          </article>

          {/* Primary Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleCompleteCurrent}
              disabled={loading}
              className="py-3.5 px-5 rounded-full text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer min-h-[50px] disabled:opacity-60"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-text)',
              }}
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Ολοκληρώθηκε — επόμενο</span>
            </button>

            <button
              type="button"
              onClick={handleRequestAlternative}
              disabled={loading}
              className="py-3.5 px-5 rounded-full border text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer min-h-[50px] disabled:opacity-60"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Πρότεινε κάτι άλλο</span>
            </button>
          </div>

          {/* Optional hidden queue */}
          {result.queuedItems && result.queuedItems.length > 0 && (
            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={() => setShowQueue((v) => !v)}
                aria-expanded={showQueue}
                className="w-full py-2.5 px-4 rounded-full text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {showQueue ? (
                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {showQueue
                    ? 'Απόκρυψη υπόλοιπων'
                    : `Τα υπόλοιπα ${result.queuedItems.length} φυλάσσονται με ασφάλεια`}
                </span>
              </button>

              {showQueue && (
                <div
                  className="rounded-[24px] border divide-y overflow-hidden"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  {result.queuedItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 flex items-center justify-between gap-3"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-sm">{item.title}</div>
                        <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          {item.firstAction}
                        </div>
                      </div>
                      <span
                        className="text-xs font-mono-tabular shrink-0"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        ~{item.estimatedMinutes}λ
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
