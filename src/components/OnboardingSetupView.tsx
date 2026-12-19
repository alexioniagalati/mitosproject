import { useState, useEffect } from 'react';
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
  Mail,
  Phone,
  Info,
  X,
} from 'lucide-react';
import type { AccessibilityProfile, DifficultyId } from '../types/accessibility';
import { MitosBuddyMascot } from './MitosIcons';

export type OnboardingStepNumber = 1 | 2 | 3 | 4;

interface OnboardingSetupViewProps {
  profile: AccessibilityProfile;
  initialStep?: OnboardingStepNumber;
  onUpdate: (patch: Partial<AccessibilityProfile>) => void;
  onFinish: () => void;
  onStartSurvey: () => void;
}

const STEP_TABS: Array<{ step: OnboardingStepNumber; label: string }> = [
  { step: 1, label: '1. Δυσκολίες' },
  { step: 2, label: '2. Προτιμήσεις' },
  { step: 3, label: '3. Εξατομίκευση' },
  { step: 4, label: '4. Προφίλ' },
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
  id: 'large-text' | 'simple-language' | 'voice-read' | 'color-blind';
  label: string;
  icon: typeof Type;
  apply: (selected: boolean, p: AccessibilityProfile) => Partial<AccessibilityProfile>;
}

const PREFERENCE_CARDS: PreferenceCard[] = [
  {
    id: 'large-text',
    label: 'Μεγάλα γράμματα',
    icon: Type,
    apply: (selected, p) => ({
      fontScale: selected ? 1.18 : 1,
      easyReading: selected ? true : p.easyReading,
    }),
  },
  {
    id: 'simple-language',
    label: 'Απλή γλώσσα',
    icon: MessageSquareText,
    apply: (selected) =>
      selected
        ? {
            languageLevel: 'very-simple',
            avoidDoubleNegatives: true,
            includeGlossary: true,
            easyReading: true,
          }
        : { languageLevel: 'clear', literalLanguage: false },
  },
  {
    id: 'voice-read',
    label: 'Φωνητική ανάγνωση',
    icon: Volume2,
    apply: (selected) => ({ autoReadAloud: selected }),
  },
  {
    id: 'color-blind',
    label: 'Αχρωματοψία',
    icon: Palette,
    apply: (selected) => ({
      colorBlindSupport: selected,
      highlightKeyConcepts: selected,
    }),
  },
];

function isValidEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val.trim());
}

function isValidPhone(val: string): boolean {
  const digits = val.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
}

