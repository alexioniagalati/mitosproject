import { useState } from 'react';
import {
  Check,
  ChevronLeft,
  HelpCircle,
  Eye,
  Ear,
  Hand,
  Brain,
  Type,
  MessageSquareText,
  Volume2,
  Palette,
  X,
} from 'lucide-react';
import type { AccessibilityProfile, DifficultyId } from '../types/accessibility';
import { MitosBuddyMascot } from './MitosIcons';

interface OnboardingSetupViewProps {
  profile: AccessibilityProfile;
  onUpdate: (patch: Partial<AccessibilityProfile>) => void;
  onFinish: () => void;
  onStartSurvey: () => void;
}

const STEP_TABS = [
  { step: 1 as const, label: '1. Δυσκολίες' },
  { step: 2 as const, label: '2. Προτιμήσεις' },
  { step: 3 as const, label: '3. Εξατομίκευση' },
];

const DIFFICULTY_CARDS: Array<{
  id: DifficultyId;
  label: string;
  icon: typeof Eye;
}> = [
  { id: 'vision', label: 'Όραση', icon: Eye },
  { id: 'hearing', label: 'Ακοή', icon: Ear },
  { id: 'motor', label: 'Κίνηση', icon: Hand },
  { id: 'focus', label: 'Δυνατότητα εστίασης και κατανόησης', icon: Brain },
];

interface PreferenceCard {
  id: string;
  label: string;
  icon: typeof Type;
  isActive: (p: AccessibilityProfile) => boolean;
  toggle: (p: AccessibilityProfile) => Partial<AccessibilityProfile>;
}

const PREFERENCE_CARDS: PreferenceCard[] = [
  {
    id: 'large-text',
    label: 'Μεγάλα γράμματα',
    icon: Type,
    isActive: (p) => p.fontScale >= 1.15,
    toggle: (p) => ({
      fontScale: p.fontScale >= 1.15 ? 1 : 1.18,
      easyReading: p.fontScale >= 1.15 ? p.easyReading : true,
    }),
  },
  {
    id: 'simple-language',
    label: 'Απλή γλώσσα',
    icon: MessageSquareText,
    isActive: (p) => p.languageLevel === 'very-simple',
    toggle: (p) =>
      p.languageLevel === 'very-simple'
        ? { languageLevel: 'clear', literalLanguage: false }
        : {
            languageLevel: 'very-simple',
            avoidDoubleNegatives: true,
            includeGlossary: true,
            easyReading: true,
          },
  },
  {
    id: 'voice-read',
    label: 'Φωνητική ανάγνωση',
    icon: Volume2,
    isActive: (p) => p.autoReadAloud,
    toggle: (p) => ({ autoReadAloud: !p.autoReadAloud }),
  },
  {
    id: 'color-blind',
    label: 'Αχρωματοψία',
    icon: Palette,
    isActive: (p) => p.colorBlindSupport,
    toggle: (p) => ({
      colorBlindSupport: !p.colorBlindSupport,
      highlightKeyConcepts: true,
    }),
  },
];

