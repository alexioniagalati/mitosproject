import { useMemo, useState } from 'react';
import {
  Check,
  Plus,
  SkipForward,
  Pill,
  PawPrint,
  Clock,
  Sparkles,
  ArrowRight,
  Footprints,
  BatteryLow,
  BatteryMedium,
  BatteryFull,
} from 'lucide-react';
import type {
  AccessibilityProfile,
  BuddyReaction,
  DailyTaskItem,
  EnergyLevel,
  PriorityDomainId,
} from '../types/accessibility';
import { MITOS_MODES, getTodayIsoDate } from '../utils/mitosModes';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import { ReadAloudButton } from './ReadAloudButton';

interface ActiveTaskViewProps {
  profile: AccessibilityProfile;
  onUpdateProfile: (patch: Partial<AccessibilityProfile>) => void;
  onRecordAchievement: (label: string, kind: 'task' | 'med' | 'checkin' | 'anchor') => void;
  onSetBuddyReaction: (reaction: BuddyReaction, photoUrl?: string, label?: string) => void;
  onBreakDownInStepView: (taskTitle: string) => void;
  onOpenSchedule: () => void;
}

interface ProactiveCheckinItem {
  id: string;
  orderRank: 1 | 2 | 3; // 1: CRITICAL Meds, 2: Pets/Kids, 3: Routine
  title: string;
  question: string;
  subtitle: string;
  isCriticalMed: boolean;
  medicationId?: string;
  anchorId?: string;
  photoDataUrl?: string;
}

function guessDomainFromText(text: string): PriorityDomainId {
  const lower = text.toLowerCase();
  if (/φαρμακ|γιατρ|νερ|πιεσ|υπν|ασκησ/.test(lower)) return 'health';
  if (/παιδ|οικογεν|μαμ|μπαμπ|σχολ/.test(lower)) return 'family';
  if (/διαβασ|εργασ|μαθημ|δουλ|meeting|email|εξετασ/.test(lower)) return 'work_study';
  if (/σκυλ|γατ|κατοικιδ|βολτ/.test(lower)) return 'pet';
  if (/σπιτ|ψων|μαγειρ|πλυντ|καθαρ|λογαριασ/.test(lower)) return 'home';
  return 'leisure';
}