export function OnboardingSetupView({
  profile,
  initialStep = 1,
  onUpdate,
  onFinish,
  onStartSurvey,
}: OnboardingSetupViewProps) {
  const [step, setStep] = useState<OnboardingStepNumber>(initialStep);
  const [showHelp, setShowHelp] = useState(false);
  const [selectedPrefs, setSelectedPrefs] = useState<string[]>([]);

  // Step 4: Profile creation state
  const [authMethod, setAuthMethod] = useState<'email' | 'phone'>(
    profile.account?.method === 'phone' ? 'phone' : 'email'
  );
  const [displayName, setDisplayName] = useState(profile.account?.displayName || '');
  const [identifier, setIdentifier] = useState(profile.account?.identifier || '');
  const [rememberMe, setRememberMe] = useState<boolean>(
    profile.account ? profile.rememberMe : true
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [googleNotice, setGoogleNotice] = useState(false);

  useEffect(() => {
    setStep(initialStep);
  }, [initialStep]);

  const toggleDifficulty = (id: DifficultyId) => {
    const exists = profile.difficulties.includes(id);
    const next = exists
      ? profile.difficulties.filter((d) => d !== id)
      : [...profile.difficulties, id];

    onUpdate({ difficulties: next });
  };

  const togglePreference = (card: PreferenceCard) => {
    const isCurrentlySelected = selectedPrefs.includes(card.id);
    const nextSelected = !isCurrentlySelected;
    setSelectedPrefs((prev) =>
      nextSelected ? [...prev, card.id] : prev.filter((id) => id !== card.id)
    );
    onUpdate(card.apply(nextSelected, profile));
  };

  const answeredCount = Object.values(profile.surveyAnswers || {}).filter(
    (v) => v && v.trim().length > 0
  ).length;

  const handleCreateProfile = () => {
    const trimmed = identifier.trim();
    if (authMethod === 'email') {
      if (!isValidEmail(trimmed)) {
        setFormError('Συμπλήρωσε ένα έγκυρο email (π.χ. name@example.com).');
        return;
      }
    } else if (!isValidPhone(trimmed)) {
      setFormError('Συμπλήρωσε έναν έγκυρο αριθμό κινητού (τουλάχιστον 8 ψηφία).');
      return;
    }

    setFormError(null);
    onUpdate({
      account: {
        method: authMethod,
        identifier: trimmed,
        displayName: displayName.trim() || undefined,
        rememberMe,
        createdAt: new Date().toISOString(),
      },
      rememberMe,
      hasCompletedSetup: true,
    });
    onFinish();
  };

  const handleContinue = () => {
    if (step < 4) {
      setStep((s) => (s + 1) as OnboardingStepNumber);
    } else {
      handleCreateProfile();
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
                onClick={() => setStep((s) => (s - 1) as OnboardingStepNumber)}
                aria-label="Προηγούμενο βήμα"
                className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--brand-ink)',
                }}
              >
                <ChevronLeft className="w-5 h-5" aria-hidden="true" />
              </button>
            ) : (
              <span className="w-11" aria-hidden="true" />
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

          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={onFinish}
              className="min-h-[44px] min-w-[44px] px-3 rounded-full text-sm font-bold inline-flex items-center justify-center cursor-pointer hover:opacity-80"
              style={{ color: 'var(--text-primary)' }}
            >
              Skip
            </button>
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              aria-label="Βοήθεια για τη ρύθμιση"
              aria-expanded={showHelp}
              className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer"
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
                Γιατί αυτά τα 4 σύντομα βήματα;
              </span>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                aria-label="Κλείσιμο βοήθειας"
                className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer shrink-0"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Προσαρμόζουμε αμέσως το μέγεθος κειμένου, την απλότητα της γλώσσας, τα βήματα και το
              προσωπικό σου προφίλ. Όλα αποθηκεύονται στη συσκευή σου και αλλάζουν όποτε θέλεις.
            </p>
          </div>
        )}

        {/* Smiling Buddy Mascot */}
        <div className="flex flex-col items-center gap-1 pt-1">
          <MitosBuddyMascot size={step === 4 ? 74 : 92} className="mitos-float" />
          <h1 className="sr-only">Ρύθμιση προσβασιμότητας mitos</h1>
        </div>

        {/* 4-Tab Stepper */}
        <div
          role="tablist"
          aria-label="Βήματα ρύθμισης"
          className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 items-center border-b pb-3"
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
                className="min-h-[44px] py-2 px-2 rounded-full text-xs font-extrabold font-display text-center truncate cursor-pointer transition-colors"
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

        {/* STEP 1: 1. Δυσκολίες */}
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

        {/* STEP 2: 2. Προτιμήσεις */}
        {step === 2 && (
          <section aria-label="Επιλογή προτιμήσεων" className="grid grid-cols-2 gap-3.5 pt-1">
            {PREFERENCE_CARDS.map((card) => {
              const Icon = card.icon;
              const selected = selectedPrefs.includes(card.id);
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => togglePreference(card)}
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

        {/* STEP 3: 3. Εξατομίκευση */}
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

            <button
              type="button"
              onClick={() => setStep(4)}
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

        {/* STEP 4: 4. Δημιουργία προφίλ */}
        {step === 4 && (
          <section
            aria-label="Δημιουργία προφίλ"
            className="p-5 sm:p-6 rounded-[28px] border space-y-4 shadow-sm"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="space-y-1">
              <h2
                className="text-xl font-extrabold font-display"
                style={{ color: 'var(--brand-ink)' }}
              >
                Δημιουργία προφίλ
              </h2>
              <p className="text-xs leading-snug" style={{ color: 'var(--text-secondary)' }}>
                Αποθήκευσε τις ρυθμίσεις σου με το email ή το κινητό σου.
              </p>
            </div>

            {/* Email / Mobile Toggle */}
            <div
              role="group"
              aria-label="Τρόπος δημιουργίας προφίλ"
              className="grid grid-cols-2 gap-1.5 p-1 rounded-full"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('email');
                  setFormError(null);
                  if (profile.account?.method !== 'email' && !identifier.includes('@')) {
                    setIdentifier('');
                  }
                }}
                aria-pressed={authMethod === 'email'}
                className="py-2.5 px-3 rounded-full text-xs sm:text-sm font-extrabold font-display flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: authMethod === 'email' ? 'var(--bg-surface)' : 'transparent',
                  color: authMethod === 'email' ? 'var(--brand-ink)' : 'var(--text-secondary)',
                  boxShadow: authMethod === 'email' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Email</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('phone');
                  setFormError(null);
                  if (profile.account?.method !== 'phone' && identifier.includes('@')) {
                    setIdentifier('');
                  }
                }}
                aria-pressed={authMethod === 'phone'}
                className="py-2.5 px-3 rounded-full text-xs sm:text-sm font-extrabold font-display flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: authMethod === 'phone' ? 'var(--bg-surface)' : 'transparent',
                  color: authMethod === 'phone' ? 'var(--brand-ink)' : 'var(--text-secondary)',
                  boxShadow: authMethod === 'phone' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Κινητό</span>
              </button>
            </div>

            {/* Profile Form Fields */}
            <div className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="profile-display-name"
                  className="block text-xs font-bold px-1"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Όνομα (προαιρετικό)
                </label>
                <input
                  id="profile-display-name"
                  type="text"
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="π.χ. Μαρία"
                  className="w-full px-4 py-3 rounded-[16px] border text-sm focus:outline-none"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="profile-identifier"
                  className="block text-xs font-bold px-1"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {authMethod === 'email' ? 'Email' : 'Κινητό τηλέφωνο'}
                </label>
                <input
                  id="profile-identifier"
                  type={authMethod === 'email' ? 'email' : 'tel'}
                  inputMode={authMethod === 'email' ? 'email' : 'tel'}
                  autoComplete={authMethod === 'email' ? 'email' : 'tel'}
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreateProfile();
                    }
                  }}
                  placeholder={authMethod === 'email' ? 'name@example.com' : '69XXXXXXXX'}
                  className="w-full px-4 py-3 rounded-[16px] border text-sm focus:outline-none"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: formError ? 'var(--tile-todo-sub)' : 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              {formError && (
                <p
                  role="alert"
                  className="text-xs font-bold px-3 py-2 rounded-[14px]"
                  style={{
                    backgroundColor: 'var(--tile-todo-bg)',
                    color: 'var(--tile-todo-sub)',
                  }}
                >
                  {formError}
                </p>
              )}

              {/* Remember me button */}
              <button
                type="button"
                onClick={() => setRememberMe((prev) => !prev)}
                aria-pressed={rememberMe}
                className="w-full p-3.5 rounded-[18px] border-2 flex items-center gap-3 text-left cursor-pointer transition-colors"
                style={{
                  backgroundColor: rememberMe ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                  borderColor: rememberMe ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                }}
              >
                <span
                  aria-hidden="true"
                  className="w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: rememberMe ? 'var(--tile-guide-sub)' : 'var(--bg-surface)',
                    borderColor: rememberMe ? 'var(--tile-guide-sub)' : 'var(--border-strong)',
                    color: '#ffffff',
                  }}
                >
                  {rememberMe && <Check className="w-4 h-4" strokeWidth={3} />}
                </span>
                <div className="space-y-0.5 min-w-0">
                  <div
                    className="text-sm font-extrabold font-display"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Remember me
                  </div>
                  <p className="text-xs leading-snug" style={{ color: 'var(--text-secondary)' }}>
                    Να με θυμάσαι σε αυτή τη συσκευή για άμεση είσοδο.
                  </p>
                </div>
              </button>
            </div>

            {/* Divider */}
            <div className="flex items-center gap-3" aria-hidden="true">
              <span className="h-px flex-1" style={{ backgroundColor: 'var(--border-hairline)' }} />
              <span className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                ή
              </span>
              <span className="h-px flex-1" style={{ backgroundColor: 'var(--border-hairline)' }} />
            </div>

            {/* Google Sign-In button */}
            <button
              type="button"
              onClick={() => setGoogleNotice((v) => !v)}
              className="w-full py-3.5 px-4 rounded-full border-2 text-sm font-extrabold font-display flex items-center justify-center gap-2.5 cursor-pointer min-h-[50px] transition-transform active:scale-[0.99]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              <span>Σύνδεση με Google</span>
            </button>

            {googleNotice && (
              <div
                role="status"
                className="p-3.5 rounded-[16px] border flex items-start gap-2.5 text-xs leading-relaxed"
                style={{
                  backgroundColor: 'var(--tile-study-bg)',
                  borderColor: 'var(--tile-study-sub)',
                  color: 'var(--tile-study-sub)',
                }}
              >
                <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Η ζωντανή σύνδεση με Google απαιτεί ενεργοποίηση του Firebase Authentication.
                  Μπορείς να δημιουργήσεις αμέσως το προφίλ σου παραπάνω με Email ή Κινητό.
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={onFinish}
              className="w-full py-2.5 px-4 rounded-full text-xs font-bold font-display cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--brand-ink)',
              }}
            >
              Συνέχεια χωρίς προφίλ
            </button>
          </section>
        )}
      </div>

      {/* Bottom Sticky-feeling Progress Indicator + Continue Pill */}
      <div className="space-y-3 pt-4">
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-2" aria-hidden="true">
            {[1, 2, 3, 4].map((seg) => (
              <span
                key={seg}
                className="h-1.5 w-8 rounded-full transition-colors"
                style={{
                  backgroundColor:
                    seg <= step ? 'var(--accent-primary)' : 'var(--border-hairline)',
                }}
              />
            ))}
          </div>
          <span className="text-xs font-bold font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
            Βήμα {step} από 4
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
          {step === 4 ? 'Δημιουργία προφίλ' : `Συνέχεια (${step}/4)`}
        </button>
      </div>
    </div>
  );
}

