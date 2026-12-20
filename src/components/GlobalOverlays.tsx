import { useEffect, useState } from 'react';
import {
  PhoneCall,
  X,
  Wind,
  Droplets,
  Star,
  Lock,
  ShieldAlert,
  CheckCircle2,
  MapPin,
  Sparkles,
} from 'lucide-react';
import type {
  AccessibilityProfile,
  CaregiverNotification,
} from '../types/accessibility';
import {
  MITOS_MODES,
  getRolling48hAchievements,
  shouldShowGlobalSos,
} from '../utils/mitosModes';
import { verifyPin } from '../utils/syncService';
import { CustomizableBuddyAvatar } from './CustomizableBuddyAvatar';
import { ReadAloudButton } from './ReadAloudButton';

/* -------------------------------------------------------------------------- */
/* 1. Sticky Red Circular Global SOS Button & Modal (Every Screen)            */
/* -------------------------------------------------------------------------- */

interface GlobalSosOverlayProps {
  profile: AccessibilityProfile;
  onTriggerSosAlert: (reason?: string) => void;
}

export function GlobalSosOverlay({ profile, onTriggerSosAlert }: GlobalSosOverlayProps) {
  const [open, setOpen] = useState(false);
  const [sentAlert, setSentAlert] = useState(false);

  const visible = shouldShowGlobalSos(
    profile.mode,
    profile.caregiver.isPaired,
    profile.caregiver.sosContacts.length > 0
  );

  if (!visible) return null;

  const handleConfirmSos = () => {
    onTriggerSosAlert('Άμεση κλήση SOS από τον χρήστη.');
    setSentAlert(true);
    if (profile.alertVibration && typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([250, 120, 250, 120, 400]);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSentAlert(false);
          setOpen(true);
        }}
        aria-label="Κουμπί έκτακτης ανάγκης SOS"
        className="fixed bottom-24 right-4 z-50 w-16 h-16 rounded-full shadow-2xl flex flex-col items-center justify-center font-extrabold text-white cursor-pointer border-4 border-white transition-transform active:scale-95 focus-visible:outline-none"
        style={{ backgroundColor: '#DC2626' }}
      >
        <PhoneCall className="w-6 h-6" aria-hidden="true" />
        <span className="text-[11px] leading-none mt-0.5 tracking-wider">SOS</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sos-dialog-title"
        >
          <div
            className="w-full max-w-md rounded-[28px] border-2 p-6 space-y-5 shadow-2xl text-left"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: '#DC2626',
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-red-600 text-white flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-6 h-6" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="sos-dialog-title" className="text-xl font-extrabold text-red-700 dark:text-red-400">
                    Έκτακτη Βοήθεια (SOS)
                  </h2>
                  <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Άμεση ειδοποίηση στους δικούς σου ανθρώπους
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Κλείσιμο SOS"
                className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {sentAlert ? (
              <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-300 space-y-2">
                <div className="flex items-center gap-2 font-extrabold text-red-700 dark:text-red-300">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>Η ειδοποίηση SOS στάλθηκε στον φροντιστή!</span>
                </div>
                {profile.caregiver.locationMode !== 'off' && (
                  <p className="text-xs font-semibold text-red-800 dark:text-red-200 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 shrink-0" />
                    <span>Συμπεριλήφθηκε η τελευταία διαθέσιμη τοποθεσία (σύμφωνα με τις ρυθμίσεις σου).</span>
                  </p>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={handleConfirmSos}
                className="w-full min-h-[80px] rounded-2xl text-lg font-extrabold text-white flex items-center justify-center gap-3 cursor-pointer shadow-lg transition-transform active:scale-[0.98]"
                style={{ backgroundColor: '#DC2626' }}
              >
                <ShieldAlert className="w-7 h-7" aria-hidden="true" />
                <span>Στείλε Άμεση Ειδοποίηση SOS Τώρα</span>
              </button>
            )}

            <div className="space-y-2.5">
              <p className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Επαφές Έκτακτης Ανάγκης
              </p>
              {profile.caregiver.sosContacts.length === 0 ? (
                <div
                  className="p-3.5 rounded-2xl text-sm"
                  style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                >
                  Δεν έχουν προστεθεί ακόμη προσωπικές επαφές SOS. Μπορείς να καλέσεις άμεσα τον ευρωπαϊκό αριθμό έκτακτης ανάγκης:
                </div>
              ) : (
                profile.caregiver.sosContacts.map((c) => (
                  <a
                    key={c.id}
                    href={`tel:${c.phone.replace(/\s+/g, '')}`}
                    className="flex items-center justify-between gap-3 p-4 rounded-2xl border min-h-[64px]"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <div>
                      <div className="font-extrabold text-base">{c.name}</div>
                      <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {c.relation} · {c.phone}
                      </div>
                    </div>
                    <span className="px-4 py-2 rounded-full bg-red-600 text-white text-sm font-extrabold inline-flex items-center gap-1.5">
                      <PhoneCall className="w-4 h-4" />
                      <span>Κλήση</span>
                    </span>
                  </a>
                ))
              )}

              <a
                href="tel:112"
                className="flex items-center justify-between gap-3 p-4 rounded-2xl border-2 border-red-300 min-h-[60px]"
                style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
              >
                <div>
                  <div className="font-extrabold">Ευρωπαϊκός Αριθμός Έκτακτης Ανάγκης</div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    24/7 Δωρεάν κλήση — 112
                  </div>
                </div>
                <span className="px-4 py-2 rounded-full bg-red-600 text-white font-extrabold text-sm">
                  112
                </span>
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Panic Mode / Reset Modal (Calm Light-Blue / Mint — NEVER red)           */
/* -------------------------------------------------------------------------- */

interface PanicResetModalProps {
  open: boolean;
  profile: AccessibilityProfile;
  onClose: () => void;
  onCompleteCalmBreak: () => void;
}

export function PanicResetModal({
  open,
  profile,
  onClose,
  onCompleteCalmBreak,
}: PanicResetModalProps) {
  const [mode, setMode] = useState<'choice' | 'breathing' | 'water'>('choice');
  const [secondsLeft, setSecondsLeft] = useState(90);
  const [running, setRunning] = useState(false);
  const [waterReminderDone, setWaterReminderDone] = useState(false);

  useEffect(() => {
    if (!open) {
      setMode('choice');
      setRunning(false);
      setWaterReminderDone(false);
      return;
    }
  }, [open]);

  useEffect(() => {
    if (!running || secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (mode === 'water') {
            setWaterReminderDone(true);
            if (profile.alertVibration && typeof navigator !== 'undefined' && navigator.vibrate) {
              navigator.vibrate([150, 100, 150]);
            }
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, secondsLeft, mode, profile.alertVibration]);

  if (!open) return null;

  const startBreathing = (durationSec: number) => {
    setMode('breathing');
    setSecondsLeft(durationSec);
    setRunning(true);
  };

  const startWaterBreak = () => {
    setMode('water');
    setSecondsLeft(5 * 60);
    setWaterReminderDone(false);
    setRunning(true);
  };

  const breathPhase =
    secondsLeft % 12 >= 8
      ? 'Εισπνοή αργά από τη μύτη (4 δευτερόλεπτα)...'
      : secondsLeft % 12 >= 4
      ? 'Κράτησε απαλά την ανάσα (4 δευτερόλεπτα)...'
      : 'Εκπνοή ήρεμα από το στόμα (4 δευτερόλεπτα)...';

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: '#E6F4F1' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="panic-reset-title"
    >
      <div
        className="w-full max-w-lg rounded-[32px] p-6 sm:p-8 space-y-6 shadow-xl border text-left"
        style={{
          backgroundColor: '#F7FCFB',
          borderColor: '#A7DFD4',
          color: '#134E4A',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="mitos-breathe rounded-3xl p-2 bg-[#D6F1EC]">
              <CustomizableBuddyAvatar
                customization={profile.buddyCustomization}
                size={76}
                animate={false}
              />
            </div>
            <div>
              <span className="inline-block px-3 py-1 rounded-full text-xs font-extrabold bg-[#CCEBE5] text-[#0F766E]">
                Ήρεμη Παύση / Επαναφορά
              </span>
              <h2 id="panic-reset-title" className="text-2xl font-extrabold mt-1 text-[#134E4A]">
                Όλα τα υπόλοιπα περιμένουν.
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onCompleteCalmBreak();
              onClose();
            }}
            aria-label="Επιστροφή στην εφαρμογή"
            className="w-11 h-11 rounded-full flex items-center justify-center bg-[#D6F1EC] text-[#134E4A] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-base font-semibold text-[#115E59]">
          Κρύψαμε όλες τις λίστες και τα χρονόμετρα. Πάρε όση ησυχία χρειάζεσαι τώρα.
        </p>

        {mode === 'choice' && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => startBreathing(90)}
              className="w-full min-h-[84px] p-5 rounded-3xl bg-[#D1F0EA] hover:bg-[#BCE7DF] text-[#0F524C] border-2 border-[#7ED0C1] flex items-center gap-4 text-left cursor-pointer transition-colors"
            >
              <Wind className="w-8 h-8 shrink-0 text-[#0D9488]" aria-hidden="true" />
              <div>
                <div className="text-lg font-extrabold">1. Καθοδηγούμενη Αναπνοή (1–2 λεπτά)</div>
                <div className="text-sm font-semibold opacity-85">
                  Αργός ρυθμός με τον Buddy για να ηρεμήσει το σώμα.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={startWaterBreak}
              className="w-full min-h-[84px] p-5 rounded-3xl bg-[#DCF1FA] hover:bg-[#C6E8F7] text-[#0C4A6E] border-2 border-[#7DD3FC] flex items-center gap-4 text-left cursor-pointer transition-colors"
            >
              <Droplets className="w-8 h-8 shrink-0 text-[#0284C7]" aria-hidden="true" />
              <div>
                <div className="text-lg font-extrabold">2. Διάλειμμα 5 λεπτών για νερό</div>
                <div className="text-sm font-semibold opacity-85">
                  Άσε το κινητό στην άκρη — θα σε ειδοποιήσουμε απαλά σε 5 λεπτά.
                </div>
              </div>
            </button>
          </div>
        )}

        {mode === 'breathing' && (
          <div className="p-6 rounded-3xl bg-[#DDF5F0] border border-[#99E2D5] space-y-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-[#0F766E]">Καθοδηγούμενη Αναπνοή</span>
              <span className="text-2xl font-extrabold font-mono-tabular text-[#134E4A]">
                {mins}:{secs}
              </span>
            </div>

            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-full bg-[#5EEAD4]/60 border-4 border-[#0D9488] flex items-center justify-center mitos-breathe shrink-0">
                <Wind className="w-8 h-8 text-[#0F766E]" />
              </div>
              <div className="space-y-2">
                <p className="text-lg font-extrabold text-[#134E4A]">
                  {secondsLeft === 0 ? 'Υπέροχα. Νιώθεις λίγο πιο ήρεμα τώρα;' : breathPhase}
                </p>
                <ReadAloudButton
                  compact
                  text="Εισπνοή αργά από τη μύτη. Κράτησε απαλά. Εκπνοή ήρεμα από το στόμα."
                  label="Άκουσε την καθοδήγηση"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => startBreathing(60)}
                className="px-4 py-2.5 rounded-2xl bg-white text-[#0F766E] font-bold text-sm border border-[#99E2D5] cursor-pointer"
              >
                1 λεπτό
              </button>
              <button
                type="button"
                onClick={() => startBreathing(120)}
                className="px-4 py-2.5 rounded-2xl bg-white text-[#0F766E] font-bold text-sm border border-[#99E2D5] cursor-pointer"
              >
                2 λεπτά
              </button>
              <button
                type="button"
                onClick={() => setMode('choice')}
                className="px-4 py-2.5 rounded-2xl bg-[#CCEBE5] text-[#134E4A] font-bold text-sm cursor-pointer"
              >
                Αλλαγή επιλογής
              </button>
            </div>
          </div>
        )}

        {mode === 'water' && (
          <div className="p-6 rounded-3xl bg-[#E0F2FE] border border-[#7DD3FC] space-y-4 text-[#0C4A6E]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold">Διάλειμμα για Νερό</span>
              <span className="text-2xl font-extrabold font-mono-tabular">
                {mins}:{secs}
              </span>
            </div>
            {waterReminderDone ? (
              <div className="p-4 rounded-2xl bg-white border-2 border-[#0284C7] space-y-1">
                <div className="font-extrabold text-base text-[#0369A1]">
                  Ήπια υπενθύμιση επιστροφής!
                </div>
                <p className="text-sm font-semibold">
                  Πέρασαν τα 5 λεπτά. Όποτε είσαι έτοιμος/η, μπορούμε να επιστρέψουμε με ηρεμία.
                </p>
              </div>
            ) : (
              <p className="text-base font-semibold">
                Πιες ένα ποτήρι δροσερό νερό, τέντωσε τους ώμους σου και κοίταξε μακριά από την οθόνη. Θα σε ειδοποιήσουμε όταν τελειώσουν τα 5 λεπτά.
              </p>
            )}
            <button
              type="button"
              onClick={() => setMode('choice')}
              className="px-4 py-2.5 rounded-2xl bg-white text-[#0369A1] font-bold text-sm border border-[#7DD3FC] cursor-pointer"
            >
              Πίσω στις επιλογές ηρεμίας
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            onCompleteCalmBreak();
            onClose();
          }}
          className="w-full min-h-[64px] rounded-2xl bg-[#0F766E] text-white text-base font-extrabold cursor-pointer"
        >
          Νιώθω καλύτερα — Επιστροφή
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. «Θέλω ενθάρρυνση» Warm Golden-Yellow / Peach 48h Achievement Modal      */
/* -------------------------------------------------------------------------- */

interface EncouragementModalProps {
  open: boolean;
  profile: AccessibilityProfile;
  onClose: () => void;
  onOpenLiftMeUp: () => void;
}

export function EncouragementModal({
  open,
  profile,
  onClose,
  onOpenLiftMeUp,
}: EncouragementModalProps) {
  const [phraseIndex, setPhraseIndex] = useState(0);

  if (!open) return null;

  const recent48h = getRolling48hAchievements(profile.achievements48h);
  const modeMeta = MITOS_MODES[profile.mode] || MITOS_MODES.general;
  const phrases = modeMeta.encouragementPhrases;
  const currentPhrase = phrases[phraseIndex % phrases.length];

  const count = recent48h.length;
  const headline =
    count > 0
      ? `Έχεις ήδη ολοκληρώσει ${count} ${count === 1 ? 'βήμα' : 'βήματα'} τις τελευταίες 48 ώρες!`
      : 'Κάθε μικρή προσπάθεια μετράει — ακόμα και το ότι άνοιξες τον Μίτο σήμερα!';

  const ttsMessage = `${headline} ${currentPhrase}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="encouragement-modal-title"
    >
      <div
        className="w-full max-w-lg rounded-[30px] border-2 p-6 space-y-5 shadow-2xl text-left"
        style={{
          backgroundColor: '#FFFBEB',
          borderColor: '#F59E0B',
          color: '#78350F',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-1.5 rounded-3xl bg-[#FEF3C7]">
              <CustomizableBuddyAvatar
                customization={profile.buddyCustomization}
                size={76}
                animate={!profile.reduceMotion}
              />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-[#FDE68A] text-[#92400E]">
                <Star className="w-3.5 h-3.5 fill-current" />
                <span>Θέλω Ενθάρρυνση · Τελευταίες 48 ώρες</span>
              </span>
              <h2 id="encouragement-modal-title" className="text-xl font-extrabold mt-1 text-[#78350F]">
                {headline}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Κλείσιμο ενθάρρυνσης"
            className="w-10 h-10 rounded-full bg-[#FEF3C7] text-[#92400E] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 48-hour rolling positive counter — NEVER resets at midnight, NEVER mentions unfinished tasks */}
        <div className="p-4 rounded-2xl bg-white border border-[#FCD34D] space-y-2.5">
          <p className="text-base font-extrabold leading-relaxed text-[#78350F]">
            {currentPhrase}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <ReadAloudButton
              compact
              text={ttsMessage}
              autoPlay={profile.autoReadAloud}
              label="Άκουσε την ενθάρρυνση"
            />
            <button
              type="button"
              onClick={() => setPhraseIndex((i) => i + 1)}
              className="px-3.5 py-2 rounded-full text-xs font-extrabold bg-[#FEF3C7] text-[#92400E] cursor-pointer"
            >
              Άλλη φράση
            </button>
          </div>
        </div>

        {recent48h.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#B45309]">
              Μικρές νίκες των τελευταίων 48 ωρών (σήμερα & χθες)
            </div>
            <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {recent48h
                .slice(-6)
                .reverse()
                .map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FEF3C7]/70 text-sm font-bold text-[#78350F]"
                  >
                    <Sparkles className="w-4 h-4 text-[#D97706] shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </li>
                ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenLiftMeUp();
            }}
            className="flex-1 min-h-[56px] px-4 rounded-2xl bg-[#F59E0B] text-white font-extrabold text-sm cursor-pointer"
          >
            Περισσότερη υποστήριξη
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[56px] px-4 rounded-2xl bg-white border-2 border-[#F59E0B] text-[#92400E] font-extrabold text-sm cursor-pointer"
          >
            Ευχαριστώ, συνεχίζω!
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. 4-Digit Caregiver PIN Unlock Modal                                      */
/* -------------------------------------------------------------------------- */

interface PinUnlockModalProps {
  open: boolean;
  expectedPinHash: string | null;
  reasonLabel: string;
  onSuccess: () => void;
  onCancel: () => void;
}

export function PinUnlockModal({
  open,
  expectedPinHash,
  reasonLabel,
  onSuccess,
  onCancel,
}: PinUnlockModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const ok = await verifyPin(pin, expectedPinHash);
    if (!ok) {
      setError('Λάθος 4-ψήφιο PIN. Δοκίμασε ξανά.');
      return;
    }
    setPin('');
    onSuccess();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-unlock-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-[28px] border p-6 space-y-4 shadow-2xl text-left"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Lock className="w-5 h-5" style={{ color: 'var(--brand-ink)' }} />
            <h2 id="pin-unlock-title" className="text-lg font-extrabold" style={{ color: 'var(--brand-ink)' }}>
              Κλείδωμα Φροντιστή (PIN)
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setPin('');
              setError(null);
              onCancel();
            }}
            aria-label="Ακύρωση"
            className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Εισήγαγε το 4-ψήφιο PIN για πρόσβαση σε: <strong>{reasonLabel}</strong>.
        </p>

        <input
          type="password"
          inputMode="numeric"
          maxLength={4}
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
          placeholder="••••"
          className="w-full px-4 py-3.5 rounded-2xl border text-center text-2xl tracking-[0.5em] font-mono-tabular font-extrabold"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        />

        {error && (
          <p role="alert" className="text-xs font-bold text-red-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pin.length !== 4}
          className="w-full min-h-[56px] rounded-2xl font-extrabold text-base cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor: 'var(--accent-primary)',
            color: 'var(--accent-text)',
          }}
        >
          Ξεκλείδωμα
        </button>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Auto-SOS Inactivity Alert Pop-up Modal                                  */
/* -------------------------------------------------------------------------- */

interface InactivitySosModalProps {
  notification: CaregiverNotification | null;
  onAcknowledge: (id: string) => void;
}

export function InactivitySosModal({ notification, onAcknowledge }: InactivitySosModalProps) {
  if (!notification) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="inactivity-sos-title"
    >
      <div
        className="w-full max-w-md rounded-[28px] border-2 border-red-600 p-6 space-y-4 shadow-2xl text-left"
        style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
      >
        <div className="flex items-center gap-3 text-red-600">
          <ShieldAlert className="w-8 h-8 shrink-0" />
          <h2 id="inactivity-sos-title" className="text-xl font-extrabold">
            Αυτόματη Ειδοποίηση Αδράνειας (Auto-SOS)
          </h2>
        </div>

        <p className="text-base font-semibold">{notification.message}</p>

        {notification.location && (
          <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 text-sm space-y-1">
            <div className="font-extrabold flex items-center gap-1.5 text-red-700 dark:text-red-300">
              <MapPin className="w-4 h-4" />
              <span>Συντεταγμένες τελευταίας ενημέρωσης</span>
            </div>
            <div className="font-mono-tabular text-xs">
              {notification.location.lat.toFixed(5)}, {notification.location.lng.toFixed(5)} ·{' '}
              {new Date(notification.location.updatedAt).toLocaleTimeString('el-GR')}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => onAcknowledge(notification.id)}
          className="w-full min-h-[60px] rounded-2xl bg-red-600 text-white font-extrabold text-base cursor-pointer"
        >
          Επιβεβαίωση — Είμαι καλά / Είδα την ειδοποίηση
        </button>
      </div>
    </div>
  );
}
