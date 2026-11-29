import { useState } from 'react';
import {
  Check,
  ShieldCheck,
  Trash2,
  Info,
  RotateCcw,
  Lock,
} from 'lucide-react';
import type { AccessibilityProfile } from '../types/accessibility';

interface PrivacyDataViewProps {
  profile: AccessibilityProfile;
  onUpdate: (patch: Partial<AccessibilityProfile>) => void;
  onClearSessionData: () => void;
  onResetAll: () => void;
  onDone: () => void;
}

const SENSOR_PERMISSIONS: Array<{
  key:
    | 'privacyCameraTapOnly'
    | 'privacyMicRecordingOnly'
    | 'privacyMediaSharedOnly'
    | 'privacyAutoDeleteMedia';
  label: string;
}> = [
  {
    key: 'privacyCameraTapOnly',
    label: 'Κάμερα & Έλεγχος Χρώματος μόνο με πάτημα',
  },
  {
    key: 'privacyMicRecordingOnly',
    label: 'Μικρόφωνο ενεργό μόνο κατά την ηχογράφηση',
  },
  {
    key: 'privacyMediaSharedOnly',
    label: 'Στιγμιότυπα & αρχεία αναλύονται μόνο όταν τα μοιράζεσαι',
  },
  {
    key: 'privacyAutoDeleteMedia',
    label: 'Αυτόματη διαγραφή προσωρινών πολυμέσων μετά τη συνεδρία',
  },
];