export function OnboardingSetupView({
  profile,
  onUpdate,
  onFinish,
  onStartSurvey,
}: OnboardingSetupViewProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [showHelp, setShowHelp] = useState(false);

  const toggleDifficulty = (id: DifficultyId) => {
    const exists = profile.difficulties.includes(id);
    const next = exists
      ? profile.difficulties.filter((d) => d !== id)
      : [...profile.difficulties, id];

    const patch: Partial<AccessibilityProfile> = { difficulties: next };

    // Apply gentle functional defaults when newly activated
    if (!exists) {
      if (id === 'vision') {
        patch.fontScale = Math.max(profile.fontScale, 1.15);
        patch.colorBlindSupport = true;
      } else if (id === 'hearing') {
        patch.alertScreenFlash = true;
        patch.alertVibration = true;
      } else if (id === 'focus') {
        patch.stepGranularity = 'micro';
        patch.highlightKeyConcepts = true;
      }
    }
    onUpdate(patch);
  };

  const answeredCount = Object.values(profile.surveyAnswers || {}).filter(
    (v) => v && v.trim().length > 0
  ).length;

  const handleContinue = () => {
    if (step < 3) {
      setStep((s) => (s + 1) as 1 | 2 | 3);
    } else {
      onFinish();
    }
  };

  return (
    <div
      aria-label="Ρύθμιση προφίλ mitos"
      className="min-h-screen max-w-md mx-auto px-5 pt-5 pb-8 flex flex-col justify-between gap-5"
    >
      {/* Top Row: Optional Back Arrow | Centered mitos. | Skip (?) */}
      <div className="space-y-4">
        <div className="grid grid-cols-3 items-center">
          <div className="flex justify-start">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}
                aria-label="Προηγούμενο βήμα"
                className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--brand-ink)',
                }}
              >
                <ChevronLeft className="w-5 h-5" aria-hidden="true" />
              </button>
            ) : (
              <span className="w-10" aria-hidden="true" />
            )}
          </div>

          <div className="flex justify-center">
            <span
              className="text-3xl font-extrabold tracking-tight font-display select-none"
              style={{ color: 'var(--brand-ink)' }}
            >
              mitos.
            </span>
          </div>

          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={onFinish}
              className="px-2.5 py-1.5 rounded-full text-sm font-bold cursor-pointer hover:opacity-80"
              style={{ color: 'var(--text-primary)' }}
            >
              Skip
            </button>
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              aria-label="Βοήθεια για τη ρύθμιση"
              aria-expanded={showHelp}
              className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
            >
              <HelpCircle className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Help Popover */}
        {showHelp && (
          <div
            role="dialog"
            aria-label="Πληροφορίες ρύθμισης"
            className="p-4 rounded-[22px] border text-sm space-y-2 shadow-sm"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
                Γιατί αυτές οι 3 σύντομες επιλογές;
              </span>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                aria-label="Κλείσιμο βοήθειας"
                className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Προσαρμόζουμε αμέσως το μέγεθος κειμένου, την απλότητα της γλώσσας και τα βήματα
              στον δικό σου ρυθμό. Όλα αποθηκεύονται μόνο στη συσκευή σου και αλλάζουν όποτε
              θέλεις.
            </p>
          </div>
        )}

        {/* Smiling Buddy Mascot */}
        <div className="flex flex-col items-center gap-1 pt-1">
          <MitosBuddyMascot size={92} className="mitos-float" />
          <h1 className="sr-only">Ρύθμιση προσβασιμότητας mitos</h1>
        </div>

        {/* 3-Tab Stepper matching StartScreen_01 / 02 / 03 */}
        <div
          role="tablist"
          aria-label="Βήματα ρύθμισης"
          className="grid grid-cols-3 gap-1.5 items-center border-b pb-3"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          {STEP_TABS.map((t) => {
            const active = step === t.step;
            return (
              <button
                key={t.step}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStep(t.step)}
                className="py-2 px-2 rounded-full text-xs sm:text-[13px] font-extrabold font-display text-center truncate cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  border: active ? '2px solid var(--accent-primary)' : '2px solid transparent',
                  color: active ? 'var(--brand-ink)' : 'var(--text-secondary)',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* STEP 1: 1. Δυσκολίες (StartScreen_01) */}
        {step === 1 && (
          <section aria-label="Επιλογή δυσκολιών" className="grid grid-cols-2 gap-3.5 pt-1">
            {DIFFICULTY_CARDS.map((card) => {
              const Icon = card.icon;
              const selected = profile.difficulties.includes(card.id);
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => toggleDifficulty(card.id)}
                  aria-pressed={selected}
                  className="mitos-tile relative min-h-[150px] p-4 rounded-[24px] border-2 flex flex-col items-center justify-center gap-3 text-center cursor-pointer transition-colors shadow-sm"
                  style={{
                    backgroundColor: selected ? 'var(--tile-guide-bg)' : 'var(--bg-surface)',
                    borderColor: selected ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                    color: selected ? 'var(--tile-guide-sub)' : 'var(--text-primary)',
                  }}
                >
                  {/* Top-right selection circle */}
                  <span
                    aria-hidden="true"
                    className="absolute top-3.5 right-3.5 w-6 h-6 rounded-full border-2 flex items-center justify-center"
                    style={{
                      backgroundColor: selected ? 'var(--tile-guide-sub)' : 'transparent',
                      borderColor: selected ? 'var(--tile-guide-sub)' : 'var(--border-strong)',
                      color: '#ffffff',
                    }}
                  >
                    {selected && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                  </span>

                  <Icon
                    className="w-8 h-8"
                    style={{
                      color: selected ? 'var(--tile-guide-sub)' : 'var(--text-muted)',
                    }}
                    aria-hidden="true"
                  />
                  <span className="text-sm sm:text-[15px] font-extrabold font-display leading-snug">
                    {card.label}
                  </span>
                </button>
              );
            })}
          </section>
        )}

        {/* STEP 2: 2. Προτιμήσεις (StartScreen_02) */}
        {step === 2 && (
          <section aria-label="Επιλογή προτιμήσεων" className="grid grid-cols-2 gap-3.5 pt-1">
            {PREFERENCE_CARDS.map((card) => {
              const Icon = card.icon;
              const selected = card.isActive(profile);
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onUpdate(card.toggle(profile))}
                  aria-pressed={selected}
                  className="mitos-tile relative min-h-[150px] p-4 rounded-[24px] border-2 flex flex-col items-center justify-center gap-3 text-center cursor-pointer transition-colors shadow-sm"
                  style={{
                    backgroundColor: selected ? 'var(--tile-guide-bg)' : 'var(--bg-surface)',
                    borderColor: selected ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                    color: selected ? 'var(--tile-guide-sub)' : 'var(--text-primary)',
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="absolute top-3.5 right-3.5 w-6 h-6 rounded-full border-2 flex items-center justify-center"
                    style={{
                      backgroundColor: selected ? 'var(--tile-guide-sub)' : 'transparent',
                      borderColor: selected ? 'var(--tile-guide-sub)' : 'var(--border-strong)',
                      color: '#ffffff',
                    }}
                  >
                    {selected && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                  </span>

                  <Icon
                    className="w-8 h-8"
                    style={{
                      color: selected ? 'var(--tile-guide-sub)' : 'var(--text-muted)',
                    }}
                    aria-hidden="true"
                  />
                  <span className="text-sm sm:text-[15px] font-extrabold font-display leading-snug">
                    {card.label}
                  </span>
                </button>
              );
            })}
          </section>
        )}

        {/* STEP 3: 3. Εξατομίκευση (StartScreen_03) */}
        {step === 3 && (
          <section
            aria-label="Εξατομίκευση εμπειρίας"
            className="p-5 sm:p-6 rounded-[28px] border space-y-4 shadow-sm"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <h2
              className="text-xl font-extrabold font-display"
              style={{ color: 'var(--brand-ink)' }}
            >
              Εξατομίκευση εμπειρίας
            </h2>

            {/* Optional Consent Card matching soft-sage card in StartScreen_03 */}
            <button
              type="button"
              onClick={() => onUpdate({ surveyConsent: !profile.surveyConsent })}
              aria-pressed={profile.surveyConsent}
              className="w-full p-4 rounded-[20px] border-2 flex items-start gap-3 text-left cursor-pointer transition-colors"
              style={{
                backgroundColor: profile.surveyConsent ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                borderColor: profile.surveyConsent ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
              }}
            >
              <span
                aria-hidden="true"
                className="mt-0.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: profile.surveyConsent ? 'var(--tile-guide-sub)' : 'var(--bg-surface)',
                  borderColor: profile.surveyConsent ? 'var(--tile-guide-sub)' : 'var(--border-strong)',
                  color: '#ffffff',
                }}
              >
                {profile.surveyConsent && <Check className="w-4 h-4" strokeWidth={3} />}
              </span>
              <div className="space-y-0.5">
                <div className="text-sm font-extrabold font-display" style={{ color: 'var(--text-primary)' }}>
                  Συγκατάθεση (προαιρετική)
                </div>
                <p className="text-xs leading-snug" style={{ color: 'var(--text-secondary)' }}>
                  Συμφωνώ να χρησιμοποιηθούν οι απαντήσεις μου για εξατομίκευση.
                </p>
              </div>
            </button>

            {/* Survey Launch CTA */}
            <button
              type="button"
              onClick={() => {
                if (!profile.surveyConsent) {
                  onUpdate({ surveyConsent: true });
                }
                onStartSurvey();
              }}
              className="w-full py-3.5 px-5 rounded-full text-sm sm:text-base font-extrabold font-display cursor-pointer min-h-[50px] transition-transform active:scale-[0.99]"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-text)',
              }}
            >
              {answeredCount > 0
                ? `Συνέχεια ερωτηματολογίου (${answeredCount}/6)`
                : 'Κάνε το ερωτηματολόγιο τώρα'}
            </button>

            {/* Soft Lavender Skip Pill */}
            <button
              type="button"
              onClick={onFinish}
              className="w-full py-3 px-5 rounded-full text-sm font-bold font-display cursor-pointer min-h-[46px]"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--brand-ink)',
              }}
            >
              Παράλειψη
            </button>
          </section>
        )}
      </div>

      {/* Bottom Sticky-feeling Progress Indicator + Continue Pill */}
      <div className="space-y-3 pt-4">
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-2" aria-hidden="true">
            {[1, 2, 3].map((seg) => (
              <span
                key={seg}
                className="h-1.5 w-10 rounded-full transition-colors"
                style={{
                  backgroundColor:
                    seg <= step ? 'var(--accent-primary)' : 'var(--border-hairline)',
                }}
              />
            ))}
          </div>
          <span className="text-xs font-bold font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
            Βήμα {step} από 3
          </span>
        </div>

        <button
          type="button"
          onClick={handleContinue}
          className="w-full py-4 rounded-full text-base sm:text-lg font-extrabold font-display cursor-pointer min-h-[56px] shadow-sm transition-transform active:scale-[0.99]"
          style={{
            backgroundColor: 'var(--accent-primary)',
            color: 'var(--accent-text)',
          }}
        >
          Συνέχεια ({step}/3)
        </button>
      </div>
    </div>
  );
}