export function ActiveTaskView({
  profile,
  onUpdateProfile,
  onRecordAchievement,
  onSetBuddyReaction,
  onBreakDownInStepView,
  onOpenSchedule,
}: ActiveTaskViewProps) {
  const modeMeta = MITOS_MODES[profile.mode] || MITOS_MODES.general;
  const todayIso = getTodayIsoDate();

  const [stage, setStage] = useState<'input' | 'checkins' | 'active'>(
    profile.dailyTasks.some((t) => t.status === 'pending') ? 'active' : 'input'
  );
  const [rawTasksInput, setRawTasksInput] = useState('');
  const [dismissedCheckinIds, setDismissedCheckinIds] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Build Proactive Check-in Queue in STRICT order: 1. CRITICAL Meds, 2. Pets/Kids, 3. Routine (max 3 shown)
  const checkinsQueue = useMemo<ProactiveCheckinItem[]>(() => {
    const items: ProactiveCheckinItem[] = [];

    // 1. CRITICAL medications not yet taken today
    profile.medications.forEach((med) => {
      const takenToday = (med.takenDates || []).includes(todayIso);
      const alreadyQueued = profile.dailyTasks.some(
        (t) => t.medicationId === med.id && t.status === 'pending'
      );
      if (!takenToday && !alreadyQueued) {
        items.push({
          id: `checkin-med-${med.id}`,
          orderRank: 1,
          title: `Φάρμακο: ${med.name}`,
          question: `Πήρες το φάρμακό σου «${med.name}»;`,
          subtitle: `${med.timeOrContext || 'Κρίσιμη υπενθύμιση'} · ΚΡΙΣΙΜΟ`,
          isCriticalMed: true,
          medicationId: med.id,
          photoDataUrl: med.photoDataUrl,
        });
      }
    });

    // 2. Pets / Kids recurring anchors
    profile.recurring_anchors
      .filter((a) => a.category === 'pet_kids')
      .forEach((anchor) => {
        const alreadyQueued = profile.dailyTasks.some(
          (t) => t.anchorId === anchor.id && t.status !== 'tomorrow'
        );
        if (!alreadyQueued) {
          items.push({
            id: `checkin-petkid-${anchor.id}`,
            orderRank: 2,
            title: anchor.title,
            question: `Έγινε σήμερα: «${anchor.title}»;`,
            subtitle: `${anchor.time} · Παιδιά / Κατοικίδιο`,
            isCriticalMed: false,
            anchorId: anchor.id,
            photoDataUrl: anchor.photoDataUrl,
          });
        }
      });

    // 3. Routine anchors
    profile.recurring_anchors
      .filter((a) => a.category === 'routine' || a.category === 'meds')
      .forEach((anchor) => {
        const alreadyQueued = profile.dailyTasks.some(
          (t) => t.anchorId === anchor.id && t.status !== 'tomorrow'
        );
        if (!alreadyQueued) {
          items.push({
            id: `checkin-routine-${anchor.id}`,
            orderRank: 3,
            title: anchor.title,
            question: `Τι γίνεται με τη ρουτίνα: «${anchor.title}»;`,
            subtitle: `${anchor.time} · Καθημερινή σταθερά`,
            isCriticalMed: false,
            anchorId: anchor.id,
            photoDataUrl: anchor.photoDataUrl,
          });
        }
      });

    return items
      .filter((item) => !dismissedCheckinIds.includes(item.id))
      .sort((a, b) => a.orderRank - b.orderRank)
      .slice(0, 3);
  }, [profile.medications, profile.recurring_anchors, profile.dailyTasks, todayIso, dismissedCheckinIds]);

  // Apply Energy Level filter to today's pending tasks
  const activeQueue = useMemo<DailyTaskItem[]>(() => {
    const pending = profile.dailyTasks.filter((t) => t.status === 'pending');
    const priorityOrder = profile.priorities;

    const sorted = [...pending].sort((a, b) => {
      if (a.isCritical && !b.isCritical) return -1;
      if (!a.isCritical && b.isCritical) return 1;
      const rankA = a.domain ? priorityOrder.indexOf(a.domain) : 99;
      const rankB = b.domain ? priorityOrder.indexOf(b.domain) : 99;
      return rankA - rankB;
    });

    if (profile.energy_level === 'low') {
      const top3Domains = new Set(priorityOrder.slice(0, 3));
      return sorted
        .filter((t) => t.isCritical || t.anchorId || (t.domain && top3Domains.has(t.domain)))
        .map((t) => ({
          ...t,
          estimatedMinutes: t.isCritical ? t.estimatedMinutes : Math.min(t.estimatedMinutes, 10),
        }));
    }

    return sorted;
  }, [profile.dailyTasks, profile.priorities, profile.energy_level]);

  const parkingLotTasks = useMemo(
    () => profile.dailyTasks.filter((t) => t.status === 'tomorrow'),
    [profile.dailyTasks]
  );

  const handleOrganizeToday = () => {
    const lines = rawTasksInput
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);

    const top3Domains = new Set(profile.priorities.slice(0, 3));

    const newTasks: DailyTaskItem[] = lines.map((line, idx) => {
      const domain = guessDomainFromText(line);
      const isLowEnergyDeferred =
        profile.energy_level === 'low' && !top3Domains.has(domain) && idx >= 2;
      return {
        id: `task-${Date.now()}-${idx}`,
        title: line,
        priority: top3Domains.has(domain) ? 'high' : 'normal',
        domain,
        estimatedMinutes: profile.energy_level === 'low' ? 10 : 20,
        status: isLowEnergyDeferred ? 'tomorrow' : 'pending',
        createdAt: new Date().toISOString(),
      };
    });

    if (newTasks.length > 0) {
      onUpdateProfile({
        dailyTasks: [...profile.dailyTasks, ...newTasks],
      });
      setRawTasksInput('');
    }

    if (checkinsQueue.length > 0) {
      setStage('checkins');
      const first = checkinsQueue[0];
      if (first.photoDataUrl) {
        onSetBuddyReaction('reminder_wave', first.photoDataUrl, first.title);
      }
    } else {
      setCurrentIndex(0);
      setStage('active');
    }
  };

  const handleCheckinReply = (
    item: ProactiveCheckinItem,
    reply: 'done' | 'add' | 'skip'
  ) => {
    // CRITICAL meds can NEVER be skipped
    if (reply === 'skip' && item.isCriticalMed) return;

    setDismissedCheckinIds((prev) => [...prev, item.id]);

    if (reply === 'done') {
      if (item.medicationId) {
        const nextMeds = profile.medications.map((m) =>
          m.id === item.medicationId
            ? {
                ...m,
                takenDates: m.takenDates.includes(todayIso)
                  ? m.takenDates
                  : [...m.takenDates, todayIso],
              }
            : m
        );
        onUpdateProfile({ medications: nextMeds });
        onRecordAchievement(`Πήρα φάρμακο: ${item.title}`, 'med');
      } else {
        onRecordAchievement(item.title, 'checkin');
      }
      onSetBuddyReaction('thumbs_up');
    } else if (reply === 'add') {
      const added: DailyTaskItem = {
        id: `task-checkin-${Date.now()}`,
        title: item.title,
        priority: item.isCriticalMed ? 'CRITICAL' : 'high',
        domain: item.isCriticalMed ? 'health' : item.orderRank === 2 ? 'pet' : 'home',
        timeSlot: item.subtitle,
        estimatedMinutes: item.isCriticalMed ? 5 : 15,
        status: 'pending',
        isCritical: item.isCriticalMed,
        medicationId: item.medicationId,
        anchorId: item.anchorId,
        photoDataUrl: item.photoDataUrl,
        createdAt: new Date().toISOString(),
      };
      onUpdateProfile({
        dailyTasks: [added, ...profile.dailyTasks],
      });
    }

    if (checkinsQueue.length <= 1) {
      setCurrentIndex(0);
      setStage('active');
    }
  };

  const handleApplyEnergy = (level: EnergyLevel) => {
    const top3Domains = new Set(profile.priorities.slice(0, 3));
    const adjusted = profile.dailyTasks.map((t) => {
      if (t.status === 'done' || t.isCritical) return t;
      if (level === 'low') {
        const keepToday = Boolean(t.anchorId || (t.domain && top3Domains.has(t.domain)));
        return {
          ...t,
          status: keepToday ? ('pending' as const) : ('tomorrow' as const),
          estimatedMinutes: Math.min(t.estimatedMinutes, 10),
        };
      }
      return t;
    });
    onUpdateProfile({ energy_level: level, dailyTasks: adjusted });
    if (level === 'low') {
      onSetBuddyReaction('sad_empathetic');
    }
  };

  const currentTask = activeQueue[currentIndex] || activeQueue[0];

  const handleCompleteCurrentTask = () => {
    if (!currentTask) return;
    const nowIso = new Date().toISOString();
    const nextTasks = profile.dailyTasks.map((t) =>
      t.id === currentTask.id ? { ...t, status: 'done' as const, completedAt: nowIso } : t
    );

    let nextMeds = profile.medications;
    if (currentTask.medicationId) {
      nextMeds = profile.medications.map((m) =>
        m.id === currentTask.medicationId
          ? {
              ...m,
              takenDates: m.takenDates.includes(todayIso)
                ? m.takenDates
                : [...m.takenDates, todayIso],
            }
          : m
      );
    }

    onUpdateProfile({ dailyTasks: nextTasks, medications: nextMeds });
    onRecordAchievement(currentTask.title, currentTask.isCritical ? 'med' : 'task');
    onSetBuddyReaction('thumbs_up');
    if (profile.alertVibration && typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(90);
    }
    setCurrentIndex(0);
  };

  const handleSkipCurrentTask = () => {
    if (!currentTask || currentTask.isCritical) return;
    const nextTasks = profile.dailyTasks.map((t) =>
      t.id === currentTask.id ? { ...t, status: 'tomorrow' as const } : t
    );
    onUpdateProfile({ dailyTasks: nextTasks });
    setCurrentIndex(0);
  };

  const handlePullFromParkingLot = (taskId: string) => {
    const nextTasks = profile.dailyTasks.map((t) =>
      t.id === taskId ? { ...t, status: 'pending' as const } : t
    );
    onUpdateProfile({ dailyTasks: nextTasks });
  };

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-5 pt-2 pb-10 space-y-5 text-left">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl sm:text-3xl font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
          {modeMeta.buttons.taskView}
        </h1>
        <div className="flex items-center gap-2">
          {stage !== 'input' && (
            <button
              type="button"
              onClick={() => setStage('input')}
              className="px-3.5 py-2 rounded-full text-xs font-extrabold cursor-pointer min-h-[40px]"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--brand-ink)' }}
            >
              + Προσθήκη
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSchedule}
            className="px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer border min-h-[40px]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            Όλο το πρόγραμμα
          </button>
        </div>
      </div>

      {/* Energy Level Quick Switcher */}
      <div
        className="p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <span className="text-xs font-extrabold" style={{ color: 'var(--text-secondary)' }}>
          Ενέργεια:
        </span>
        <div className="flex gap-1.5">
          {(
            [
              { id: 'low', label: 'Χαμηλή', Icon: BatteryLow },
              { id: 'medium', label: 'Μέτρια', Icon: BatteryMedium },
              { id: 'high', label: 'Υψηλή', Icon: BatteryFull },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = profile.energy_level === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleApplyEnergy(id)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer border"
                style={{
                  backgroundColor: active ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                  borderColor: active ? 'var(--tile-guide-sub)' : 'transparent',
                  color: active ? 'var(--tile-guide-sub)' : 'var(--text-primary)',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* STAGE 1: Input Today's Tasks */}
      {stage === 'input' && (
        <section
          className="p-5 sm:p-6 rounded-[28px] border space-y-4 shadow-sm"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <h2 className="text-lg font-extrabold" style={{ color: 'var(--brand-ink)' }}>
            Τι έχεις να κάνεις σήμερα;
          </h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Γράψε ή πες φωνητικά όσα έχεις στο μυαλό σου. Θα τρέξουμε πρώτα έναν σύντομο έλεγχο για τα κρίσιμα (φάρμακα & ρουτίνες) και μετά θα βλέπεις μόνο <strong>μία</strong> εργασία τη φορά.
          </p>

          <div className="p-4 rounded-2xl space-y-3" style={{ backgroundColor: 'var(--bg-subtle)' }}>
            <textarea
              rows={4}
              value={rawTasksInput}
              onChange={(e) => setRawTasksInput(e.target.value)}
              placeholder="π.χ. Σούπερ μάρκετ, διάβασμα ιστορίας, τηλέφωνο στον γιατρό, πλυντήριο..."
              className="w-full bg-transparent text-base resize-none focus:outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
            <div className="flex justify-end">
              <VoiceRecorderButton
                variant="green-pill"
                label="Πες τα φωνητικά"
                onTranscript={(txt) =>
                  setRawTasksInput((prev) => (prev ? `${prev}, ${txt}` : txt))
                }
                onError={setVoiceError}
              />
            </div>
          </div>

          {voiceError && (
            <p role="alert" className="text-xs font-bold text-red-600">
              {voiceError}
            </p>
          )}

          <button
            type="button"
            onClick={handleOrganizeToday}
            className="w-full min-h-[80px] rounded-3xl text-lg font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-md"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
          >
            <Sparkles className="w-6 h-6" aria-hidden="true" />
            <span>
              {checkinsQueue.length > 0
                ? 'Έλεγχος ημέρας & Οργάνωση'
                : 'Δείξε μου την 1η εργασία τώρα'}
            </span>
          </button>
        </section>
      )}

      {/* STAGE 2: Proactive Check-ins (Max 2-3, STRICT order: 1. CRITICAL Meds, 2. Pets/Kids, 3. Routine) */}
      {stage === 'checkins' && checkinsQueue.length > 0 && (
        <section
          className="p-5 sm:p-6 rounded-[28px] border-2 space-y-4 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: checkinsQueue[0].isCriticalMed ? '#DC2626' : 'var(--accent-primary)',
          }}
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold"
              style={{
                backgroundColor: checkinsQueue[0].isCriticalMed ? '#FEE2E2' : 'var(--tile-lost-bg)',
                color: checkinsQueue[0].isCriticalMed ? '#B91C1C' : 'var(--tile-lost-sub)',
              }}
            >
              {checkinsQueue[0].orderRank === 1 ? (
                <Pill className="w-4 h-4" />
              ) : checkinsQueue[0].orderRank === 2 ? (
                <PawPrint className="w-4 h-4" />
              ) : (
                <Clock className="w-4 h-4" />
              )}
              <span>
                Γρήγορος έλεγχος ({checkinsQueue.length}{' '}
                {checkinsQueue.length === 1 ? 'απομένει' : 'απομένουν'})
              </span>
            </span>
            <ReadAloudButton compact text={checkinsQueue[0].question} label="Άκουσε" />
          </div>

          <div className="flex items-start gap-4">
            {checkinsQueue[0].photoDataUrl && (
              <img
                src={checkinsQueue[0].photoDataUrl}
                alt={checkinsQueue[0].title}
                className="w-24 h-24 rounded-2xl object-cover border shrink-0"
                style={{ borderColor: 'var(--border-hairline)' }}
              />
            )}
            <div className="space-y-1">
              <h2 className="text-xl font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                {checkinsQueue[0].question}
              </h2>
              <p className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {checkinsQueue[0].subtitle}
              </p>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => handleCheckinReply(checkinsQueue[0], 'done')}
              className="w-full min-h-[76px] px-5 rounded-2xl text-base font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              style={{ backgroundColor: 'var(--tile-guide-bg)', color: 'var(--tile-guide-sub)' }}
            >
              <Check className="w-6 h-6" />
              <span>Ναι, το έκανα</span>
            </button>

            <button
              type="button"
              onClick={() => handleCheckinReply(checkinsQueue[0], 'add')}
              className="w-full min-h-[72px] px-5 rounded-2xl text-base font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              <Plus className="w-5 h-5" />
              <span>Όχι ακόμα, βάλ&apos; το</span>
            </button>

            <button
              type="button"
              disabled={checkinsQueue[0].isCriticalMed}
              onClick={() => handleCheckinReply(checkinsQueue[0], 'skip')}
              className="w-full min-h-[56px] px-5 rounded-2xl text-sm font-bold border flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-secondary)',
              }}
            >
              <SkipForward className="w-4 h-4" />
              <span>
                {checkinsQueue[0].isCriticalMed
                  ? 'Τα κρίσιμα φάρμακα δεν παραλείπονται αυτόματα'
                  : 'Όχι σήμερα / Άκυρο'}
              </span>
            </button>
          </div>
        </section>
      )}

      {/* STAGE 3: STRICTLY ONE TASK AT A TIME (tasks[currentIndex]) */}
      {stage === 'active' && (
        <section className="space-y-5" aria-live="polite">
          {currentTask ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span
                  className="px-4 py-1.5 rounded-full text-xs font-extrabold font-mono-tabular"
                  style={{
                    backgroundColor: currentTask.isCritical ? '#FEE2E2' : 'var(--tile-lost-bg)',
                    color: currentTask.isCritical ? '#B91C1C' : 'var(--tile-lost-sub)',
                  }}
                >
                  {currentTask.isCritical
                    ? 'ΚΡΙΣΙΜΟ ΦΑΡΜΑΚΟ'
                    : `ΤΩΡΑ · 1 ΑΠΟ ${activeQueue.length} ΕΡΓΑΣΙΕΣ`}
                </span>
                <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                  ~{currentTask.estimatedMinutes} λεπτά
                </span>
              </div>

              <article
                className="p-6 sm:p-8 rounded-[28px] border-2 space-y-4 shadow-sm"
                style={{
                  backgroundColor: currentTask.isCritical ? '#FEF2F2' : 'var(--bg-surface)',
                  borderColor: currentTask.isCritical ? '#DC2626' : 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                {currentTask.photoDataUrl && (
                  <img
                    src={currentTask.photoDataUrl}
                    alt={currentTask.title}
                    className="w-full max-h-52 object-cover rounded-2xl border"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  />
                )}

                <h2
                  className="text-2xl sm:text-3xl font-extrabold leading-snug font-display"
                  style={{ color: currentTask.isCritical ? '#991B1B' : 'var(--brand-ink)' }}
                >
                  {currentTask.title}
                </h2>

                {currentTask.timeSlot && (
                  <p className="text-sm font-bold" style={{ color: 'var(--text-secondary)' }}>
                    Ώρα / πλαίσιο: {currentTask.timeSlot}
                  </p>
                )}

                {profile.energy_level === 'low' && !currentTask.isCritical && (
                  <p className="text-sm font-semibold" style={{ color: 'var(--tile-guide-sub)' }}>
                    Χαμηλή ενέργεια: κάνε μόνο 5–10 λεπτά από αυτό και θα είναι αρκετό!
                  </p>
                )}

                <div className="pt-1 flex flex-wrap gap-2">
                  <ReadAloudButton
                    compact
                    text={`Τωρινή εργασία: ${currentTask.title}`}
                    autoPlay={profile.autoReadAloud}
                    label="Άκουσε την εργασία"
                  />
                  <button
                    type="button"
                    onClick={() => onBreakDownInStepView(currentTask.title)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--tile-guide-bg)',
                      color: 'var(--tile-guide-sub)',
                    }}
                  >
                    <Footprints className="w-4 h-4" />
                    <span>Σπάσε το σε βήματα</span>
                  </button>
                </div>
              </article>

              {/* Motor-accessible >=80px Primary Done button */}
              <button
                type="button"
                onClick={handleCompleteCurrentTask}
                className="w-full min-h-[84px] rounded-[26px] text-lg sm:text-xl font-extrabold inline-flex items-center justify-center gap-3 cursor-pointer shadow-md"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-text)',
                }}
              >
                <Check className="w-7 h-7" />
                <span>Ολοκλήρωσα / Έτοιμο</span>
              </button>

              {!currentTask.isCritical && (
                <button
                  type="button"
                  onClick={handleSkipCurrentTask}
                  className="w-full min-h-[56px] rounded-2xl border text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>Μεταφορά για αύριο (χωρίς ενοχές)</span>
                </button>
              )}
            </>
          ) : (
            <div
              className="p-6 rounded-[28px] border space-y-4"
              style={{ backgroundColor: 'var(--tile-guide-bg)', borderColor: 'var(--border-hairline)' }}
            >
              <h2 className="text-2xl font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                Έχεις ολοκληρώσει όσα χρειάζονταν τώρα!
              </h2>
              <p className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Μπορείς να ξεκουραστείς ή να προσθέσεις μια νέα εργασία όποτε θέλεις.
              </p>
              <button
                type="button"
                onClick={() => setStage('input')}
                className="w-full min-h-[68px] rounded-2xl font-extrabold text-base cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
              >
                + Πρόσθεσε νέα εργασία
              </button>
            </div>
          )}

          {/* High Energy Bonus: suggest pulling from Parking Lot («Για αύριο») */}
          {profile.energy_level === 'high' && parkingLotTasks.length > 0 && (
            <div
              className="p-5 rounded-[24px] border space-y-3"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <h3 className="text-sm font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                Υψηλή ενέργεια — Μπόνους από το «Για αύριο» (Parking Lot)
              </h3>
              <div className="space-y-2">
                {parkingLotTasks.slice(0, 3).map((pt) => (
                  <div
                    key={pt.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <span className="text-sm font-bold">{pt.title}</span>
                    <button
                      type="button"
                      onClick={() => handlePullFromParkingLot(pt.id)}
                      className="px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer shrink-0"
                      style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                    >
                      Φέρε το σήμερα
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
