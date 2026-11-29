import { useState, useRef, useEffect } from 'react';
import {
  Camera,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  Check,
  RotateCcw,
  Loader2,
  X,
  Sparkles,
  Clock,
  Play,
  Pause,
} from 'lucide-react';
import type {
  AccessibilityProfile,
  EnergyLevel,
  TaskPlanResponse,
  TaskStep,
} from '../types/accessibility';
import { fileToEncodedMedia, urlToEncodedImage, type EncodedMedia } from '../utils/mediaHelpers';
import { startTaskApi, breakDownStepApi } from '../utils/apiClient';
import { fireSensoryAlerts } from '../utils/sensoryAlerts';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import { ReadAloudButton } from './ReadAloudButton';

const DEMO_DESK_IMAGE = '/src/assets/images/demo_cluttered_desk_1795857332337.jpg';

const ENERGY_PILLS: Array<{ id: EnergyLevel; label: string }> = [
  { id: 'low', label: 'Χαμηλή' },
  { id: 'medium', label: 'Μέτρια' },
  { id: 'high', label: 'Καλή' },
];

interface StartTaskViewProps {
  profile: AccessibilityProfile;
  initialDescription?: string;
  onConsumeInitialDescription?: () => void;
  onTriggerScreenFlash?: () => void;
  onBackHome: () => void;
}

