import { useState } from 'react';
import {
  ChevronRight,
  Volume2,
  Sun,
  Smartphone,
  Check,
  Sparkles,
  Clock,
  MessageSquareHeart,
  Play,
} from 'lucide-react';
import {
  SURVEY_QUESTIONS,
  type AccessibilityProfile,
  type FontChoice,
  type TimerDuration,
  type VisualTheme,
} from '../types/accessibility';
import { playGentleChime, triggerVibration } from '../utils/sensoryAlerts';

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
  onOpenSurvey: () => void;
  onTriggerScreenFlash: () => void;
  onFinish: () => void;
}

const FONT_OPTIONS: Array<{ id: FontChoice; label: string }> = [
  { id: 'atkinson', label: 'Atkinson Hyperlegible Next' },
  { id: 'nunito', label: 'Nunito (Στρογγυλή)' },
  { id: 'system', label: 'IBM Plex (Καθαρή)' },
];

const THEME_OPTIONS: Array<{ id: VisualTheme; label: string }> = [
  { id: 'light', label: 'Φωτεινό' },
  { id: 'calm', label: 'Ήπιο' },
  { id: 'dark', label: 'Σκοτεινό' },
  { id: 'high-contrast', label: 'Υψηλή αντίθεση' },
];

const TIMER_DURATIONS: Array<{ value: TimerDuration; label: string }> = [
  { value: 15, label: '15 λεπτά' },
  { value: 25, label: '25 λεπτά' },
  { value: 0, label: 'Ελεύθερο' },
];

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
      className="relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0"
      style={{
        backgroundColor: checked ? 'var(--accent-primary)' : 'var(--border-strong)',
      }}
    >
      <span
        aria-hidden="true"
        className="block w-5 h-5 rounded-full bg-white shadow-sm transition-transform"
        style={{
          transform: checked ? 'translateX(24px)' : 'translateX(4px)',
        }}
      />
    </button>
  );
}