export function PrivacyDataView({
  profile,
  onUpdate,
  onClearSessionData,
  onResetAll,
  onDone,
}: PrivacyDataViewProps) {
  const [showDataDetails, setShowDataDetails] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleClearSession = () => {
    onClearSessionData();
    setStatusMessage('Τα προσωρινά δεδομένα συνεδρίας καθαρίστηκαν.');
    window.setTimeout(() => setStatusMessage(null), 3200);
  };

  const handleSave = () => {
    setStatusMessage('Οι προτιμήσεις απορρήτου αποθηκεύτηκαν.');
    window.setTimeout(() => {
      onDone();
    }, 650);
  };

  return (
    <div className="max-w-xl mx-auto px-5 pt-2 pb-10 space-y-5">
      <h1
        className="text-3xl font-extrabold tracking-tight font-display"
        style={{ color: 'var(--brand-ink)' }}
      >
        Απόρρητο & Δεδομένα
      </h1>

      {/* Card 1: Sensor & Screen Permissions */}
      <section
        className="p-5 rounded-[28px] border space-y-3.5 shadow-sm"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5" style={{ color: 'var(--tile-guide-sub)' }} aria-hidden="true" />
          <h2 className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
            Άδειες Αισθητήρων & Οθόνης
          </h2>
        </div>

        <div className="space-y-2.5">
          {SENSOR_PERMISSIONS.map((perm) => {
            const active = profile[perm.key];
            return (
              <button
                key={perm.key}
                type="button"
                onClick={() => onUpdate({ [perm.key]: !active })}
                aria-pressed={active}
                className="w-full p-3.5 rounded-[18px] border flex items-center gap-3 text-left cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                  borderColor: active ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                }}
              >
                <span
                  aria-hidden="true"
                  className="w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: active ? 'var(--tile-guide-sub)' : 'var(--bg-surface)',
                    borderColor: active ? 'var(--tile-guide-sub)' : 'var(--border-strong)',
                    color: '#ffffff',
                  }}
                >
                  {active && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                </span>
                <span className="text-sm font-semibold leading-snug">{perm.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Card 2: Data Minimization & GDPR Art. 9 */}
      <section
        className="p-5 rounded-[28px] border space-y-4 shadow-sm"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center gap-2">
          <Lock className="w-5 h-5" style={{ color: 'var(--brand-ink)' }} aria-hidden="true" />
          <h2 className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
            Ελαχιστοποίηση Δεδομένων & GDPR Άρθρο 9
          </h2>
        </div>

        {/* Soft-lavender Local Storage Box */}
        <div
          className="p-4 rounded-[20px] space-y-1"
          style={{ backgroundColor: 'var(--tile-lost-bg)' }}
        >
          <div className="text-sm font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
            Τοπική Αποθήκευση: Προτιμήσεις & Προφίλ
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Οι ρυθμίσεις προσβασιμότητας, η λίστα εργασιών και οι απαντήσεις εξατομίκευσης μένουν
            αποκλειστικά στον browser της συσκευής σου. Δεν απαιτείται λογαριασμός.
          </p>
        </div>

        {/* Working Local-Only Mode Checkbox */}
        <button
          type="button"
          onClick={() => onUpdate({ localOnlyMode: !profile.localOnlyMode })}
          aria-pressed={profile.localOnlyMode}
          className="w-full p-4 rounded-[20px] border-2 flex items-start gap-3 text-left cursor-pointer transition-colors"
          style={{
            backgroundColor: profile.localOnlyMode ? 'var(--tile-study-bg)' : 'var(--bg-subtle)',
            borderColor: profile.localOnlyMode ? 'var(--tile-study-sub)' : 'var(--border-hairline)',
          }}
        >
          <span
            aria-hidden="true"
            className="mt-0.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0"
            style={{
              backgroundColor: profile.localOnlyMode ? 'var(--tile-study-sub)' : 'var(--bg-surface)',
              borderColor: profile.localOnlyMode ? 'var(--tile-study-sub)' : 'var(--border-strong)',
              color: '#ffffff',
            }}
          >
            {profile.localOnlyMode && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
          </span>
          <div className="space-y-0.5">
            <div className="text-sm font-extrabold font-display">
              Λειτουργία μόνο τοπικά (χωρίς αιτήματα AI στο cloud)
            </div>
            <p className="text-xs leading-snug" style={{ color: 'var(--text-secondary)' }}>
              {profile.localOnlyMode
                ? 'Ενεργή: Δεν στέλνεται κανένα δεδομένο σε υπηρεσίες cloud AI. Λειτουργούν μόνο τα τοπικά εργαλεία (Λίστα, Χρονόμετρο, Ρυθμίσεις, Έλεγχος Χρώματος).'
                : 'Όταν είναι ενεργή, απενεργοποιεί πλήρως κάθε κλήση προς cloud AI.'}
            </p>
          </div>
        </button>

        {/* Two Side-by-Side Action Pills */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleClearSession}
            className="py-3 px-4 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[46px]"
            style={{
              backgroundColor: 'var(--tile-todo-bg)',
              color: 'var(--tile-todo-sub)',
            }}
          >
            <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Καθαρισμός Δεδομένων Συνεδρίας</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDataDetails((v) => !v)}
            aria-expanded={showDataDetails}
            className="py-3 px-4 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[46px]"
            style={{
              backgroundColor: 'var(--tile-study-bg)',
              color: 'var(--tile-study-sub)',
            }}
          >
            <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Τι Δεδομένα Στέλνονται;</span>
          </button>
        </div>

        {/* Expandable Transparency Breakdown */}
        {showDataDetails && (
          <div
            className="p-4 rounded-[20px] text-xs leading-relaxed space-y-2 border"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
          >
            <div className="font-extrabold text-sm" style={{ color: 'var(--brand-ink)' }}>
              Διαφάνεια επεξεργασίας AI
            </div>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                Στέλνεται μόνο το κείμενο, το PDF ή η εικόνα που επιλέγεις ρητά όταν πατάς ένα
                κουμπί ανάλυσης.
              </li>
              <li>
                Μαζί στέλνονται μόνο οι λειτουργικές προτιμήσεις (π.χ. απλή γλώσσα, μικρά βήματα)
                — ποτέ ιατρικές ετικέτες ή προσωπικά στοιχεία ταυτότητας.
              </li>
              <li>
                Οι απαντήσεις του ερωτηματολογίου συμπεριλαμβάνονται μόνο αν έχεις δώσει ρητή
                συγκατάθεση.
              </li>
              <li>
                Δεν γίνεται αποθήκευση αρχείων ή ηχογραφήσεων στον διακομιστή μετά την απάντηση.
              </li>
            </ul>
          </div>
        )}

        {/* Non-diagnostic disclaimer */}
        <div
          className="p-3.5 rounded-[18px] text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          Σημείωση: Το mitos. είναι εργαλείο καθημερινής προσβασιμότητας και οργάνωσης. Δεν
          αποτελεί ιατρική συσκευή και δεν παρέχει ιατρική διάγνωση ή θεραπεία.
        </div>

        {/* Optional full reset */}
        <div className="pt-1 flex justify-center">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 text-xs font-bold py-1.5 px-3 rounded-full cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Επαναφορά αρχικής ρύθμισης (Onboarding)</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  onResetAll();
                }}
                className="px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer"
                style={{
                  backgroundColor: 'var(--status-alert-bg)',
                  color: 'var(--status-alert)',
                }}
              >
                Ναι, επαναφορά όλων
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                Ακύρωση
              </button>
            </div>
          )}
        </div>
      </section>

      {statusMessage && (
        <div
          role="status"
          className="p-3.5 rounded-2xl text-xs sm:text-sm font-bold text-center"
          style={{
            backgroundColor: 'var(--tile-guide-bg)',
            color: 'var(--tile-guide-sub)',
          }}
        >
          {statusMessage}
        </div>
      )}

      {/* Deep Plum Save Privacy Preferences CTA */}
      <button
        type="button"
        onClick={handleSave}
        className="w-full py-4 px-6 rounded-full text-base font-extrabold font-display cursor-pointer min-h-[54px] shadow-sm transition-transform active:scale-[0.99]"
        style={{
          backgroundColor: 'var(--accent-primary)',
          color: 'var(--accent-text)',
        }}
      >
        Αποθήκευση Προτιμήσεων Απορρήτου
      </button>
    </div>
  );
}
