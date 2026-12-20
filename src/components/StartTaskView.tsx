import { useState, useRef, useEffect } from 'react';
import {
  Camera,
  Image as ImageIcon,
  ChevronLeft,
  Check,
  RotateCcw,
  Loader2,
  X,
  Sparkles,
} from 'lucide-react';
import type {
  AccessibilityProfile,
  EnergyLevel,
  TaskPlanResponse,
  TaskStep,
} from '../types/accessibility';
import { MITOS_MODES } from '../utils/mitosModes';
import { fileToEncodedMedia, urlToEncodedImage, type EncodedMedia } from '../utils/mediaHelpers';
import { startTaskApi, breakDownStepApi } from '../utils/apiClient';
import {
  notifyTaskBreakdownRequested,
  notifyTaskStepCompleted,
} from '../utils/hfaClient';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import { ReadAloudButton } from './ReadAloudButton';
import { FocusTimerPanel } from './FocusTimerPanel';
import { AacPictogram } from './AacPictogram';

const DEMO_DESK_IMAGE = '/src/assets/images/demo_cluttered_desk_1795857332337.jpg';

const ENERGY_PILLS: Array<{ id: EnergyLevel; label: string }> = [
  { id: 'low', label: 'Χαμηλή' },
  { id: 'medium', label: 'Μέτρια' },
  { id: 'high', label: 'Υψηλή' },
];

interface StartTaskViewProps {
  profile: AccessibilityProfile;
  initialDescription?: string;
  onConsumeInitialDescription?: () => void;
  onTriggerScreenFlash?: () => void;
  onStepCompleted?: (stepTitle: string) => void;
  onAllStepsCompleted?: (contextTitle: string) => void;
  onBackHome: () => void;
}