export function StartTaskView({
  profile,
  initialDescription,
  onConsumeInitialDescription,
  onTriggerScreenFlash,
  onBackHome,
}: StartTaskViewProps) {
  const [description, setDescription] = useState(initialDescription || '');
  const [energyLevel, setEnergyLevel] = useState<EnergyLevel>('medium');
  const [media, setMedia] = useState<EncodedMedia | null>(null);
  const [loading, setLoading] = useState(false);
  const [breakingDown, setBreakingDown] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [plan, setPlan] = useState<TaskPlanResponse | null>(null);
  const [steps, setSteps] = useState<TaskStep[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [isFinished, setIsFinished] = useState(false);

  // Interactive Step Timer state (wired to Personalise Screen 2 timer & sensory alerts)
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [timerDoneBanner, setTimerDoneBanner] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialDescription) {
      setDescription(initialDescription);
      onConsumeInitialDescription?.();
    }
  }, [initialDescription, onConsumeInitialDescription]);

  const handleFileChange = async (file?: File) => {
    if (!file) return;
    setError(null);
    try {
      const encoded = await fileToEncodedMedia(file);
      setMedia(encoded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Αδυναμία φόρτωσης φωτογραφίας.');
    }
  };

  const handleLoadDemo = async () => {
    setError(null);
    try {
      const encoded = await urlToEncodedImage(DEMO_DESK_IMAGE, 'Ακατάστατο γραφείο μελέτης');
      setMedia(encoded);
      setDescription(
        'Θέλω να τακτοποιήσω το γραφείο μου και να ξεκινήσω διάβασμα, αλλά δεν ξέρω από πού να αρχίσω.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Αποτυχία φόρτωσης παραδείγματος.');
    }
  };

  const handleStartAnalysis = async () => {
    if (!description.trim() && !media) {
      setError('Πρόσθεσε μια φωτογραφία ή πες σύντομα τι προσπαθείς να κάνεις.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await startTaskApi({
        description: description.trim() || undefined,
        imageBase64: media?.base64,
        imageMimeType: media?.mimeType,
        energyLevel,
        profile,
      });
      setPlan(result);
      setSteps(result.steps || []);
      setCurrentIndex(0);
      setCompletedIds([]);
      setIsFinished(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Αδυναμία ανάλυσης της εργασίας.');
    } finally {
      setLoading(false);
    }
  };

  const currentStep = steps[currentIndex];

  // Reset step timer cleanly whenever active step changes
  useEffect(() => {
    if (!currentStep) {
      setSecondsLeft(0);
      setTimerRunning(false);
      setTimerDoneBanner(false);
      return;
    }
    const mins =
      profile.defaultTimerMinutes > 0
        ? Math.min(profile.defaultTimerMinutes, Math.max(1, currentStep.estimatedMinutes || 5))
        : Math.max(1, currentStep.estimatedMinutes || 3);
    setSecondsLeft(mins * 60);
    setTimerRunning(false);
    setTimerDoneBanner(false);
  }, [currentStep?.id, currentStep?.estimatedMinutes, profile.defaultTimerMinutes]);

  // Countdown tick & sensory alert trigger
  useEffect(() => {
    if (!timerRunning) return;
    if (secondsLeft <= 0) {
      setTimerRunning(false);
      setTimerDoneBanner(true);
      fireSensoryAlerts(profile, onTriggerScreenFlash);
      return;
    }
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, secondsLeft, profile, onTriggerScreenFlash]);

  const formatTimer = (totalSeconds: number) => {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleNextStep = () => {
    if (!currentStep) return;
    setCompletedIds((prev) => (prev.includes(currentStep.id) ? prev : [...prev, currentStep.id]));
    if (currentIndex + 1 < steps.length) {
      setCurrentIndex((i) => i + 1);
    } else {
      setIsFinished(true);
    }
  };

  const handleMakeSmaller = async () => {
    if (!currentStep || !plan) return;
    setBreakingDown(true);
    setError(null);
    try {
      const { microSteps } = await breakDownStepApi({
        stepTitle: currentStep.title,
        stepInstruction: currentStep.instruction,
        context: plan.detectedContext,
        profile,
      });
      if (microSteps?.length) {
        const tagged: TaskStep[] = microSteps.map((ms, idx) => ({
          ...ms,
          id: `${currentStep.id}-micro-${Date.now()}-${idx}`,
          isMicroStep: true,
          parentStepTitle: currentStep.title,
        }));
        setSteps((prev) => [
          ...prev.slice(0, currentIndex),
          ...tagged,
          ...prev.slice(currentIndex + 1),
        ]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Αδυναμία περαιτέρω απλοποίησης.');
    } finally {
      setBreakingDown(false);
    }
  };

  const handleReset = () => {
    setPlan(null);
    setSteps([]);
    setCurrentIndex(0);
    setCompletedIds([]);
    setIsFinished(false);
    setError(null);
  };

  return (
    <div className="max-w-xl mx-auto px-5 pt-2 pb-8 space-y-6">
      {/* Page Title matching Guide_me mockups */}
      <div className="flex items-center justify-between gap-3">
        <h1
          className="text-3xl font-extrabold tracking-tight font-display"
          style={{ color: 'var(--brand-ink)' }}
        >
          Καθοδήγησέ με
        </h1>
        {plan && (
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
            <span>Νέα εργασία</span>
          </button>
        )}
      </div>

      {/* Stage 1: Guide_me_01 Input Card */}
      {!plan && (
        <section
          className="p-5 sm:p-6 rounded-[28px] border space-y-5 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <h2
            className="text-lg font-extrabold font-display"
            style={{ color: 'var(--brand-ink)' }}
          >
            Τι έχεις στο μυαλό σου αυτή τη στιγμή;
          </h2>

          {/* Soft-lavender textarea box with inline green mic pill */}
          <div
            className="p-4 rounded-[22px] space-y-3"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            <label htmlFor="guide-task-input" className="sr-only">
              Τι έχεις στο μυαλό σου αυτή τη στιγμή;
            </label>
            <textarea
              id="guide-task-input"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Τι προσπαθείς να κάνεις αυτή τη στιγμή;"
              className="w-full bg-transparent text-base resize-none focus:outline-none placeholder:opacity-70"
              style={{ color: 'var(--text-primary)' }}
            />
            <div className="flex items-center justify-end">
              <VoiceRecorderButton
                variant="green-pill"
                label="Πες το δυνατά"
                onTranscript={(txt) =>
                  setDescription((prev) => (prev ? `${prev} ${txt}` : txt))
                }
                onError={setError}
              />
            </div>
          </div>

          {/* Photo / Camera / Demo options cleanly integrated */}
          <div className="space-y-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0])}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0])}
            />

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--tile-study-bg)',
                  color: 'var(--tile-study-sub)',
                }}
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Κάμερα</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--tile-lost-bg)',
                  color: 'var(--tile-lost-sub)',
                }}
              >
                <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Φωτογραφία</span>
              </button>
              <button
                type="button"
                onClick={handleLoadDemo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--tile-todo-bg)',
                  color: 'var(--tile-todo-sub)',
                }}
              >
                <span>Παράδειγμα γραφείου</span>
              </button>
            </div>

            {media && (
              <div className="relative inline-block pt-1">
                <img
                  src={media.previewUrl}
                  alt={media.name || 'Επιλεγμένη φωτογραφία'}
                  referrerPolicy="no-referrer"
                  className="max-h-48 rounded-2xl border object-cover"
                  style={{ borderColor: 'var(--border-hairline)' }}
                />
                <button
                  type="button"
                  onClick={() => setMedia(null)}
                  aria-label="Αφαίρεση φωτογραφίας"
                  className="absolute top-3 right-2 w-8 h-8 rounded-full flex items-center justify-center cursor-pointer shadow"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Energy Level selector — 3 pills matching Guide_me_01 */}
          <div className="space-y-2.5">
            <div
              className="text-sm font-extrabold font-display"
              style={{ color: 'var(--brand-ink)' }}
            >
              Πώς είναι η ενέργειά σου τώρα;
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {ENERGY_PILLS.map((opt) => {
                const active = energyLevel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEnergyLevel(opt.id)}
                    aria-pressed={active}
                    className="py-2.5 px-3 rounded-full text-sm font-bold cursor-pointer transition-colors min-h-[44px]"
                    style={{
                      backgroundColor: active ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                      color: active ? 'var(--tile-guide-sub)' : 'var(--text-secondary)',
                      border: active ? '2px solid var(--tile-guide-sub)' : '2px solid transparent',
                    }}
                  >
                    {opt.label}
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

          {/* Full-width Deep Plum Continue Pill */}
          <button
            type="button"
            onClick={handleStartAnalysis}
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
                <span>Ετοιμάζω το πρώτο βήμα...</span>
              </>
            ) : (
              <span>Συνέχεια</span>
            )}
          </button>
        </section>
      )}

      {/* Stage 2: Guide_me_02 Single Micro-Action Card */}
      {plan && !isFinished && currentStep && (
        <section className="space-y-6 pt-2" aria-live="polite">
          {/* Sage Kicker */}
          <div className="text-center">
            <span
              className="text-xs sm:text-sm font-extrabold uppercase tracking-wider font-display tabular-nums"
              style={{ color: 'var(--tile-guide-sub)' }}
            >
              {currentStep.isMicroStep ? 'ΑΠΛΟΠΟΙΗΜΕΝΟ ΒΗΜΑ' : 'ΜΙΚΡΟ-ΕΝΕΡΓΕΙΑ'} (~
              {currentStep.estimatedMinutes} ΛΕΠΤΑ)
            </span>
          </div>

          {/* Centered Soft-Lavender Single-Step Focal Card */}
          <article
            className="p-7 sm:p-9 rounded-[28px] text-center space-y-4 adaptive-prose shadow-sm"
            style={{
              backgroundColor: 'var(--tile-lost-bg)',
              color: 'var(--text-primary)',
            }}
          >
            {currentStep.objectFocus && (
              <div
                className="text-xs font-bold uppercase tracking-wide"
                style={{ color: 'var(--tile-lost-sub)' }}
              >
                {currentStep.objectFocus}
              </div>
            )}

            <h2
              className="text-2xl sm:text-[28px] font-extrabold leading-snug font-display"
              style={{ color: 'var(--brand-ink)' }}
            >
              {currentStep.title}
            </h2>

            <p className="text-base sm:text-lg leading-relaxed">
              {currentStep.instruction}
            </p>

            {currentStep.tip && (
              <p className="text-sm pt-1" style={{ color: 'var(--text-secondary)' }}>
                {currentStep.tip}
              </p>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
              <ReadAloudButton
                compact
                text={`${currentStep.title}. ${currentStep.instruction}`}
                autoPlay={profile.autoReadAloud}
                label="Άκουσε το βήμα"
              />
            </div>

            {/* Integrated Task Countdown Timer + Sensory Alarm */}
            {profile.timerEnabled && (
              <div
                className="mt-2 p-3.5 rounded-[20px] flex flex-wrap items-center justify-between gap-2.5 text-left"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-ink)' }} aria-hidden="true" />
                  <span
                    className="text-lg font-extrabold font-mono-tabular"
                    style={{ color: 'var(--brand-ink)' }}
                  >
                    {formatTimer(secondsLeft)}
                  </span>
                  {timerDoneBanner && (
                    <span
                      className="text-xs font-extrabold px-2.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'var(--tile-guide-bg)',
                        color: 'var(--tile-guide-sub)',
                      }}
                    >
                      Τέλος χρόνου!
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (secondsLeft === 0) {
                        const mins = Math.max(1, currentStep.estimatedMinutes || 3);
                        setSecondsLeft(mins * 60);
                        setTimerDoneBanner(false);
                      }
                      setTimerRunning((r) => !r);
                    }}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer"
                    style={{
                      backgroundColor: timerRunning
                        ? 'var(--tile-todo-bg)'
                        : 'var(--tile-guide-bg)',
                      color: timerRunning ? 'var(--tile-todo-sub)' : 'var(--tile-guide-sub)',
                    }}
                  >
                    {timerRunning ? (
                      <>
                        <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Παύση</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Έναρξη</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const mins = Math.max(1, currentStep.estimatedMinutes || 3);
                      setSecondsLeft(mins * 60);
                      setTimerRunning(false);
                      setTimerDoneBanner(false);
                    }}
                    aria-label="Επαναφορά χρονομέτρου"
                    className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </article>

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

          {/* 3-button row matching Guide_me_02: < Προηγούμενο | Απλοποίηση | Επόμενο > */}
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              disabled={currentIndex === 0}
              className="py-3 px-2.5 rounded-full border text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1 cursor-pointer min-h-[48px] disabled:opacity-40"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Προηγούμενο</span>
            </button>

            <button
              type="button"
              onClick={handleMakeSmaller}
              disabled={breakingDown}
              className="py-3 px-2.5 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[48px] disabled:opacity-60"
              style={{
                backgroundColor: 'var(--tile-study-bg)',
                color: 'var(--tile-study-sub)',
              }}
            >
              {breakingDown ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{breakingDown ? 'Μικραίνει...' : 'Απλοποίηση'}</span>
            </button>

            <button
              type="button"
              onClick={handleNextStep}
              className="py-3 px-2.5 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer min-h-[48px]"
              style={{
                backgroundColor:
                  currentIndex + 1 === steps.length
                    ? 'var(--accent-primary)'
                    : 'var(--bg-surface)',
                color:
                  currentIndex + 1 === steps.length
                    ? 'var(--accent-text)'
                    : 'var(--brand-ink)',
                border:
                  currentIndex + 1 === steps.length
                    ? 'none'
                    : '1px solid var(--border-hairline)',
              }}
            >
              <span className="truncate">
                {currentIndex + 1 === steps.length ? 'Τέλος' : 'Επόμενο'}
              </span>
              {currentIndex + 1 === steps.length ? (
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Centered Sage Step Progress Pill */}
          <div className="flex flex-col items-center gap-2">
            <span
              className="px-5 py-2 rounded-full text-xs font-extrabold uppercase tracking-wider font-mono-tabular"
              style={{
                backgroundColor: 'var(--tile-guide-bg)',
                color: 'var(--tile-guide-sub)',
              }}
            >
              ΒΗΜΑ {currentIndex + 1} ΑΠΟ {steps.length}
            </span>
            {plan.reassurance && (
              <p className="text-xs text-center max-w-sm" style={{ color: 'var(--text-muted)' }}>
                {plan.reassurance}
              </p>
            )}
          </div>
        </section>
      )}

      {/* Stage 3: Calm Completion */}
      {plan && isFinished && (
        <section
          className="p-8 rounded-[28px] text-center space-y-5 shadow-sm"
          style={{
            backgroundColor: 'var(--tile-guide-bg)',
            color: 'var(--text-primary)',
          }}
        >
          <div
            className="w-12 h-12 rounded-full mx-auto flex items-center justify-center"
            style={{
              backgroundColor: 'var(--tile-guide-sub)',
              color: '#ffffff',
            }}
          >
            <Check className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2
            className="text-2xl font-extrabold font-display"
            style={{ color: 'var(--brand-ink)' }}
          >
            Τα κατάφερες, ένα βήμα τη φορά.
          </h2>
          <p className="text-sm sm:text-base" style={{ color: 'var(--text-secondary)' }}>
            Ολοκληρώθηκαν{' '}
            <span className="font-mono-tabular font-bold">{completedIds.length}</span> βήματα.
            Πάρε μια ήρεμη ανάσα πριν το επόμενο.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleReset}
              className="px-6 py-3 rounded-full text-sm font-extrabold cursor-pointer min-h-[46px]"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-text)',
              }}
            >
              Νέα εργασία
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="px-6 py-3 rounded-full text-sm font-bold cursor-pointer min-h-[46px]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
              }}
            >
              Αρχική
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
