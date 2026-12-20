import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Check,
  ChevronLeft,
  GraduationCap,
  HeartHandshake,
  Home,
  School,
  Sparkles,
  Users,
} from 'lucide-react';
import type { AccessibilityProfile, MitosMode } from '../types/accessibility';
import { MITOS_MODE_LIST, MITOS_MODES } from '../utils/mitosModes';
import { CustomizableBuddyAvatar } from './CustomizableBuddyAvatar';
import { ReadAloudButton } from './ReadAloudButton';

interface VersionEntryViewProps {
  profile: AccessibilityProfile;
  modeFlow?: 'onboarding' | 'switch';
  onBack?: () => void;
  onStartOnboardingForVersion: (mode: MitosMode) => void;
  onEnterVersionDirectly: (mode: MitosMode) => void;
}

const MODE_VISUALS: Record<
  MitosMode,
  {
    icon: typeof School;
    accentBg: string;
    accentBorder: string;
    accentText: string;
    badge: string;
  }
> = {
  kids_elementary: {
    icon: Sparkles,
    accentBg: 'var(--tile-guide-bg)',
    accentBorder: 'var(--tile-guide-sub)',
    accentText: 'var(--tile-guide-sub)',
    badge: 'Μαθητές 6–12 ετών',
  },
  kids_highschool: {
    icon: School,
    accentBg: 'var(--tile-study-bg)',
    accentBorder: 'var(--tile-study-sub)',
    accentText: 'var(--tile-study-sub)',
    badge: 'Μαθητές 12–18 ετών',
  },
  university: {
    icon: GraduationCap,
    accentBg: 'var(--tile-study-bg)',
    accentBorder: 'var(--tile-study-sub)',
    accentText: 'var(--tile-study-sub)',
    badge: 'Πλήρη εργαλεία μελέτης',
  },
  elderly: {
    icon: HeartHandshake,
    accentBg: 'var(--tile-lost-bg)',
    accentBorder: 'var(--tile-lost-sub)',
    accentText: 'var(--tile-lost-sub)',
    badge: 'Φάρμακα · SOS · Παρέα',
  },
  workers: {
    icon: Briefcase,
    accentBg: 'var(--tile-todo-bg)',
    accentBorder: 'var(--tile-todo-sub)',
    accentText: 'var(--tile-todo-sub)',
    badge: 'Focus & Αποσυμπίεση',
  },
  parents: {
    icon: Users,
    accentBg: 'var(--tile-lost-bg)',
    accentBorder: 'var(--tile-lost-sub)',
    accentText: 'var(--tile-lost-sub)',
    badge: 'Οικογενειακή Λίστα & Χρόνος για Μένα',
  },
  general: {
    icon: Home,
    accentBg: 'var(--tile-guide-bg)',
    accentBorder: 'var(--tile-guide-sub)',
    accentText: 'var(--tile-guide-sub)',
    badge: 'Συγκέντρωση & Συνήθειες',
  },
};

