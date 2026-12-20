import { useState } from 'react';
import {
  Footprints,
  Sparkles,
  CalendarDays,
  BookOpen,
  Star,
  Wind,
  MapPin,
  BatteryLow,
  BatteryMedium,
  BatteryFull,
  Sun,
} from 'lucide-react';
import type {
  AccessibilityProfile,
  AppView,
  BuddyReaction,
  EnergyLevel,
} from '../types/accessibility';
import { MITOS_MODES, getTodayIsoDate } from '../utils/mitosModes';
import { BuddyReactionAvatar } from './BuddyReactionAvatar';
import { ReadAloudButton } from './ReadAloudButton';

interface HomeViewProps {
  profile: AccessibilityProfile;
  buddyReaction: BuddyReaction;
  reminderPhotoUrl?: string;
  reminderLabel?: string;
  onNavigate: (view: AppView) => void;
  onChangeEnergy: (level: EnergyLevel) => void;
  onOpenPanicReset: () => void;
  onOpenEncouragement: () => void;
  onLaunchEasy5MinTask: () => void;
}

const ENERGY_OPTIONS: Array<{
  id: EnergyLevel;
  label: string;
  sub: string;
  icon: typeof BatteryLow;
}> = [
  { id: 'low', label: 'Χαμηλή', sub: 'Μόνο βασικά (5–10\')', icon: BatteryLow },
  { id: 'medium', label: 'Μέτρια', sub: 'Κανονικός ρυθμός', icon: BatteryMedium },
  { id: 'high', label: 'Υψηλή', sub: 'Πλήρες + μπόνους', icon: BatteryFull },
];