export function PersonaliseView({
  profile,
  page,
  onPageChange,
  onUpdate,
  onOpenSurvey,
  onTriggerScreenFlash,
  onFinish,
}: PersonaliseViewProps) {
  const [feedbackSentiment, setFeedbackSentiment] = useState<'good' | 'improve'>('good');
  const [feedbackNote, setFeedbackNote] = useState('');
  const [feedbackSavedToast, setFeedbackSavedToast] = useState<string | null>(null);
  const [alertTestToast, setAlertTestToast] = useState<string | null>(null);

  const answeredCount = SURVEY_QUESTIONS.filter(
    (q) => (profile.surveyAnswers?.[q.id] || '').trim().length > 0
  ).length;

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
      window.localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify([entry, ...list.slice(0, 19)]));
    } catch {
      // ignore storage errors
    }
    setFeedbackNote('');
    setFeedbackSavedToast('Ευχαριστούμε! Η γνώμη σου αποθηκεύτηκε.');
    window.setTimeout(() => setFeedbackSavedToast(null), 3000);
  };

  return (
    <div className="max-w-xl mx-auto px-5 pt-2 pb-10 space-y-5">
      {/* Title */}
      <h1
        className="text-3xl font-extrabold tracking-tight font-display"
        style={{ color: 'var(--brand-ink)' }}
      >
        Εξατομίκευση Εμπειρίας
      </h1>

      {/* 2-Page Sub-tabs matching Personalise-Screen1 & Personalise-Screen2 */}
      <div
        role="tablist"
        aria-label="Ενότητες εξατομίκευσης"
        className="grid grid-cols-2 gap-2 p-1.5 rounded-full"
        style={{ backgroundColor: 'var(--bg-subtle)' }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={page === 1}
          onClick={() => onPageChange(1)}
          className="py-2.5 px-3 rounded-full text-xs sm:text-sm font-extrabold font-display cursor-pointer transition-colors"
          style={{
            backgroundColor: page === 1 ? 'var(--bg-surface)' : 'transparent',
            color: page === 1 ? 'var(--brand-ink)' : 'var(--text-secondary)',
            boxShadow: page === 1 ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
          }}
        >
          1. Ανάγνωση & Άνεση
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={page === 2}
          onClick={() => onPageChange(2)}
          className="py-2.5 px-3 rounded-full text-xs sm:text-sm font-extrabold font-display cursor-pointer transition-colors"
          style={{
            backgroundColor: page === 2 ? 'var(--bg-surface)' : 'transparent',
            color: page === 2 ? 'var(--brand-ink)' : 'var(--text-secondary)',
            boxShadow: page === 2 ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
          }}
        >
          2. Αλάρμ & Feedback
        </button>
      </div>

      {/* ================================================================= */}
      {/* PAGE 1: Reading & Comfort (Personalise-Screen1-Reading-Comfort)   */}
      {/* ================================================================= */}
      {page === 1 && (
        <div className="space-y-4">
          {/* Retake Survey CTA Card */}
          <button
            type="button"
            onClick={onOpenSurvey}
            className="w-full p-4 sm:p-5 rounded-[24px] border-2 flex items-center justify-between gap-3 text-left cursor-pointer shadow-sm transition-transform active:scale-[0.99]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--accent-primary)',
            }}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
                <span
                  className="text-base font-extrabold font-display"
                  style={{ color: 'var(--brand-ink)' }}
                >
                  Επανάληψη ερωτηματολογίου ({answeredCount}/6)
                </span>
              </div>
              <p className="text-xs leading-snug" style={{ color: 'var(--text-secondary)' }}>
                6 ανοιχτές ερωτήσεις, μία-μία, για να προσαρμόζει ο mitos. τον τόνο και τα βήματα.
              </p>
            </div>
            <span
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--tile-lost-bg)',
                color: 'var(--brand-ink)',
              }}
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </span>
          </button>

          {/* Section Kicker */}
          <div
            className="text-xs font-extrabold uppercase tracking-wider px-1 pt-1"
            style={{ color: 'var(--text-muted)' }}
          >
            ΑΝΕΣΗ ΑΝΑΓΝΩΣΗΣ & ΟΘΟΝΗΣ
          </div>

          {/* Easy Reading Toggle Card */}
          <div
            className="p-4 sm:p-5 rounded-[24px] border flex items-center justify-between gap-4 shadow-sm"
            style={{
              backgroundColor: profile.easyReading ? 'var(--tile-guide-bg)' : 'var(--bg-surface)',
              borderColor: profile.easyReading ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
            }}
          >
            <div className="space-y-0.5">
              <div className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
                Easy Reading
              </div>
              <p className="text-xs leading-snug" style={{ color: 'var(--text-secondary)' }}>
                Ευανάγνωστη γραμματοσειρά, αυξημένα διαστήματα & πιο απλές, σύντομες προτάσεις.
              </p>
            </div>
            <MitosSwitch
              checked={profile.easyReading}
              ariaLabel="Εναλλαγή Εύκολης Ανάγνωσης"
              onChange={() =>
                onUpdate({
                  easyReading: !profile.easyReading,
                  languageLevel: !profile.easyReading ? 'very-simple' : 'clear',
                  fontFamily: !profile.easyReading ? 'atkinson' : profile.fontFamily,
                })
              }
            />
          </div>

          {/* Colour Clarity (CVD) Toggle Card */}
          <div
            className="p-4 sm:p-5 rounded-[24px] border flex items-center justify-between gap-4 shadow-sm"
            style={{
              backgroundColor: profile.colorBlindSupport ? 'var(--tile-study-bg)' : 'var(--bg-surface)',
              borderColor: profile.colorBlindSupport ? 'var(--tile-study-sub)' : 'var(--border-hairline)',
            }}
          >
            <div className="space-y-0.5">
              <div className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
                Colour Clarity (CVD)
              </div>
              <p className="text-xs leading-snug" style={{ color: 'var(--text-secondary)' }}>
                Λεκτικές ετικέτες χρωμάτων, σαφή σχήματα και ασφαλείς αντιθέσεις χωρίς εξάρτηση από χρώμα.
              </p>
            </div>
            <MitosSwitch
              checked={profile.colorBlindSupport}
              ariaLabel="Εναλλαγή Ευκρίνειας Χρωμάτων για Αχρωματοψία"
              onChange={() => onUpdate({ colorBlindSupport: !profile.colorBlindSupport })}
            />
          </div>

          {/* Typography & Font Scale Card */}
          <section
            className="p-5 rounded-[24px] border space-y-4 shadow-sm"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
                Τυπογραφία & Μέγεθος Κειμένου
              </span>
              <span
                className="px-3 py-1 rounded-full text-xs font-extrabold font-mono-tabular"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--brand-ink)',
                }}
              >
                {profile.fontScale.toFixed(2)}×
              </span>
            </div>

            {/* Font Family Pills */}
            <div className="flex flex-wrap gap-2">
              {FONT_OPTIONS.map((f) => {
                const active = profile.fontFamily === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onUpdate({ fontFamily: f.id })}
                    aria-pressed={active}
                    className="px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--tile-lost-bg)' : 'var(--bg-subtle)',
                      color: active ? 'var(--brand-ink)' : 'var(--text-secondary)',
                      border: active
                        ? '2px solid var(--accent-primary)'
                        : '2px solid transparent',
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            {/* Font Scale Slider */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                <span>Κανονικό (1.0×)</span>
                <span>Μεγάλο (1.35×)</span>
              </div>
              <input
                type="range"
                min={1}
                max={1.35}
                step={0.05}
                aria-label="Μέγεθος γραμματοσειράς"
                value={profile.fontScale}
                onChange={(e) => onUpdate({ fontScale: Number(e.target.value) })}
                className="w-full accent-[#3d1c6e] cursor-pointer"
              />
            </div>

            {/* Live Typography Preview */}
            <div
              className="p-3.5 rounded-[18px] text-sm leading-relaxed"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              Ένα μικρό βήμα τη φορά. Το κείμενο προσαρμόζεται αμέσως για άνετη ανάγνωση.
            </div>
          </section>

          {/* Theme + Additional Comfort Switches */}
          <section
            className="p-5 rounded-[24px] border space-y-4 shadow-sm"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="text-sm font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              Θέμα Εμφάνισης & Πρόσθετη Άνεση
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {THEME_OPTIONS.map((t) => {
                const active = profile.visualTheme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onUpdate({ visualTheme: t.id })}
                    aria-pressed={active}
                    className="py-2.5 px-3 rounded-full text-xs font-extrabold cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-subtle)',
                      color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="py-3 flex items-center justify-between gap-3">
                <span className="text-sm font-semibold">Χωρίς κινούμενα εφέ</span>
                <MitosSwitch
                  checked={profile.reduceMotion}
                  ariaLabel="Χωρίς κινούμενα εφέ"
                  onChange={() => onUpdate({ reduceMotion: !profile.reduceMotion })}
                />
              </div>
              <div className="py-3 flex items-center justify-between gap-3">
                <span className="text-sm font-semibold">Αυτόματη φωνητική ανάγνωση</span>
                <MitosSwitch
                  checked={profile.autoReadAloud}
                  ariaLabel="Αυτόματη φωνητική ανάγνωση"
                  onChange={() => onUpdate({ autoReadAloud: !profile.autoReadAloud })}
                />
              </div>
              <div className="pt-3 flex items-center justify-between gap-3">
                <span className="text-sm font-semibold">Τονισμός βασικών λέξεων</span>
                <MitosSwitch
                  checked={profile.highlightKeyConcepts}
                  ariaLabel="Τονισμός βασικών λέξεων"
                  onChange={() => onUpdate({ highlightKeyConcepts: !profile.highlightKeyConcepts })}
                />
              </div>
            </div>
          </section>

          {/* Primary Next CTA */}
          <button
            type="button"
            onClick={() => onPageChange(2)}
            className="w-full py-4 px-6 rounded-full text-base font-extrabold font-display cursor-pointer min-h-[54px] shadow-sm transition-transform active:scale-[0.99]"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-text)',
            }}
          >
            Επόμενο: Αλάρμ & Feedback →
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* PAGE 2: Alerts & Feedback (Personalise-Screen2-Alerts-Feedback)   */}
      {/* ================================================================= */}
      {page === 2 && (
        <div className="space-y-4">
          <div
            className="text-xs font-extrabold uppercase tracking-wider px-1"
            style={{ color: 'var(--text-muted)' }}
          >
            ΧΡΟΝΟΜΕΤΡΟ & ΕΙΔΟΠΟΙΗΣΕΙΣ TASKS
          </div>

          {/* Timer + Alarm Master Card */}
          <section
            className="p-5 rounded-[24px] border space-y-4 shadow-sm"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5" style={{ color: 'var(--brand-ink)' }} aria-hidden="true" />
              <span className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
                Χρονόμετρο & Αλάρμ στα Tasks
              </span>
            </div>

            {/* Segmented Toggle: Active vs No Alarm */}
            <div
              className="grid grid-cols-2 gap-2 p-1.5 rounded-full"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <button
                type="button"
                onClick={() => onUpdate({ timerEnabled: true })}
                aria-pressed={profile.timerEnabled}
                className="py-2.5 px-3 rounded-full text-xs sm:text-sm font-extrabold cursor-pointer transition-colors"
                style={{
                  backgroundColor: profile.timerEnabled ? 'var(--tile-guide-bg)' : 'transparent',
                  color: profile.timerEnabled ? 'var(--tile-guide-sub)' : 'var(--text-secondary)',
                  border: profile.timerEnabled
                    ? '1.5px solid var(--tile-guide-sub)'
                    : '1.5px solid transparent',
                }}
              >
                Χρονόμετρο + Αλάρμ
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ timerEnabled: false })}
                aria-pressed={!profile.timerEnabled}
                className="py-2.5 px-3 rounded-full text-xs sm:text-sm font-extrabold cursor-pointer transition-colors"
                style={{
                  backgroundColor: !profile.timerEnabled ? 'var(--bg-surface)' : 'transparent',
                  color: !profile.timerEnabled ? 'var(--brand-ink)' : 'var(--text-secondary)',
                  border: !profile.timerEnabled
                    ? '1.5px solid var(--accent-primary)'
                    : '1.5px solid transparent',
                }}
              >
                Χωρίς Αλάρμ
              </button>
            </div>

            {/* Default Task Timer Duration Pills */}
            <div className="space-y-2">
              <div className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                Προεπιλεγμένο χρονόμετρο task:
              </div>
              <div className="grid grid-cols-3 gap-2">
                {TIMER_DURATIONS.map((d) => {
                  const active = profile.defaultTimerMinutes === d.value;
                  return (
                    <button
                      key={d.value}
                      type="button"
                      disabled={!profile.timerEnabled}
                      onClick={() => onUpdate({ defaultTimerMinutes: d.value })}
                      aria-pressed={active}
                      className="py-2.5 px-2 rounded-full text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-45 transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                        color: active ? 'var(--tile-guide-sub)' : 'var(--text-secondary)',
                        border: active
                          ? '2px solid var(--tile-guide-sub)'
                          : '2px solid transparent',
                      }}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 3 Sensory Alert Cards — soft sage green when ON + Live Test button */}
          <div className="space-y-3">
            {/* 1. Sound */}
            <div
              className="p-4 rounded-[22px] border-2 flex items-center justify-between gap-3 transition-colors shadow-sm"
              style={{
                backgroundColor: profile.alertSound ? 'var(--tile-guide-bg)' : 'var(--bg-surface)',
                borderColor: profile.alertSound ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                opacity: profile.timerEnabled ? 1 : 0.55,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Volume2
                  className="w-5 h-5 shrink-0"
                  style={{ color: profile.alertSound ? 'var(--tile-guide-sub)' : 'var(--text-muted)' }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-extrabold font-display">
                    1. Sound (Ήχος)
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Απαλός ήρεμος ήχος ολοκλήρωσης
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const ok = playGentleChime();
                    showToast(ok ? 'Ακούστηκε ο απαλός ήχος ειδοποίησης.' : 'Ο ήχος δεν υποστηρίζεται εδώ.');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--brand-ink)',
                  }}
                >
                  <Play className="w-3 h-3" aria-hidden="true" />
                  <span>Δοκιμή</span>
                </button>
                <MitosSwitch
                  checked={profile.alertSound}
                  ariaLabel="Ενεργοποίηση ήχου ειδοποίησης"
                  onChange={() => onUpdate({ alertSound: !profile.alertSound, timerEnabled: true })}
                />
              </div>
            </div>

            {/* 2. Screen Flash */}
            <div
              className="p-4 rounded-[22px] border-2 flex items-center justify-between gap-3 transition-colors shadow-sm"
              style={{
                backgroundColor: profile.alertScreenFlash ? 'var(--tile-guide-bg)' : 'var(--bg-surface)',
                borderColor: profile.alertScreenFlash ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                opacity: profile.timerEnabled ? 1 : 0.55,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Sun
                  className="w-5 h-5 shrink-0"
                  style={{ color: profile.alertScreenFlash ? 'var(--tile-guide-sub)' : 'var(--text-muted)' }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-extrabold font-display">
                    2. Screen Flash (Φως στην οθόνη)
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Ήπια οπτική λάμψη περιγράμματος χωρίς ήχο
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onTriggerScreenFlash();
                    showToast('Ενεργοποιήθηκε η οπτική ένδειξη οθόνης.');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--brand-ink)',
                  }}
                >
                  <Play className="w-3 h-3" aria-hidden="true" />
                  <span>Δοκιμή</span>
                </button>
                <MitosSwitch
                  checked={profile.alertScreenFlash}
                  ariaLabel="Ενεργοποίηση φωτός στην οθόνη"
                  onChange={() =>
                    onUpdate({ alertScreenFlash: !profile.alertScreenFlash, timerEnabled: true })
                  }
                />
              </div>
            </div>

            {/* 3. Vibration */}
            <div
              className="p-4 rounded-[22px] border-2 flex items-center justify-between gap-3 transition-colors shadow-sm"
              style={{
                backgroundColor: profile.alertVibration ? 'var(--tile-guide-bg)' : 'var(--bg-surface)',
                borderColor: profile.alertVibration ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                opacity: profile.timerEnabled ? 1 : 0.55,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Smartphone
                  className="w-5 h-5 shrink-0"
                  style={{ color: profile.alertVibration ? 'var(--tile-guide-sub)' : 'var(--text-muted)' }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-extrabold font-display">
                    3. Vibration (Δόνηση)
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Απαλός διπλός παλμός σε υποστηριζόμενες συσκευές
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const ok = triggerVibration();
                    showToast(
                      ok
                        ? 'Στάλθηκε απαλός παλμός δόνησης.'
                        : 'Η δόνηση υποστηρίζεται κυρίως σε κινητές συσκευές.'
                    );
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--brand-ink)',
                  }}
                >
                  <Play className="w-3 h-3" aria-hidden="true" />
                  <span>Δοκιμή</span>
                </button>
                <MitosSwitch
                  checked={profile.alertVibration}
                  ariaLabel="Ενεργοποίηση δόνησης"
                  onChange={() =>
                    onUpdate({ alertVibration: !profile.alertVibration, timerEnabled: true })
                  }
                />
              </div>
            </div>
          </div>

          {alertTestToast && (
            <div
              role="status"
              className="px-4 py-2.5 rounded-2xl text-xs font-bold text-center"
              style={{
                backgroundColor: 'var(--tile-study-bg)',
                color: 'var(--tile-study-sub)',
              }}
            >
              {alertTestToast}
            </div>
          )}

          {/* User Feedback Section matching Personalise-Screen2 */}
          <div
            className="text-xs font-extrabold uppercase tracking-wider px-1 pt-2"
            style={{ color: 'var(--text-muted)' }}
          >
            FEEDBACK ΧΡΗΣΤΗ
          </div>

          <section
            className="p-5 rounded-[24px] border space-y-3.5 shadow-sm"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center gap-2">
              <MessageSquareHeart className="w-5 h-5" style={{ color: 'var(--brand-ink)' }} aria-hidden="true" />
              <span className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
                Στείλε μας τη γνώμη σου
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setFeedbackSentiment('good')}
                aria-pressed={feedbackSentiment === 'good'}
                className="py-2.5 px-3 rounded-full text-xs sm:text-sm font-extrabold cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    feedbackSentiment === 'good' ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                  color:
                    feedbackSentiment === 'good' ? 'var(--tile-guide-sub)' : 'var(--text-secondary)',
                  border:
                    feedbackSentiment === 'good'
                      ? '2px solid var(--tile-guide-sub)'
                      : '2px solid transparent',
                }}
              >
                Ήρεμο / Καλό
              </button>
              <button
                type="button"
                onClick={() => setFeedbackSentiment('improve')}
                aria-pressed={feedbackSentiment === 'improve'}
                className="py-2.5 px-3 rounded-full text-xs sm:text-sm font-extrabold cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    feedbackSentiment === 'improve' ? 'var(--tile-todo-bg)' : 'var(--bg-subtle)',
                  color:
                    feedbackSentiment === 'improve' ? 'var(--tile-todo-sub)' : 'var(--text-secondary)',
                  border:
                    feedbackSentiment === 'improve'
                      ? '2px solid var(--tile-todo-sub)'
                      : '2px solid transparent',
                }}
              >
                Θέλει βελτίωση
              </button>
            </div>

            <textarea
              rows={3}
              value={feedbackNote}
              onChange={(e) => setFeedbackNote(e.target.value)}
              placeholder="Τι σε βοήθησε ή τι θα ήθελες πιο απλό;"
              className="w-full p-3.5 rounded-[18px] text-sm resize-none focus:outline-none"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-primary)',
              }}
            />

            <div className="flex items-center justify-between gap-2">
              {feedbackSavedToast ? (
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 text-xs font-bold"
                  style={{ color: 'var(--tile-guide-sub)' }}
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  {feedbackSavedToast}
                </span>
              ) : (
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Αποθηκεύεται ιδιωτικά στη συσκευή
                </span>
              )}
              <button
                type="button"
                onClick={handleSaveFeedback}
                className="px-4 py-2 rounded-full text-xs font-extrabold cursor-pointer"
                style={{
                  backgroundColor: 'var(--tile-lost-bg)',
                  color: 'var(--brand-ink)',
                }}
              >
                Αποστολή γνώμης
              </button>
            </div>
          </section>

          {/* Bottom Finish Settings Button */}
          <button
            type="button"
            onClick={onFinish}
            className="w-full py-4 px-6 rounded-full text-base font-extrabold font-display cursor-pointer min-h-[54px] shadow-sm transition-transform active:scale-[0.99]"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-text)',
            }}
          >
            Ολοκλήρωση Ρυθμίσεων
          </button>
        </div>
      )}
    </div>
  );
}