export function VersionEntryView({
  profile,
  modeFlow = 'onboarding',
  onBack,
  onStartOnboardingForVersion,
  onEnterVersionDirectly,
}: VersionEntryViewProps) {
  const [selectedMode, setSelectedMode] = useState<MitosMode>(profile.mode || 'general');
  const activeMeta = MITOS_MODES[selectedMode] || MITOS_MODES.general;
  const isOnboardingFlow = modeFlow === 'onboarding';

  const introSpeech =
    'Διάλεξε το version σου: Δημοτικό, Γυμνάσιο και Λύκειο, Φοιτητής, Ηλικιωμένοι, Εργαζόμενοι, Γονείς ή Καθημερινότητα. Έπειτα θα συνεχίσουμε στην προσαρμογή σε 7 βήματα.';

  return (
    <div className="max-w-3xl mx-auto px-5 py-7 space-y-6 text-left">
      {/* Top Bar & TTS */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Επιστροφή"
              className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--brand-ink)',
              }}
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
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

      {/* Hero Greeting */}
      <div className="flex items-center gap-4">
        <CustomizableBuddyAvatar
          customization={profile.buddyCustomization}
          size={86}
          animate={!profile.reduceMotion}
        />
        <div className="space-y-1">
          {isOnboardingFlow && (
            <div className="text-xs font-extrabold" style={{ color: 'var(--text-muted)' }}>
              Βήμα 2 από 3 · Δημιουργία Προφίλ → Version → 7 Βήματα
            </div>
          )}
          <h1
            className="text-2xl sm:text-3xl font-extrabold font-display leading-tight"
            style={{ color: 'var(--brand-ink)' }}
          >
            Διάλεξε το version σου
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Κάθε έκδοση προσαρμόζει αυτόματα την αρχική οθόνη, τα εργαλεία και τις ερωτήσεις προσαρμογής στις δικές σου ανάγκες.
          </p>
        </div>
      </div>

      {/* 7 Version Cards */}
      <section aria-label="Επιλογή έκδοσης Μίτος" className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {MITOS_MODE_LIST.map((m) => {
          const vis = MODE_VISUALS[m.id];
          const Icon = vis.icon;
          const isSelected = selectedMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setSelectedMode(m.id)}
              className="min-h-[116px] p-5 rounded-[24px] border-2 text-left cursor-pointer flex flex-col justify-between gap-3 transition-transform active:scale-[0.99] shadow-xs"
              style={{
                backgroundColor: isSelected ? vis.accentBg : 'var(--bg-surface)',
                borderColor: isSelected ? vis.accentBorder : 'var(--border-hairline)',
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: isSelected ? 'var(--bg-surface)' : vis.accentBg,
                      color: vis.accentText,
                    }}
                  >
                    <Icon className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <div>
                    <div
                      className="text-base sm:text-lg font-extrabold font-display leading-tight"
                      style={{ color: 'var(--brand-ink)' }}
                    >
                      {m.label}
                    </div>
                    <div
                      className="text-xs font-bold mt-0.5"
                      style={{ color: vis.accentText }}
                    >
                      {vis.badge}
                    </div>
                  </div>
                </div>

                {isSelected && (
                  <span
                    className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: vis.accentBorder,
                      color: '#FFFFFF',
                    }}
                    aria-hidden="true"
                  >
                    <Check className="w-4 h-4" />
                  </span>
                )}
              </div>

              <p
                className="text-xs sm:text-sm leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                {m.shortDesc}
              </p>

              <div
                className="flex items-center gap-1.5 text-xs font-extrabold"
                style={{ color: 'var(--brand-ink)' }}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
                <span>Ειδικό εργαλείο: {m.buttons.modeModule}</span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Primary Action Bar */}
      <div
        className="p-5 rounded-[28px] border space-y-3 shadow-sm"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span style={{ color: 'var(--text-secondary)' }}>Επιλεγμένο version:</span>
          <span className="font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
            {activeMeta.label}
          </span>
        </div>

        {isOnboardingFlow ? (
          <>
            {/* Primary >= 80px CTA -> Step 3: Προσαρμογή σε 7 βήματα */}
            <button
              type="button"
              onClick={() => onStartOnboardingForVersion(selectedMode)}
              className="w-full min-h-[80px] px-6 rounded-[24px] text-lg font-extrabold font-display inline-flex items-center justify-center gap-2.5 cursor-pointer transition-transform active:scale-[0.99] shadow-sm"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-text)',
              }}
            >
              <span>Συνέχεια: Προσαρμογή σε 7 βήματα</span>
              <ArrowRight className="w-6 h-6 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onEnterVersionDirectly(selectedMode)}
              className="w-full min-h-[54px] px-4 py-2.5 rounded-2xl border text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--brand-ink)',
              }}
            >
              <span>Άμεση είσοδος στο {activeMeta.label} (παράλειψη βημάτων)</span>
            </button>
          </>
        ) : (
          <>
            {/* Switching version from inside the app */}
            <button
              type="button"
              onClick={() => onEnterVersionDirectly(selectedMode)}
              className="w-full min-h-[80px] px-6 rounded-[24px] text-lg font-extrabold font-display inline-flex items-center justify-center gap-2.5 cursor-pointer transition-transform active:scale-[0.99] shadow-sm"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-text)',
              }}
            >
              <span>Είσοδος στο {activeMeta.label}</span>
              <ArrowRight className="w-6 h-6 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onStartOnboardingForVersion(selectedMode)}
              className="w-full min-h-[54px] px-4 py-2.5 rounded-2xl border text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--brand-ink)',
              }}
            >
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Προσαρμογή σε 7 βήματα για αυτό το version</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