export function HomeView({
  profile,
  buddyReaction,
  reminderPhotoUrl,
  reminderLabel,
  onNavigate,
  onChangeEnergy,
  onOpenPanicReset,
  onOpenEncouragement,
  onLaunchEasy5MinTask,
}: HomeViewProps) {
  const modeMeta = MITOS_MODES[profile.mode] || MITOS_MODES.general;
  const now = new Date();
  const isSundayEvening = now.getDay() === 0 && now.getHours() >= 17;
  const [showReflection, setShowReflection] = useState(isSundayEvening);

  const todayIso = getTodayIsoDate();
  const pendingMedsToday = profile.medications.filter(
    (m) => !(m.takenDates || []).includes(todayIso)
  );
  const effectiveReaction: BuddyReaction =
    buddyReaction !== 'neutral'
      ? buddyReaction
      : pendingMedsToday.length > 0 && pendingMedsToday[0].photoDataUrl
      ? 'reminder_wave'
      : profile.energy_level === 'low'
      ? 'sad_empathetic'
      : 'neutral';

  const effectiveReminderPhoto =
    reminderPhotoUrl ||
    (effectiveReaction === 'reminder_wave'
      ? pendingMedsToday[0]?.photoDataUrl || profile.homePhotos[0]?.dataUrl
      : undefined);

  const effectiveReminderLabel =
    reminderLabel ||
    (effectiveReaction === 'reminder_wave' && pendingMedsToday[0]
      ? `Φάρμακο: ${pendingMedsToday[0].name} (${pendingMedsToday[0].timeOrContext})`
      : undefined);

  // Weekly Reflection stats (positive, non-stressful)
  const totalMeds = profile.medications.length;
  const takenTodayCount = profile.medications.filter((m) =>
    (m.takenDates || []).includes(todayIso)
  ).length;
  const medConsistency =
    totalMeds > 0 ? Math.min(100, Math.round((takenTodayCount / totalMeds) * 100)) : 100;
  const lowEnergyCount = profile.lowEnergyDates.length;
  const completedAnchors = profile.achievements48h.length;

  const showLocationIndicator =
    profile.caregiver.isPaired && profile.caregiver.locationMode !== 'off';

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-5 pt-2 pb-10 space-y-5 text-left">
      {/* Subtle, NEVER-HIDDEN GDPR location transparency badge when paired & active */}
      {showLocationIndicator && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-2xl border flex items-center justify-between gap-2 text-xs font-bold"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-secondary)',
          }}
        >
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>
              Κοινοποίηση τοποθεσίας:{' '}
              {profile.caregiver.locationMode === 'live'
                ? 'Ζωντανή ενεργή'
                : 'Μόνο σε SOS ή αδράνεια'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => onNavigate('caregiver')}
            className="underline font-extrabold cursor-pointer shrink-0"
            style={{ color: 'var(--brand-ink)' }}
          >
            Ρυθμίσεις
          </button>
        </div>
      )}

      {/* 1. Buddy anchored directly above the 2x2 grid */}
      <BuddyReactionAvatar
        customization={profile.buddyCustomization}
        reaction={effectiveReaction}
        reminderPhotoUrl={effectiveReminderPhoto}
        reminderLabel={effectiveReminderLabel}
        reduceMotion={profile.reduceMotion}
        onTapNextStep={() => onNavigate('active-task')}
        onChooseEasy5Min={onLaunchEasy5MinTask}
        onOpenBuddyCustomizer={() => onNavigate('buddy')}
      />

      {/* 2. Warm Golden-Yellow / Peach «Θέλω ενθάρρυνση» button near Buddy */}
      <button
        type="button"
        onClick={onOpenEncouragement}
        className="w-full min-h-[80px] px-5 py-4 rounded-[24px] border-2 flex items-center justify-between gap-3 cursor-pointer shadow-xs transition-transform active:scale-[0.99]"
        style={{
          backgroundColor: '#FEF3C7',
          borderColor: '#F59E0B',
          color: '#78350F',
        }}
      >
        <div className="flex items-center gap-3 text-left">
          <div className="w-11 h-11 rounded-2xl bg-[#FDE68A] flex items-center justify-center shrink-0">
            <Star className="w-6 h-6 text-[#D97706] fill-[#F59E0B]" aria-hidden="true" />
          </div>
          <div>
            <div className="text-base font-extrabold">Θέλω ενθάρρυνση</div>
            <div className="text-xs font-bold opacity-85">
              Δες όσα πέτυχες τις τελευταίες 48 ώρες
            </div>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-[#F59E0B] text-white text-xs font-extrabold shrink-0 font-mono-tabular">
          {profile.achievements48h.length} νίκες
        </span>
      </button>

      {/* 3. Energy Level Selector (Low / Medium / High) */}
      <section
        className="p-4 rounded-[24px] border space-y-2.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold" style={{ color: 'var(--brand-ink)' }}>
            Πώς είναι η ενέργειά σου σήμερα;
          </h2>
          <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
            {modeMeta.label}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {ENERGY_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = profile.energy_level === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeEnergy(opt.id)}
                aria-pressed={active}
                className="p-3 rounded-2xl border-2 text-left cursor-pointer min-h-[68px] flex flex-col justify-between transition-colors"
                style={{
                  backgroundColor: active ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                  borderColor: active ? 'var(--tile-guide-sub)' : 'transparent',
                  color: active ? 'var(--tile-guide-sub)' : 'var(--text-primary)',
                }}
              >
                <div className="flex items-center gap-1.5 font-extrabold text-sm">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{opt.label}</span>
                </div>
                <span className="text-[11px] font-semibold opacity-85 leading-tight">
                  {opt.sub}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. STRICT 2x2 CENTRAL GRID (Motor-accessible >=120px buttons, exact per-mode labels) */}
      <section aria-label="Κύριες 4 λειτουργίες" className="grid grid-cols-2 gap-3.5">
        {/* Button 1: active_step_view */}
        <button
          type="button"
          onClick={() => onNavigate('start')}
          className="min-h-[124px] p-5 rounded-[26px] border text-left flex flex-col justify-between gap-3 cursor-pointer shadow-xs transition-transform active:scale-[0.98]"
          style={{
            backgroundColor: 'var(--tile-guide-bg)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--tile-guide-sub)',
          }}
        >
          <div className="w-11 h-11 rounded-2xl bg-white/75 dark:bg-black/20 flex items-center justify-center">
            <Footprints className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <div className="text-base sm:text-lg font-extrabold leading-tight font-display">
              {modeMeta.buttons.stepView}
            </div>
            <div className="text-xs font-semibold opacity-85 mt-1">
              Ένα μικρό βήμα τη φορά
            </div>
          </div>
        </button>

        {/* Button 2: active_task_view */}
        <button
          type="button"
          onClick={() => onNavigate('active-task')}
          className="min-h-[124px] p-5 rounded-[26px] border text-left flex flex-col justify-between gap-3 cursor-pointer shadow-xs transition-transform active:scale-[0.98]"
          style={{
            backgroundColor: 'var(--tile-lost-bg)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--tile-lost-sub)',
          }}
        >
          <div className="w-11 h-11 rounded-2xl bg-white/75 dark:bg-black/20 flex items-center justify-center">
            <Sparkles className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <div className="text-base sm:text-lg font-extrabold leading-tight font-display">
              {modeMeta.buttons.taskView}
            </div>
            <div className="text-xs font-semibold opacity-85 mt-1">
              Έλεγχος ημέρας & 1 εργασία τώρα
            </div>
          </div>
        </button>

        {/* Button 3: full_schedule_view */}
        <button
          type="button"
          onClick={() => onNavigate('schedule')}
          className="min-h-[124px] p-5 rounded-[26px] border text-left flex flex-col justify-between gap-3 cursor-pointer shadow-xs transition-transform active:scale-[0.98]"
          style={{
            backgroundColor: 'var(--tile-todo-bg)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--tile-todo-sub)',
          }}
        >
          <div className="w-11 h-11 rounded-2xl bg-white/75 dark:bg-black/20 flex items-center justify-center">
            <CalendarDays className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <div className="text-base sm:text-lg font-extrabold leading-tight font-display">
              {modeMeta.buttons.scheduleView}
            </div>
            <div className="text-xs font-semibold opacity-85 mt-1">
              Όλο το πρόγραμμα & PDF
            </div>
          </div>
        </button>

        {/* Button 4: Mode-specific Study / Focus / Companion Module */}
        <button
          type="button"
          onClick={() => onNavigate('mode-module')}
          className="min-h-[124px] p-5 rounded-[26px] border text-left flex flex-col justify-between gap-3 cursor-pointer shadow-xs transition-transform active:scale-[0.98]"
          style={{
            backgroundColor: 'var(--tile-study-bg)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--tile-study-sub)',
          }}
        >
          <div className="w-11 h-11 rounded-2xl bg-white/75 dark:bg-black/20 flex items-center justify-center">
            <BookOpen className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <div className="text-base sm:text-lg font-extrabold leading-tight font-display">
              {modeMeta.buttons.modeModule}
            </div>
            <div className="text-xs font-semibold opacity-85 mt-1">
              {modeMeta.isStudyMode ? 'Χρονόμετρο, κάρτες, τεστάκια' : 'Εστίαση, ρουτίνες & ηρεμία'}
            </div>
          </div>
        </button>
      </section>

      {/* 5. Separate Calm Light-Blue / Mint Oval Panic Mode / Reset Button (NEVER red) */}
      <button
        type="button"
        onClick={onOpenPanicReset}
        className="w-full min-h-[80px] px-6 py-4 rounded-full border-2 flex items-center justify-between gap-4 cursor-pointer shadow-xs transition-transform active:scale-[0.99]"
        style={{
          backgroundColor: '#E0F7F4',
          borderColor: '#5EEAD4',
          color: '#115E59',
        }}
      >
        <div className="flex items-center gap-3.5 text-left">
          <div className="w-12 h-12 rounded-full bg-[#CCFBF1] flex items-center justify-center shrink-0">
            <Wind className="w-6 h-6 text-[#0D9488]" aria-hidden="true" />
          </div>
          <div>
            <div className="text-base sm:text-lg font-extrabold">
              Χρειάζομαι Παύση / Επαναφορά
            </div>
            <div className="text-xs font-bold opacity-85">
              Κρύβει λίστες · 1–2 λεπτά αναπνοή ή διάλειμμα 5 λεπτών για νερό
            </div>
          </div>
        </div>
      </button>

      {/* 6. Weekly Reflection («Καθρέφτισμα» — Sunday evening positive card, toggleable) */}
      <section
        className="p-4 rounded-[24px] border space-y-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sun className="w-5 h-5 text-amber-500 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-extrabold" style={{ color: 'var(--brand-ink)' }}>
              Εβδομαδιαίο Καθρέφτισμα
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowReflection((v) => !v)}
            className="text-xs font-extrabold underline cursor-pointer"
            style={{ color: 'var(--brand-ink)' }}
          >
            {showReflection ? 'Απόκρυψη' : 'Προβολή'}
          </button>
        </div>

        {showReflection && (
          <div
            className="p-4 rounded-2xl space-y-2.5 text-sm"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
          >
            <p className="font-bold">
              Μια ήρεμη, θετική ματιά στην εβδομάδα σου — χωρίς αγχωτικά γραφήματα:
            </p>
            <ul className="space-y-1.5 font-semibold">
              <li>• Συνέπεια φαρμάκων: {totalMeds > 0 ? `${medConsistency}%` : 'Δεν απαιτούνται φάρμακα'}</li>
              <li>• Ημέρες που άκουσες το σώμα σου (χαμηλή ενέργεια): {lowEnergyCount}</li>
              <li>• Ολοκληρωμένα βήματα & σταθερές ρουτίνες (48ωρο): {completedAnchors}</li>
            </ul>
            <ReadAloudButton
              compact
              text={`Εβδομαδιαίο καθρέφτισμα. Συνέπεια φαρμάκων ${medConsistency} τοις εκατό. Ολοκλήρωσες ${completedAnchors} θετικά βήματα τις τελευταίες 48 ώρες. Μπράβο σου!`}
              label="Άκουσε το καθρέφτισμα"
            />
          </div>
        )}
      </section>
    </div>
  );
}
