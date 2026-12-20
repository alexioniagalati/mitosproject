import { useState } from 'react';
import { KeyRound, QrCode, ShieldCheck, UserCheck, ArrowRight, Lock, ChevronLeft, Check } from 'lucide-react';
import type { AccessibilityProfile } from '../types/accessibility';
import { MITOS_MODES } from '../utils/mitosModes';
import {
  loadProfileByPairCode,
  signInLocalAccount,
  signUpLocalAccount,
} from '../utils/syncService';
import { CustomizableBuddyAvatar } from './CustomizableBuddyAvatar';
import { ReadAloudButton } from './ReadAloudButton';
import { PrivacyPolicyModal } from './PrivacyPolicyModal';

interface AuthEntryViewProps {
  profile: AccessibilityProfile;
  initialTab?: 'signin' | 'signup' | 'pair_code';
  onBackToVersionPicker?: () => void;
  onAuthenticatedNewUser: (email: string, displayName: string, rememberMe: boolean) => void;
  onAuthenticatedExistingUser: (
    email: string,
    displayName: string,
    loadedProfile: AccessibilityProfile | null,
    rememberMe: boolean
  ) => void;
  onLoadedPairedProfile: (loadedProfile: AccessibilityProfile, pairCode: string, caregiverName: string) => void;
  onContinueOfflineGuest: (rememberMe: boolean) => void;
}