export function StartTaskView({
  profile,
  initialDescription,
  onConsumeInitialDescription,
  onTriggerScreenFlash,
  onStepCompleted,
  onAllStepsCompleted,
  onBackHome,
}: StartTaskViewProps) {
  const modeTitle = MITOS_MODES[profile.mode]?.buttons.stepView || 'Καθοδήγησέ με';

  const [description, setDescription] = useState(initialDescription || '');
  const [energyLevel, setEnergyLevel] = useState<EnergyLevel>(profile.energy_level || 'medium');
  const [media, setMedia] = useState<EncodedMedia | null>(null);
  const [loading, setLoading] = useState(false);
  const [breakingDown, setBreakingDown] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [plan, setPlan] = useState<TaskPlanResponse | null>(null);
  const [steps, setSteps] = useState<TaskStep[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [isFinished, setIsFinished] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setEnergyLevel(profile.energy_level || 'medium');
  }, [profile.energy_level]);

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
      const encoded = await fileToEncodedMedia(file, 'scene');
      setMedia(encoded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Αδυναμία φόρτωσης φωτογραφίας.');
    }
  };

  const handleLoadDemo = async () => {
    setError(null);
    try {
      const encoded = await urlToEncodedImage(DEMO_DESK_IMAGE, 'Ακατάστατο γραφείο μελέτης', 'scene');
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
      setError('Πρόσθεσε μια φωτογραφία ή πες σύντομα ποια εργασία θέλεις να σπάσουμε σε βήματα.');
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
      // Offline-friendly fallback so single-step flow works even without network
      const fallbackSteps: TaskStep[] = [
        {
          id: `offline-1-${Date.now()}`,
          title: 'Ετοίμασε τον χώρο για 2 λεπτά',
          instruction: `Πλησίασε το σημείο για: "${description.trim() || 'την εργασία σου'}" και άφησε μόνο ό,τι χρειάζεσαι.`,
          estimatedMinutes: 3,
          tip: 'Ένα μικρό ξεκίνημα αρκεί.',
        },
        {
          id: `offline-2-${Date.now()}`,
          title: 'Κάνε το πρώτο μικρό κομμάτι',
          instruction: 'Αφιέρωσε 5 ήρεμα λεπτά στο πιο εύκολο μέρος της εργασίας.',
          estimatedMinutes: 5,
        },
        {
          id: `offline-3-${Date.now()}`,
          title: 'Κλείσε & δώσε ένα μπράβο στον εαυτό σου',
          instruction: 'Σημείωσε πού έφτασες και πάρε μια ανάσα.',
          estimatedMinutes: 2,
        },
      ];
      setPlan({
        detectedContext: description.trim() || 'Εργασία βήμα-βήμα',
        reassurance: 'Πάμε ήρεμα, strictly ένα βήμα τη φορά.',
        steps: fallbackSteps,
      });
      setSteps(fallbackSteps);
      setCurrentIndex(0);
      setCompletedIds([]);
      setIsFinished(false);
      if (err instanceof Error && err.message) {
        setError(null);
      }
    } finally {
      setLoading(false);
    }
  };

  const currentStep = steps[currentIndex];

  const handleCompleteCurrentStep = () => {
    if (!currentStep) return;
    setCompletedIds((prev) => (prev.includes(currentStep.id) ? prev : [...prev, currentStep.id]));
    notifyTaskStepCompleted();
    onStepCompleted?.(currentStep.title);

    if (profile.alertVibration && typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(80);
    }

    if (currentIndex + 1 < steps.length) {
      setCurrentIndex((i) => i + 1);
    } else {
      setIsFinished(true);
      onAllStepsCompleted?.(plan?.detectedContext || description || 'Ολοκλήρωση βημάτων');
    }
  };

  const handleMakeSmaller = async () => {
    if (!currentStep || !plan) return;
    notifyTaskBreakdownRequested();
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
    <div className="max-w-xl mx-auto px-4 sm:px-5 pt-2 pb-10 space-y-6 text-left">
      <div className="flex items-center justify-between gap-3">
        <h1
          className="text-2xl sm:text-3xl font-extrabold tracking-tight font-display"
          style={{ color: 'var(--brand-ink)' }}
        >
          {modeTitle}
        </h1>
        {plan && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-bold cursor-pointer min-h-[44px]"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Νέα εργασία</span>
          </button>
        )}
      </div>

      <FocusTimerPanel
        profile={profile}
        onTriggerScreenFlash={onTriggerScreenFlash}
        suggestedMinutes={currentStep?.estimatedMinutes}
        suggestedLabel="βήμα"
      />

      {/* Stage 1: Single task input */}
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
            Ποια εργασία θέλεις να κάνουμε βήμα-βήμα;
          </h2>

          <div
            className="p-4 rounded-[22px] space-y-3"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            <label htmlFor="guide-task-input" className="sr-only">
              Περιγραφή εργασίας
            </label>
            <textarea
              id="guide-task-input"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="π.χ. Να ετοιμάσω την τσάντα μου, να τακτοποιήσω το γραφείο, να πληρώσω έναν λογαριασμό..."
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
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-bold cursor-pointer min-h-[44px]"
                style={{
                  backgroundColor: 'var(--tile-study-bg)',
                  color: 'var(--tile-study-sub)',
                }}
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
                <span>Κάμερα</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-bold cursor-pointer min-h-[44px]"
                style={{
                  backgroundColor: 'var(--tile-lost-bg)',
                  color: 'var(--tile-lost-sub)',
                }}
              >
                <ImageIcon className="w-4 h-4" aria-hidden="true" />
                <span>Φωτογραφία</span>
              </button>
              <button
                type="button"
                onClick={handleLoadDemo}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-bold cursor-pointer min-h-[44px]"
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

          <div className="space-y-2">
            <div className="text-sm font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              Επίπεδο ενέργειας για αυτά τα βήματα:
            </div>
            <div className="grid grid-cols-3 gap-2">
              {ENERGY_PILLS.map((opt) => {
                const active = energyLevel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEnergyLevel(opt.id)}
                    aria-pressed={active}
                    className="py-3 px-3 rounded-2xl text-sm font-bold cursor-pointer transition-colors min-h-[52px]"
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

          <button
            type="button"
            onClick={handleStartAnalysis}
            disabled={loading}
            className="w-full min-h-[80px] py-4 px-6 rounded-3xl text-lg font-extrabold font-display inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-transform active:scale-[0.99]"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-text)',
            }}
          >
            {loading ? (
              <>
                <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
                <span>Ετοιμάζω το 1ο βήμα...</span>
              </>
            ) : (
              <span>Σπάσε το σε βήματα</span>
            )}
          </button>
        </section>
      )}

      {/* Stage 2: STRICTLY ONE STEP AT A TIME (steps[currentIndex]) */}
      {plan && !isFinished && currentStep && (
        <section className="space-y-5 pt-1" aria-live="polite">
          <div className="flex items-center justify-between gap-2">
            <span
              className="px-4 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-wider font-mono-tabular"
              style={{
                backgroundColor: 'var(--tile-guide-bg)',
                color: 'var(--tile-guide-sub)',
              }}
            >
              ΒΗΜΑ {currentIndex + 1} ΑΠΟ {steps.length} (~{currentStep.estimatedMinutes} ΛΕΠΤΑ)
            </span>
            {currentStep.isMicroStep && (
              <span
                className="text-xs font-extrabold"
                style={{ color: 'var(--tile-study-sub)' }}
              >
                Απλοποιημένο μικρο-βήμα
              </span>
            )}
          </div>

          <article
            className="p-6 sm:p-8 rounded-[28px] text-left space-y-4 adaptive-prose shadow-sm border"
            style={{
              backgroundColor: 'var(--tile-lost-bg)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            {(profile.aacSymbolSet || 'arasaac') !== 'off' && (
              <div className="flex justify-start">
                <AacPictogram
                  text={`${currentStep.objectFocus || ''} ${currentStep.title} ${currentStep.instruction}`}
                  symbolSet={profile.aacSymbolSet || 'arasaac'}
                  theme={profile.visualTheme}
                  localOnlyMode={profile.localOnlyMode}
                  fallbackSlug="steps"
                  fallbackQuery="ξεκινώ"
                  size="lg"
                  showLabel
                />
              </div>
            )}

            {currentStep.objectFocus && (
              <div
                className="text-xs font-extrabold uppercase tracking-wide"
                style={{ color: 'var(--tile-lost-sub)' }}
              >
                Εστίαση: {currentStep.objectFocus}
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
              <p className="text-sm pt-1 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Συμβουλή: {currentStep.tip}
              </p>
            )}

            <div className="pt-2">
              <ReadAloudButton
                compact
                text={`${currentStep.title}. ${currentStep.instruction}`}
                autoPlay={profile.autoReadAloud}
                label="Άκουσε το βήμα"
              />
            </div>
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

          {/* Primary Motor-Accessible >=80px Advance CTA: ONLY advances on user confirmation */}
          <button
            type="button"
            onClick={handleCompleteCurrentStep}
            className="w-full min-h-[84px] px-6 py-4 rounded-[26px] text-lg sm:text-xl font-extrabold font-display inline-flex items-center justify-center gap-3 cursor-pointer shadow-md transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-text)',
            }}
          >
            <Check className="w-7 h-7 shrink-0" aria-hidden="true" />
            <span>Ολοκλήρωσα / Έτοιμο</span>
          </button>

          {/* Secondary controls */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              disabled={currentIndex === 0}
              className="py-3.5 px-4 rounded-2xl border text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[54px] disabled:opacity-40"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Προηγούμενο βήμα</span>
            </button>

            <button
              type="button"
              onClick={handleMakeSmaller}
              disabled={breakingDown}
              className="py-3.5 px-4 rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[54px] disabled:opacity-60"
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
              <span>{breakingDown ? 'Μικραίνει...' : 'Κάνε το πιο μικρό'}</span>
            </button>
          </div>
        </section>
      )}

      {/* Stage 3: Calm Completion */}
      {plan && isFinished && (
        <section
          className="p-7 rounded-[28px] text-left space-y-5 shadow-sm border"
          style={{
            backgroundColor: 'var(--tile-guide-bg)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        >
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center"
            style={{
              backgroundColor: 'var(--tile-guide-sub)',
              color: '#ffffff',
            }}
          >
            <Check className="w-8 h-8" aria-hidden="true" />
          </div>
          <h2
            className="text-2xl font-extrabold font-display"
            style={{ color: 'var(--brand-ink)' }}
          >
            Τα κατάφερες, ένα βήμα τη φορά!
          </h2>
          <p className="text-base" style={{ color: 'var(--text-secondary)' }}>
            Ολοκληρώθηκαν{' '}
            <span className="font-mono-tabular font-bold">{completedIds.length}</span> βήματα.
            Η πρόοδός σου προστέθηκε στις μικρές σου νίκες 48 ωρών.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={handleReset}
              className="flex-1 min-h-[64px] px-6 py-3 rounded-2xl text-base font-extrabold cursor-pointer"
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
              className="flex-1 min-h-[64px] px-6 py-3 rounded-2xl text-base font-bold cursor-pointer border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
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
