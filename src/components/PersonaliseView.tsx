import { useState } from 'react';
import {
  Volume2,
  Sun,
  Smartphone,
  Shield,
  LogOut,
  Play,
  MessageSquareHeart,
  Check,
  UserRound,
  FileText,
} from 'lucide-react';
import type { AccessibilityProfile } from '../types/accessibility';
import { MITOS_MODES } from '../utils/mitosModes';
import { playGentleChime, triggerVibration } from '../utils/sensoryAlerts';
import { notifyGeneralFeedback } from '../utils/hfaClient';
import { DisplayPrefsEditor } from './DisplayPrefsEditor';
import { CustomSvgPackPanel } from './CustomSvgPackPanel';
import { PrivacyPolicyModal } from './PrivacyPolicyModal';

const FEEDBACK_STORAGE_KEY = 'mitos_user_feedback_v1';

interface SavedFeedback {
  id: string;
  sentiment: 'good' | 'improve';
  note: string;
  createdAt: string;
}

interface PersonaliseViewProps {
  profile: AccessibilityProfile;
  page: 1 | 2;
  onPageChange: (page: 1 | 2) => void;
  onUpdate: (patch: Partial<AccessibilityProfile>) => void;
  onOpenCaregiver: () => void;
  onSignOut: () => void;
  onTriggerScreenFlash: () => void;
  onFinish: () => void;
}

function MitosSwitch({
  checked,
  onChange,
  ariaLabel,
}: {
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onChange}
      className="min-w-[48px] min-h-[44px] inline-flex items-center justify-center cursor-pointer shrink-0 rounded-full"
    >
      <span
        aria-hidden="true"
        className="relative w-12 h-7 rounded-full transition-colors flex items-center"
        style={{
          backgroundColor: checked ? 'var(--accent-primary)' : 'var(--border-strong)',
        }}
      >
        <span
          className="block w-5 h-5 rounded-full bg-white shadow-sm transition-transform"
          style={{
            transform: checked ? 'translateX(24px)' : 'translateX(4px)',
          }}
        />
      </span>
    </button>
  );
}