export function AuthEntryView({
  profile,
  initialTab = 'signup',
  onBackToVersionPicker,
  onAuthenticatedNewUser,
  onAuthenticatedExistingUser,
  onLoadedPairedProfile,
  onContinueOfflineGuest,
}: AuthEntryViewProps) {
  const [tab, setTab] = useState<'signin' | 'signup' | 'pair_code'>(initialTab);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState<boolean>(profile.rememberMe ?? true);
  const [pairCodeInput, setPairCodeInput] = useState('');
  const [gdprAccepted, setGdprAccepted] = useState(true);
  const [signupPrivacyConsent, setSignupPrivacyConsent] = useState(false);
  const [privacyPolicyOpen, setPrivacyPolicyOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrHint, setQrHint] = useState<string | null>(null);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await signInLocalAccount(email, password);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthenticatedExistingUser(res.email, res.displayName, res.profile, rememberMe);
    } finally {
      setBusy(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!signupPrivacyConsent) {
      setError('Χρειάζεται να δώσεις τη συγκατάθεσή σου για την αποθήκευση και επεξεργασία δεδομένων πριν δημιουργήσεις λογαριασμό.');
      return;
    }
    setBusy(true);
    try {
      const res = await signUpLocalAccount(email, username, password, profile);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthenticatedNewUser(res.email, res.displayName, rememberMe);
    } finally {
      setBusy(false);
    }
  };

  const handlePairCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await loadProfileByPairCode(pairCodeInput);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const nextProfile: AccessibilityProfile = {
        ...res.payload.profile,
        hasAuthenticated: true,
        hasCompletedSetup: true,
        role: 'self',
        account: {
          method: 'pair_code',
          identifier: `Κωδικός ${res.payload.pairCode}`,
          rememberMe: true,
          createdAt: new Date().toISOString(),
        },
        caregiver: {
          ...res.payload.profile.caregiver,
          isPaired: true,
          pairCode: res.payload.pairCode,
          pairedCaregiverName: res.payload.caregiverUsername,
          locationDisclosureAccepted: gdprAccepted,
        },
      };
      onLoadedPairedProfile(nextProfile, res.payload.pairCode, res.payload.caregiverUsername);
    } finally {
      setBusy(false);
    }
  };

  const introSpeech =
    'Καλώς ήρθες στον Μίτο. Φτιάξε το προφίλ σου με email και κωδικό για να συγχρονίζονται οι προτεραιότητες, τα φάρμακα και οι ρυθμίσεις σου, ή πάτησε Έχω κωδικό αν σου έχει φτιάξει προφίλ κάποιος φροντιστής.';

  return (
    <div className="max-w-xl mx-auto px-5 py-8 space-y-6 text-left">
      <div className="flex flex-col items-start gap-3">
        <div className="w-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {onBackToVersionPicker && (
              <button
                type="button"
                onClick={onBackToVersionPicker}
                aria-label="Επιστροφή στην επιλογή έκδοσης"
                className="min-h-[44px] px-3 rounded-full inline-flex items-center gap-1 text-xs font-extrabold cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--brand-ink)',
                }}
              >
                <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{MITOS_MODES[profile.mode]?.label || 'Έκδοση'}</span>
              </button>
            )}
            <span
              className="text-3xl font-extrabold tracking-tight font-display"
              style={{ color: 'var(--brand-ink)' }}
            >
              mitos.
            </span>
          </div>
          <ReadAloudButton compact text={introSpeech} label="Ανάγνωση οθόνης" />
        </div>

        <div className="flex items-center gap-4 pt-1">
          <CustomizableBuddyAvatar
            customization={profile.buddyCustomization}
            size={88}
            animate={!profile.reduceMotion}
          />
          <div className="space-y-1">
            <div className="text-xs font-extrabold" style={{ color: 'var(--text-muted)' }}>
              Βήμα 1 από 3 · Δημιουργία Προφίλ → Version → 7 Βήματα
            </div>
            <h1
              className="text-2xl sm:text-3xl font-extrabold font-display leading-tight"
              style={{ color: 'var(--brand-ink)' }}
            >
              Δημιουργία Προφίλ
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Φτιάξε το προφίλ σου ή συνδέσου για να αποθηκεύονται οι προτεραιότητες, το πρόγραμμα, τα φάρμακα και οι προτιμήσεις ανάγνωσης.
            </p>
          </div>
        </div>
      </div>

      {/* Mode Switcher: Create Profile / Sign In / Pair Code */}
      <div
        role="tablist"
        aria-label="Επιλογή εισόδου"
        className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl"
        style={{ backgroundColor: 'var(--bg-subtle)' }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'signup'}
          onClick={() => {
            setTab('signup');
            setError(null);
          }}
          className="min-h-[52px] px-2 py-2 rounded-xl text-xs sm:text-sm font-extrabold cursor-pointer transition-colors"
          style={{
            backgroundColor: tab === 'signup' ? 'var(--bg-surface)' : 'transparent',
            color: tab === 'signup' ? 'var(--brand-ink)' : 'var(--text-secondary)',
          }}
        >
          Δημιουργία Προφίλ
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'signin'}
          onClick={() => {
            setTab('signin');
            setError(null);
          }}
          className="min-h-[52px] px-2 py-2 rounded-xl text-xs sm:text-sm font-extrabold cursor-pointer transition-colors"
          style={{
            backgroundColor: tab === 'signin' ? 'var(--bg-surface)' : 'transparent',
            color: tab === 'signin' ? 'var(--brand-ink)' : 'var(--text-secondary)',
          }}
        >
          Σύνδεση
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'pair_code'}
          onClick={() => {
            setTab('pair_code');
            setError(null);
          }}
          className="min-h-[52px] px-2 py-2 rounded-xl text-xs sm:text-sm font-extrabold cursor-pointer transition-colors inline-flex items-center justify-center gap-1"
          style={{
            backgroundColor: tab === 'pair_code' ? 'var(--tile-guide-bg)' : 'transparent',
            color: tab === 'pair_code' ? 'var(--tile-guide-sub)' : 'var(--text-secondary)',
          }}
        >
          <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Έχω κωδικό</span>
        </button>
      </div>

      {/* Panel 1 & 2: Username & Password */}
      {(tab === 'signin' || tab === 'signup') && (
        <form
          onSubmit={tab === 'signin' ? handleSignIn : handleSignUp}
          className="p-6 rounded-[28px] border space-y-4 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              {tab === 'signin' ? 'Σύνδεση στον λογαριασμό σου' : 'Δημιουργία νέου προφίλ'}
            </h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Τα δεδομένα σου αποθηκεύονται με ασφάλεια τοπικά και συγχρονίζονται αυτόματα μόλις συνδεθεί cloud backend.
            </p>
          </div>

          <div className="space-y-3">
            {tab === 'signup' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="mitos-auth-username"
                  className="block text-sm font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Όνομα χρήστη
                </label>
                <input
                  id="mitos-auth-username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="π.χ. Μαρία Κ."
                  className="w-full min-h-[54px] px-4 rounded-2xl border text-base focus:outline-none"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="mitos-auth-email"
                className="block text-sm font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                Email
              </label>
              <input
                id="mitos-auth-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="π.χ. maria@example.com"
                className="w-full min-h-[54px] px-4 rounded-2xl border text-base focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="mitos-auth-password"
                className="block text-sm font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                Κωδικός πρόσβασης
              </label>
              <input
                id="mitos-auth-password"
                type="password"
                autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Τουλάχιστον 4 χαρακτήρες"
                className="w-full min-h-[54px] px-4 rounded-2xl border text-base focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            {/* Remember me toggle button */}
            <button
              type="button"
              role="switch"
              aria-checked={rememberMe}
              onClick={() => setRememberMe((v) => !v)}
              className="w-full min-h-[54px] px-4 py-3 rounded-2xl border-2 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
              style={{
                backgroundColor: rememberMe ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                borderColor: rememberMe ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              <div className="space-y-0.5">
                <div className="text-sm font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                  Remember me (Να με θυμάσαι)
                </div>
                <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {rememberMe
                    ? 'Θα παραμένεις συνδεδεμένος/η σε αυτή τη συσκευή'
                    : 'Θα αποσυνδέεσαι μόλις κλείσει το παράθυρο'}
                </div>
              </div>
              <span
                className="w-7 h-7 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors"
                style={{
                  backgroundColor: rememberMe ? 'var(--tile-guide-sub)' : 'var(--bg-surface)',
                  borderColor: rememberMe ? 'var(--tile-guide-sub)' : 'var(--border-strong)',
                  color: '#FFFFFF',
                }}
                aria-hidden="true"
              >
                {rememberMe && <Check className="w-4 h-4" strokeWidth={3} />}
              </span>
            </button>
            {/* Mandatory Privacy & Gemini AI Consent Checkbox on Sign Up */}
            {tab === 'signup' && (
              <div
                className="p-4 rounded-2xl border-2 space-y-2.5"
                style={{
                  backgroundColor: signupPrivacyConsent ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                  borderColor: signupPrivacyConsent ? 'var(--tile-guide-sub)' : 'var(--border-strong)',
                }}
              >
                <label className="flex items-start gap-3 cursor-pointer text-xs leading-relaxed">
                  <input
                    id="mitos-signup-privacy-consent"
                    type="checkbox"
                    checked={signupPrivacyConsent}
                    onChange={(e) => {
                      setSignupPrivacyConsent(e.target.checked);
                      if (e.target.checked) setError(null);
                    }}
                    className="w-5 h-5 mt-0.5 shrink-0 cursor-pointer"
                  />
                  <span style={{ color: 'var(--text-primary)' }}>
                    <strong>Συγκατάθεση απορρήτου (υποχρεωτικό):</strong> Καταλαβαίνω ότι το όνομα
                    χρήστη, το email, οι προτιμήσεις προσβασιμότητας/ανάγνωσης, το πρόγραμμα, τα
                    φάρμακα και οι φωτογραφίες μου αποθηκεύονται τοπικά στη συσκευή, και ότι όσα
                    κείμενα, εικόνες, PDF ή ήχους υποβάλλω στις λειτουργίες AI και φωνητικής
                    ανάγνωσης αποστέλλονται στο <strong>Gemini της Google</strong> για επεξεργασία.
                  </span>
                </label>
                <div className="pl-8">
                  <button
                    type="button"
                    onClick={() => setPrivacyPolicyOpen(true)}
                    className="text-xs font-extrabold underline cursor-pointer"
                    style={{ color: 'var(--brand-ink)' }}
                  >
                    Διάβασε την Πολιτική Απορρήτου (Προσχέδιο)
                  </button>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl text-sm font-bold"
              style={{
                backgroundColor: 'var(--status-alert-bg)',
                color: 'var(--status-alert)',
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || (tab === 'signup' && !signupPrivacyConsent)}
            className="w-full min-h-[80px] px-6 rounded-[24px] text-lg font-extrabold font-display inline-flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.99] disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-text)',
            }}
          >
            <UserCheck className="w-6 h-6 shrink-0" aria-hidden="true" />
            <span>
              {busy
                ? 'Παρακαλώ περίμενε...'
                : tab === 'signin'
                ? 'Σύνδεση & Επιλογή Version'
                : 'Δημιουργία Προφίλ & Επιλογή Version'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab('pair_code');
              setError(null);
            }}
            className="w-full min-h-[60px] px-5 rounded-[20px] border-2 text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            style={{
              backgroundColor: 'var(--tile-guide-bg)',
              borderColor: 'var(--tile-guide-sub)',
              color: 'var(--tile-guide-sub)',
            }}
          >
            <KeyRound className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Έχω κωδικό από φροντιστή / γονέα</span>
          </button>
        </form>
      )}

      {/* Panel 3: 6-digit pair_code or QR */}
      {tab === 'pair_code' && (
        <form
          onSubmit={handlePairCodeSubmit}
          className="p-6 rounded-[28px] border space-y-5 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              Σύνδεση με 6-ψήφιο κωδικό ή QR
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Δεν χρειάζεται email ή κωδικός πρόσβασης. Πληκτρολόγησε τον 6-ψήφιο κωδικό που
              δημιούργησε ο φροντιστής σου για να φορτωθεί έτοιμο το προφίλ σου.
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="mitos-pair-code-input"
              className="block text-sm font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              6-ψήφιος κωδικός σύζευξης
            </label>
            <input
              id="mitos-pair-code-input"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={pairCodeInput}
              onChange={(e) => setPairCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="w-full min-h-[64px] px-4 rounded-2xl border text-2xl font-mono-tabular tracking-[0.35em] font-extrabold focus:outline-none"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-strong)',
                color: 'var(--brand-ink)',
              }}
            />
          </div>

          <button
            type="button"
            onClick={() =>
              setQrHint(
                'Για σάρωση QR, άνοιξε την κάμερα της συσκευής σου στον κωδικό QR του φροντιστή ή πληκτρολόγησε τα 6 ψηφία που εμφανίζονται κάτω από το QR.'
              )
            }
            className="w-full min-h-[54px] px-4 rounded-2xl border text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            <QrCode className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Οδηγίες σάρωσης QR</span>
          </button>

          {qrHint && (
            <p className="text-xs leading-relaxed p-3 rounded-xl" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
              {qrHint}
            </p>
          )}

          {/* Clear GDPR Disclosure Banner during Pairing */}
          <div
            className="p-4 rounded-2xl border space-y-2"
            style={{
              backgroundColor: 'var(--tile-study-bg)',
              borderColor: 'var(--tile-study-sub)',
            }}
          >
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--tile-study-sub)' }} aria-hidden="true" />
              <div className="space-y-1 text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                <div className="font-extrabold text-sm" style={{ color: 'var(--tile-study-sub)' }}>
                  Διαφάνεια Απορρήτου & Τοποθεσίας (GDPR)
                </div>
                <p>
                  Η σύζευξη επιτρέπει στον φροντιστή να υποστηρίζει το πρόγραμμα και τις ειδοποιήσεις
                  SOS. Αν ενεργοποιηθεί κοινή χρήση τοποθεσίας, θα φαίνεται πάντα καθαρή ένδειξη
                  στην οθόνη (ποτέ κρυφά) και οι ενήλικες χρήστες μπορούν να την αλλάξουν ανά πάσα στιγμή.
                </p>
              </div>
            </div>
            <label className="flex items-center gap-2.5 pt-1 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={gdprAccepted}
                onChange={(e) => setGdprAccepted(e.target.checked)}
                className="w-5 h-5"
              />
              <span>Κατάλαβα πώς λειτουργεί η σύζευξη και η διαφάνεια τοποθεσίας</span>
            </label>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl text-sm font-bold"
              style={{
                backgroundColor: 'var(--status-alert-bg)',
                color: 'var(--status-alert)',
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || pairCodeInput.length !== 6 || !gdprAccepted}
            className="w-full min-h-[80px] px-6 rounded-[24px] text-lg font-extrabold font-display inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-text)',
            }}
          >
            <ArrowRight className="w-6 h-6 shrink-0" aria-hidden="true" />
            <span>{busy ? 'Φόρτωση προφίλ...' : 'Φόρτωση Προφίλ με Κωδικό'}</span>
          </button>
        </form>
      )}

      {/* Local-first quick start option */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-1">
        <div className="inline-flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Λειτουργεί και 100% εκτός σύνδεσης (offline)</span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setPrivacyPolicyOpen(true)}
            className="min-h-[44px] px-2 py-2 text-xs font-bold underline cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            Πολιτική Απορρήτου
          </button>
          <button
            type="button"
            onClick={() => onContinueOfflineGuest(rememberMe)}
            className="min-h-[44px] px-4 py-2 rounded-full text-sm font-bold underline cursor-pointer"
            style={{ color: 'var(--brand-ink)' }}
          >
            Συνέχεια χωρίς λογαριασμό
          </button>
        </div>
      </div>

      <PrivacyPolicyModal open={privacyPolicyOpen} onClose={() => setPrivacyPolicyOpen(false)} />
    </div>
  );
}