export function PersonaliseView({
  profile,
  page,
  onPageChange,
  onUpdate,
  onOpenCaregiver,
  onSignOut,
  onTriggerScreenFlash,
  onFinish,
}: PersonaliseViewProps) {
  const [feedbackSentiment, setFeedbackSentiment] = useState<'good' | 'improve'>('good');
  const [feedbackNote, setFeedbackNote] = useState('');
  const [feedbackSavedToast, setFeedbackSavedToast] = useState<string | null>(null);
  const [alertTestToast, setAlertTestToast] = useState<string | null>(null);
  const [privacyPolicyOpen, setPrivacyPolicyOpen] = useState(false);

  const modeMeta = MITOS_MODES[profile.mode] || MITOS_MODES.general;

  const showToast = (msg: string) => {
    setAlertTestToast(msg);
    window.setTimeout(() => setAlertTestToast(null), 2600);
  };

  const handleSaveFeedback = () => {
    const entry: SavedFeedback = {
      id: `fb-${Date.now()}`,
      sentiment: feedbackSentiment,
      note: feedbackNote.trim(),
      createdAt: new Date().toISOString(),
    };
    try {
      const raw = window.localStorage.getItem(FEEDBACK_STORAGE_KEY);
      const list: SavedFeedback[] = raw ? JSON.parse(raw) : [];
      window.localStorage.setItem(
        FEEDBACK_STORAGE_KEY,
        JSON.stringify([entry, ...list.slice(0, 19)])
      );
    } catch {
      // ignore storage errors
    }
    notifyGeneralFeedback(entry);
    setFeedbackNote('');
    setFeedbackSavedToast('Ευχαριστούμε! Η γνώμη σου αποθηκεύτηκε.');
    window.setTimeout(() => setFeedbackSavedToast(null), 3000);
  };

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-5 pt-2 pb-12 space-y-5 text-left">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
            Εμφάνιση & Ρυθμίσεις
          </h1>
          <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Ενεργή λειτουργία: <strong>{modeMeta.label}</strong> (οι ρυθμίσεις ανάγνωσης είναι πάντα ελεύθερες χωρίς PIN).
          </p>
        </div>
      </div>

      {/* 2 Clean Sub-tabs */}
      <div
        role="tablist"
        aria-label="Ενότητες ρυθμίσεων"
        className="grid grid-cols-2 gap-2 p-1.5 rounded-full"
        style={{ backgroundColor: 'var(--bg-subtle)' }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={page === 1}
          onClick={() => onPageChange(1)}
          className="min-h-[46px] py-2.5 px-3 rounded-full text-xs sm:text-sm font-extrabold font-display cursor-pointer transition-colors"
          style={{
            backgroundColor: page === 1 ? 'var(--bg-surface)' : 'transparent',
            color: page === 1 ? 'var(--brand-ink)' : 'var(--text-secondary)',
          }}
        >
          1. Ανάγνωση & Εμφάνιση
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={page === 2}
          onClick={() => onPageChange(2)}
          className="min-h-[46px] py-2.5 px-3 rounded-full text-xs sm:text-sm font-extrabold font-display cursor-pointer transition-colors"
          style={{
            backgroundColor: page === 2 ? 'var(--bg-surface)' : 'transparent',
            color: page === 2 ? 'var(--brand-ink)' : 'var(--text-secondary)',
          }}
        >
          2. Ειδοποιήσεις & Feedback
        </button>
      </div>

      {/* PAGE 1: Unlocked Reading & Display Preferences + Account + Caregiver Link */}
      {page === 1 && (
        <div className="space-y-5">
          {/* Account Summary & Caregiver Control Shortcut */}
          <section
            className="p-4 sm:p-5 rounded-[24px] border space-y-3"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center"
                  style={{ backgroundColor: 'var(--tile-guide-bg)', color: 'var(--tile-guide-sub)' }}
                >
                  <UserRound className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-extrabold text-sm" style={{ color: 'var(--brand-ink)' }}>
                    {profile.account?.displayName || profile.account?.identifier || 'Τοπικό Προφίλ'}
                  </div>
                  <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    {profile.account?.method === 'pair_code'
                      ? 'Συνδεδεμένο με 6-ψήφιο κωδικό φροντιστή'
                      : 'Συγχρονισμός προφίλ ενεργός (τοπικά)'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold cursor-pointer min-h-[42px]"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--brand-ink)' }}
              >
                <LogOut className="w-4 h-4" />
                <span>Αλλαγή λογαριασμού</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenCaregiver}
              className="w-full min-h-[56px] px-4 py-3 rounded-2xl border-2 flex items-center justify-between gap-2 text-left cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--accent-primary)',
                color: 'var(--brand-ink)',
              }}
            >
              <span className="inline-flex items-center gap-2 text-sm font-extrabold">
                <Shield className="w-5 h-5 shrink-0" />
                <span>Φροντιστής, Αλλαγή Λειτουργίας, Φάρμακα, SOS & Τοποθεσία</span>
              </span>
              <span className="text-xs font-extrabold shrink-0">
                {profile.caregiver.pinHash ? 'PIN' : 'Άνοιγμα →'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPrivacyPolicyOpen(true)}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl border flex items-center justify-between gap-2 text-left cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold">
                <FileText className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-ink)' }} aria-hidden="true" />
                <span>Πολιτική Απορρήτου (Προσχέδιο)</span>
              </span>
              <span className="text-xs font-bold shrink-0" style={{ color: 'var(--text-secondary)' }}>
                Ανάγνωση →
              </span>
            </button>
          </section>

          {/* Always-Unlocked Reading & Display Preferences */}
          <DisplayPrefsEditor
            prefs={profile.display_prefs}
            onChange={(patch) =>
              onUpdate({ display_prefs: { ...profile.display_prefs, ...patch } })
            }
          />

          {/* Audio & Motion comfort toggles */}
          <section
            className="p-5 rounded-[24px] border divide-y"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="pb-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-extrabold">Αυτόματη φωνητική ανάγνωση (TTS)</div>
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Διαβάζει δυνατά κάθε νέο βήμα και ενθάρρυνση.
                </div>
              </div>
              <MitosSwitch
                checked={profile.autoReadAloud}
                ariaLabel="Αυτόματη φωνητική ανάγνωση"
                onChange={() => onUpdate({ autoReadAloud: !profile.autoReadAloud })}
              />
            </div>

            <div className="pt-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-extrabold">Μείωση κίνησης / εφέ</div>
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Σταθερή οθόνη χωρίς κινούμενα στοιχεία.
                </div>
              </div>
              <MitosSwitch
                checked={profile.reduceMotion}
                ariaLabel="Μείωση κίνησης"
                onChange={() => onUpdate({ reduceMotion: !profile.reduceMotion })}
              />
            </div>
          </section>

          {/* Local Custom SVG Symbol Pack (if selected) */}
          {profile.symbolPackChoice === 'custom_symbols' && (
            <CustomSvgPackPanel theme={profile.visualTheme} />
          )}

          <button
            type="button"
            onClick={onFinish}
            className="w-full min-h-[64px] rounded-2xl text-base font-extrabold cursor-pointer"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
          >
            Αποθήκευση & Επιστροφή στην Αρχική
          </button>
        </div>
      )}

      {/* PAGE 2: Sensory Alerts (Visual + Vibration + Gentle Sound) & Feedback */}
      {page === 2 && (
        <div className="space-y-4">
          <section
            className="p-5 rounded-[24px] border space-y-3"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <h2 className="text-base font-extrabold" style={{ color: 'var(--brand-ink)' }}>
              Οπτικές & Απτικές Ειδοποιήσεις
            </h2>

            {/* Visual Alert */}
            <div
              className="p-4 rounded-2xl border flex items-center justify-between gap-3"
              style={{
                backgroundColor: profile.alertScreenFlash ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="flex items-center gap-3">
                <Sun className="w-5 h-5 shrink-0" />
                <div>
                  <div className="text-sm font-extrabold">Οπτική ειδοποίηση (χωρίς αναβοσβήσιμο)</div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Ξεκάθαρη ειδοποίηση στην οθόνη όταν ολοκληρώνεται χρόνος.
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onTriggerScreenFlash();
                    showToast('Εμφανίστηκε η οπτική ειδοποίηση.');
                  }}
                  className="px-3 py-2 rounded-full text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Δοκιμή</span>
                </button>
                <MitosSwitch
                  checked={profile.alertScreenFlash}
                  ariaLabel="Οπτική ειδοποίηση"
                  onChange={() => onUpdate({ alertScreenFlash: !profile.alertScreenFlash })}
                />
              </div>
            </div>

            {/* Vibration */}
            <div
              className="p-4 rounded-2xl border flex items-center justify-between gap-3"
              style={{
                backgroundColor: profile.alertVibration ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="flex items-center gap-3">
                <Smartphone className="w-5 h-5 shrink-0" />
                <div>
                  <div className="text-sm font-extrabold">Δόνηση</div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Απαλός παλμός σε υποστηριζόμενες συσκευές.
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const ok = triggerVibration();
                    showToast(ok ? 'Στάλθηκε δόνηση.' : 'Δεν υποστηρίζεται δόνηση σε αυτόν τον browser.');
                  }}
                  className="px-3 py-2 rounded-full text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Δοκιμή</span>
                </button>
                <MitosSwitch
                  checked={profile.alertVibration}
                  ariaLabel="Δόνηση"
                  onChange={() => onUpdate({ alertVibration: !profile.alertVibration })}
                />
              </div>
            </div>

            {/* Sound */}
            <div
              className="p-4 rounded-2xl border flex items-center justify-between gap-3"
              style={{
                backgroundColor: profile.alertSound ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="flex items-center gap-3">
                <Volume2 className="w-5 h-5 shrink-0" />
                <div>
                  <div className="text-sm font-extrabold">Απαλός ήχος</div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Ήρεμος ήχος ολοκλήρωσης.
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    playGentleChime();
                    showToast('Ακούστηκε ο απαλός ήχος.');
                  }}
                  className="px-3 py-2 rounded-full text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Δοκιμή</span>
                </button>
                <MitosSwitch
                  checked={profile.alertSound}
                  ariaLabel="Απαλός ήχος"
                  onChange={() => onUpdate({ alertSound: !profile.alertSound })}
                />
              </div>
            </div>

            {alertTestToast && (
              <p role="status" className="text-xs font-bold" style={{ color: 'var(--tile-guide-sub)' }}>
                {alertTestToast}
              </p>
            )}
          </section>

          {/* Feedback Card (connected to HFA-Safe) */}
          <section
            className="p-5 rounded-[24px] border space-y-3"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center gap-2">
              <MessageSquareHeart className="w-5 h-5" style={{ color: 'var(--brand-ink)' }} />
              <h2 className="text-base font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                Σχόλια & Βελτίωση Εμπειρίας
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFeedbackSentiment('good')}
                className="py-3 rounded-2xl text-xs font-extrabold border-2 cursor-pointer"
                style={{
                  backgroundColor: feedbackSentiment === 'good' ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                  borderColor: feedbackSentiment === 'good' ? 'var(--tile-guide-sub)' : 'transparent',
                }}
              >
                Με βοηθάει πολύ
              </button>
              <button
                type="button"
                onClick={() => setFeedbackSentiment('improve')}
                className="py-3 rounded-2xl text-xs font-extrabold border-2 cursor-pointer"
                style={{
                  backgroundColor: feedbackSentiment === 'improve' ? 'var(--tile-lost-bg)' : 'var(--bg-subtle)',
                  borderColor: feedbackSentiment === 'improve' ? 'var(--tile-lost-sub)' : 'transparent',
                }}
              >
                Θα άλλαζα κάτι
              </button>
            </div>

            <textarea
              rows={3}
              value={feedbackNote}
              onChange={(e) => setFeedbackNote(e.target.value)}
              placeholder="Γράψε αν θέλεις τι σε βοήθησε ή τι θα ήθελες πιο απλό..."
              className="w-full p-3.5 rounded-2xl border text-sm"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />

            <button
              type="button"
              onClick={handleSaveFeedback}
              className="w-full min-h-[54px] rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              <Check className="w-4 h-4" />
              <span>Αποστολή σχολίου</span>
            </button>

            {feedbackSavedToast && (
              <p role="status" className="text-xs font-bold" style={{ color: 'var(--tile-guide-sub)' }}>
                {feedbackSavedToast}
              </p>
            )}
          </section>
        </div>
      )}

      <PrivacyPolicyModal open={privacyPolicyOpen} onClose={() => setPrivacyPolicyOpen(false)} />
    </div>
  );
}
