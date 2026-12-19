import { useState } from 'react';
import {
  Check,
  RefreshCw,
  RotateCcw,
  Loader2,
  ChevronDown,
  ChevronUp,
  Clock,
  ArrowRight,
  CalendarDays,
  Sparkles,
  UserRound,
  Plus,
  ChevronLeft,
} from 'lucide-react';
import type {
  AccessibilityProfile,
  EnergyLevel,
  MemoryPromptAnswer,
  MemoryPromptsResponse,
  PrioritizeResponse,
  ProactiveMemoryQuestion,
  WeekdayId,
  WeeklyScheduleResponse,
} from '../types/accessibility';
import {
  generateWeeklyScheduleApi,
  prioritizeBrainDumpApi,
  weeklyMemoryPromptsApi,
} from '../utils/apiClient';
import { notifyPriorityOutcome } from '../utils/hfaClient';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import { ReadAloudButton } from './ReadAloudButton';
import { FocusTimerPanel } from './FocusTimerPanel';
import { AacPictogram } from './AacPictogram';

const SAMPLE_BRAIN_DUMP = `Έχω την εργασία στις Βάσεις Δεδομένων για την Πέμπτη και δεν έχω καν ανοίξει το αρχείο με την εκφώνηση, πρέπει να κάνω τη δήλωση μαθημάτων πριν κλείσει η πλατφόρμα αύριο το βράδυ, έχω να στείλω ένα email στη γραμματεία για μια βεβαίωση, πρέπει να πάω σούπερ μάρκετ γιατί δεν έχω φαγητό για αύριο, και νιώθω υπερβολικά κουρασμένος/η από το πρωί.`;

const SAMPLE_WEEKLY_OBLIGATIONS = `Την Τετάρτη έχω εργαστήριο Γενικής Χημείας στις 12:00 και την Παρασκευή πρέπει να παραδώσω ένα μικρό φυλλάδιο ασκήσεων. Επίσης θέλω να πάω σούπερ μάρκετ κάποια στιγμή.`;

const PROFILE_CONTEXT_PRESETS = [
  'Φοιτητής στο Χημικό, 1ο έτος',
  'Μαθητής Γ\' Λυκείου',
  'Εργαζόμενος γραφείου',
];

const WEEKDAYS: Array<{ id: WeekdayId; short: string }> = [
  { id: 'Δευτέρα', short: 'Δευ' },
  { id: 'Τρίτη', short: 'Τρι' },
  { id: 'Τετάρτη', short: 'Τετ' },
  { id: 'Πέμπτη', short: 'Πεμ' },
  { id: 'Παρασκευή', short: 'Παρ' },
  { id: 'Σάββατο', short: 'Σαβ' },
  { id: 'Κυριακή', short: 'Κυρ' },
];

interface LostPriorityViewProps {
  profile: AccessibilityProfile;
  onUpdateProfile: (patch: Partial<AccessibilityProfile>) => void;
  onGuideTask?: (taskText: string) => void;
  onTriggerScreenFlash?: () => void;
  onBackHome: () => void;
}

const ENERGY_OPTIONS: Array<{ id: EnergyLevel; label: string }> = [
  { id: 'low', label: 'Χαμηλή' },
  { id: 'medium', label: 'Μέτρια' },
  { id: 'high', label: 'Καλή' },
];

const TIME_OPTIONS = [
  { minutes: 15, label: '15 λ.' },
  { minutes: 45, label: '45 λ.' },
  { minutes: 120, label: '2 ώρες' },
];

export function LostPriorityView({
  profile,
  onUpdateProfile,
  onGuideTask,
  onTriggerScreenFlash,
}: LostPriorityViewProps) {
  // Top tab: Weekly Schedule (with proactive AI memory prompts) vs Single Priority Now
  const [activeTab, setActiveTab] = useState<'weekly' | 'now'>('weekly');

  // --- Shared energy state ---
  const [energyLevel, setEnergyLevel] = useState<EnergyLevel>('medium');

  // --- Weekly Schedule & Proactive AI Memory Check-in state ---
  const [weeklyStage, setWeeklyStage] = useState<'input' | 'memory-check' | 'schedule'>('input');
  const [selectedDays, setSelectedDays] = useState<WeekdayId[]>(WEEKDAYS.map((d) => d.id));
  const [weeklyObligations, setWeeklyObligations] = useState('');
  const [weeklyLoading, setWeeklyLoading] = useState(false);
  const [loadingMorePrompts, setLoadingMorePrompts] = useState(false);
  const [weeklyError, setWeeklyError] = useState<string | null>(null);

  const [memoryPromptData, setMemoryPromptData] = useState<MemoryPromptsResponse | null>(null);
  const [memoryAnswers, setMemoryAnswers] = useState<
    Record<string, { answer: 'yes' | 'no' | 'already_done'; extraNote: string }>
  >({});
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklyScheduleResponse | null>(null);
  const [focusedDay, setFocusedDay] = useState<string>('ALL');
  const [doneScheduleIds, setDoneScheduleIds] = useState<string[]>([]);

  // --- Single Priority ("Τώρα") state ---
  const [brainDump, setBrainDump] = useState('');
  const [availableMinutes, setAvailableMinutes] = useState<number>(45);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PrioritizeResponse | null>(null);
  const [completedTitles, setCompletedTitles] = useState<string[]>([]);
  const [skippedTitles, setSkippedTitles] = useState<string[]>([]);
  const [showQueue, setShowQueue] = useState(false);

  // =========================================================================
  // Weekly Schedule Handlers
  // =========================================================================
  const toggleWeekday = (dayId: WeekdayId) => {
    setSelectedDays((prev) => {
      if (prev.includes(dayId)) {
        if (prev.length === 1) return prev; // Keep at least 1 day selected
        return prev.filter((d) => d !== dayId);
      }
      const nextSet = new Set([...prev, dayId]);
      return WEEKDAYS.map((w) => w.id).filter((id) => nextSet.has(id));
    });
  };

  const handleRequestMemoryPrompts = async (appendMore = false) => {
    setWeeklyError(null);
    if (appendMore) {
      setLoadingMorePrompts(true);
    } else {
      setWeeklyLoading(true);
    }

    try {
      const existingQuestions = appendMore
        ? (memoryPromptData?.questions || []).map((q) => q.question)
        : [];

      const res = await weeklyMemoryPromptsApi({
        weeklyObligations: weeklyObligations.trim(),
        selectedDays,
        energyLevel,
        previousQuestions: existingQuestions,
        profile,
      });

      if (appendMore && memoryPromptData) {
        const mergedQuestions: ProactiveMemoryQuestion[] = [
          ...memoryPromptData.questions,
          ...res.questions.map((q, idx) => ({
            ...q,
            id: `${q.id || 'q'}-extra-${Date.now()}-${idx}`,
          })),
        ];
        setMemoryPromptData({
          ...memoryPromptData,
          questions: mergedQuestions,
        });
      } else {
        setMemoryPromptData(res);
        setMemoryAnswers({});
        setWeeklyStage('memory-check');
      }
    } catch (err) {
      setWeeklyError(
        err instanceof Error ? err.message : 'Αδυναμία δημιουργίας ερωτήσεων υπενθύμισης.'
      );
    } finally {
      setWeeklyLoading(false);
      setLoadingMorePrompts(false);
    }
  };

  const setPromptAnswer = (
    questionId: string,
    answer: 'yes' | 'no' | 'already_done'
  ) => {
    setMemoryAnswers((prev) => ({
      ...prev,
      [questionId]: {
        answer,
        extraNote: prev[questionId]?.extraNote || '',
      },
    }));
  };

  const setPromptExtraNote = (questionId: string, extraNote: string) => {
    setMemoryAnswers((prev) => ({
      ...prev,
      [questionId]: {
        answer: prev[questionId]?.answer || 'yes',
        extraNote,
      },
    }));
  };

  const handleGenerateWeeklySchedule = async (skipMemoryAnswers = false) => {
    setWeeklyError(null);

    const formattedAnswers: MemoryPromptAnswer[] = skipMemoryAnswers
      ? []
      : (memoryPromptData?.questions || [])
          .filter((q) => Boolean(memoryAnswers[q.id]?.answer))
          .map((q) => ({
            questionId: q.id,
            question: q.question,
            suggestedTaskTitle: q.suggestedTaskTitle,
            answer: memoryAnswers[q.id].answer,
            extraNote: memoryAnswers[q.id].extraNote?.trim() || undefined,
          }));

    const confirmedCount = formattedAnswers.filter((a) => a.answer === 'yes').length;

    if (!weeklyObligations.trim() && confirmedCount === 0) {
      setWeeklyError(
        'Γράψε τουλάχιστον μία υποχρέωση ή επίλεξε «Ναι, βάλε το» σε κάποια από τις ερωτήσεις υπενθύμισης.'
      );
      return;
    }

    setWeeklyLoading(true);
    try {
      const data = await generateWeeklyScheduleApi({
        weeklyObligations: weeklyObligations.trim(),
        selectedDays,
        energyLevel,
        memoryAnswers: formattedAnswers,
        profile,
      });
      setWeeklySchedule(data);
      setFocusedDay('ALL');
      setDoneScheduleIds([]);
      setWeeklyStage('schedule');
    } catch (err) {
      setWeeklyError(
        err instanceof Error ? err.message : 'Αδυναμία εξαγωγής εβδομαδιαίου προγράμματος.'
      );
    } finally {
      setWeeklyLoading(false);
    }
  };

  const handleResetWeekly = () => {
    setWeeklyStage('input');
    setMemoryPromptData(null);
    setMemoryAnswers({});
    setWeeklySchedule(null);
    setFocusedDay('ALL');
    setDoneScheduleIds([]);
    setWeeklyError(null);
  };

  const toggleScheduleItemDone = (itemId: string) => {
    setDoneScheduleIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const confirmedYesCount = Object.values(memoryAnswers).filter((a) => a.answer === 'yes').length;

  const visibleScheduleDays =
    weeklySchedule?.days.filter((d) => focusedDay === 'ALL' || d.day === focusedDay) || [];

  const scheduleReadAloudText = weeklySchedule
    ? `${weeklySchedule.overview} ${visibleScheduleDays
        .map(
          (d) =>
            `${d.day}: ${d.items
              .map((it) => `${it.timeSlot}, ${it.title}. ${it.firstAction}`)
              .join('. ')}`
        )
        .join('. ')}`
    : '';

  // =========================================================================
  // Single Priority ("Τώρα") Handlers
  // =========================================================================
  const runPrioritize = async (opts?: {
    nextEnergy?: EnergyLevel;
    nextMinutes?: number;
    nextCompleted?: string[];
    nextSkipped?: string[];
  }) => {
    if (!brainDump.trim()) {
      setError('Γράψε ή πες ελεύθερα όσα σε απασχολούν — δεν χρειάζεται καμία σειρά.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await prioritizeBrainDumpApi({
        brainDump: brainDump.trim(),
        energyLevel: opts?.nextEnergy ?? energyLevel,
        availableMinutes: opts?.nextMinutes ?? availableMinutes,
        completedTitles: opts?.nextCompleted ?? completedTitles,
        skippedTitles: opts?.nextSkipped ?? skippedTitles,
        profile,
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Αδυναμία οργάνωσης προτεραιοτήτων.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteCurrent = () => {
    if (!result?.topPriority) return;
    notifyPriorityOutcome(true);
    const updated = [...completedTitles, result.topPriority.title];
    setCompletedTitles(updated);
    void runPrioritize({ nextCompleted: updated });
  };

  const handleRequestAlternative = () => {
    if (!result?.topPriority) return;
    notifyPriorityOutcome(false);
    const updated = [...skippedTitles, result.topPriority.title];
    setSkippedTitles(updated);
    void runPrioritize({ nextSkipped: updated });
  };

  const handleEnergyReplan = (nextEnergy: EnergyLevel) => {
    setEnergyLevel(nextEnergy);
    if (result) {
      void runPrioritize({ nextEnergy });
    }
  };

  const handleTimeReplan = (nextMinutes: number) => {
    setAvailableMinutes(nextMinutes);
    if (result) {
      void runPrioritize({ nextMinutes });
    }
  };

  const handleResetNow = () => {
    setResult(null);
    setCompletedTitles([]);
    setSkippedTitles([]);
    setShowQueue(false);
    setError(null);
  };

  return (
    <div className="max-w-xl mx-auto px-5 pt-2 pb-8 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1
          className="text-3xl font-extrabold tracking-tight font-display"
          style={{ color: 'var(--brand-ink)' }}
        >
          Οργάνωση χρόνου
        </h1>

        {activeTab === 'weekly' && weeklyStage !== 'input' && (
          <button
            type="button"
            onClick={handleResetWeekly}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Νέο πρόγραμμα</span>
          </button>
        )}

        {activeTab === 'now' && result && (
          <button
            type="button"
            onClick={handleResetNow}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Νέα καταγραφή</span>
          </button>
        )}
      </div>

      <FocusTimerPanel
        profile={profile}
        onTriggerScreenFlash={onTriggerScreenFlash}
      />

      {/* Mode Switcher Tabs: Weekly Schedule vs Single Priority Now */}
      <div
        role="tablist"
        aria-label="Τρόπος οργάνωσης χρόνου"
        className="grid grid-cols-2 gap-2 p-1.5 rounded-full"
        style={{ backgroundColor: 'var(--bg-subtle)' }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'weekly'}
          onClick={() => setActiveTab('weekly')}
          className="py-2.5 px-3 rounded-full text-xs sm:text-sm font-extrabold font-display inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          style={{
            backgroundColor: activeTab === 'weekly' ? 'var(--bg-surface)' : 'transparent',
            color: activeTab === 'weekly' ? 'var(--brand-ink)' : 'var(--text-secondary)',
            boxShadow: activeTab === 'weekly' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
          }}
        >
          <CalendarDays className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Εβδομαδιαίο Πρόγραμμα</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'now'}
          onClick={() => setActiveTab('now')}
          className="py-2.5 px-3 rounded-full text-xs sm:text-sm font-extrabold font-display inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          style={{
            backgroundColor: activeTab === 'now' ? 'var(--bg-surface)' : 'transparent',
            color: activeTab === 'now' ? 'var(--brand-ink)' : 'var(--text-secondary)',
            boxShadow: activeTab === 'now' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
          }}
        >
          <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>1 Προτεραιότητα τώρα</span>
        </button>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: WEEKLY SCHEDULE + PROACTIVE AI MEMORY PROMPTS              */}
      {/* ================================================================= */}
      {activeTab === 'weekly' && (
        <>
          {/* STAGE 1: Profile + Days + Obligations Input */}
          {weeklyStage === 'input' && (
            <section
              className="p-5 sm:p-6 rounded-[28px] border space-y-5 shadow-sm"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {/* User Profile Context Card */}
              <div
                className="p-4 rounded-[22px] space-y-2.5 border"
                style={{
                  backgroundColor: 'var(--tile-guide-bg)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center gap-2">
                  <UserRound
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--tile-guide-sub)' }}
                    aria-hidden="true"
                  />
                  <label
                    htmlFor="user-profile-context-input"
                    className="text-sm font-extrabold font-display"
                    style={{ color: 'var(--brand-ink)' }}
                  >
                    Το προφίλ σου (για έξυπνες υπενθυμίσεις)
                  </label>
                </div>

                <input
                  id="user-profile-context-input"
                  type="text"
                  value={profile.userContext || ''}
                  onChange={(e) => onUpdateProfile({ userContext: e.target.value })}
                  placeholder="π.χ. Φοιτητής στο Χημικό, 1ο έτος · ή Εργαζόμενος"
                  className="w-full px-4 py-2.5 rounded-full text-sm focus:outline-none border"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />

                <div className="flex flex-wrap gap-1.5">
                  {PROFILE_CONTEXT_PRESETS.map((preset) => {
                    const active = (profile.userContext || '').trim() === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onUpdateProfile({ userContext: preset })}
                        aria-pressed={active}
                        className="px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--tile-guide-sub)' : 'var(--bg-surface)',
                          color: active ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Days of the Week Selector */}
              <div className="space-y-2">
                <div
                  className="text-sm font-bold font-display"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Ημέρες της εβδομάδας
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {WEEKDAYS.map((day) => {
                    const active = selectedDays.includes(day.id);
                    return (
                      <button
                        key={day.id}
                        type="button"
                        onClick={() => toggleWeekday(day.id)}
                        aria-pressed={active}
                        aria-label={day.id}
                        className="py-2 rounded-full text-xs font-extrabold cursor-pointer min-h-[40px] transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--tile-lost-bg)' : 'var(--bg-subtle)',
                          color: active ? 'var(--brand-ink)' : 'var(--text-muted)',
                          border: active
                            ? '2px solid var(--accent-primary)'
                            : '2px solid transparent',
                        }}
                      >
                        {day.short}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Weekly Obligations Box */}
              <div
                className="p-4 rounded-[22px] space-y-3"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <label htmlFor="weekly-obligations-textarea" className="sr-only">
                  Οι υποχρεώσεις σου για αυτή την εβδομάδα
                </label>
                <textarea
                  id="weekly-obligations-textarea"
                  rows={4}
                  value={weeklyObligations}
                  onChange={(e) => setWeeklyObligations(e.target.value)}
                  placeholder="Γράψε ή πες όσες υποχρεώσεις θυμάσαι για την εβδομάδα... Μην αγχώνεσαι αν ξεχάσεις κάτι — θα σε ρωτήσω εγώ στο επόμενο βήμα."
                  className="w-full bg-transparent text-base resize-y focus:outline-none placeholder:opacity-70"
                  style={{ color: 'var(--text-primary)' }}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateProfile({ userContext: 'Φοιτητής στο Χημικό, 1ο έτος' });
                      setWeeklyObligations(SAMPLE_WEEKLY_OBLIGATIONS);
                      setWeeklyError(null);
                    }}
                    className="px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--tile-todo-bg)',
                      color: 'var(--tile-todo-sub)',
                    }}
                  >
                    Παράδειγμα (1ο έτος Χημικού)
                  </button>

                  <VoiceRecorderButton
                    variant="green-pill"
                    label="Πες το δυνατά"
                    onTranscript={(txt) =>
                      setWeeklyObligations((prev) => (prev ? `${prev} ${txt}` : txt))
                    }
                    onError={setWeeklyError}
                  />
                </div>
              </div>

              {/* Energy Level */}
              <div className="space-y-2">
                <div
                  className="text-sm font-bold font-display"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Ενέργεια αυτή την εβδομάδα
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {ENERGY_OPTIONS.map((opt) => {
                    const active = energyLevel === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setEnergyLevel(opt.id)}
                        aria-pressed={active}
                        className="py-2.5 px-3 rounded-full text-sm font-bold cursor-pointer min-h-[44px] transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--tile-lost-bg)' : 'var(--bg-subtle)',
                          color: active ? 'var(--tile-lost-sub)' : 'var(--text-secondary)',
                          border: active
                            ? '2px solid var(--tile-lost-sub)'
                            : '2px solid transparent',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {weeklyError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-2xl border text-sm"
                  style={{
                    backgroundColor: 'var(--status-alert-bg)',
                    borderColor: 'var(--status-alert)',
                    color: 'var(--status-alert)',
                  }}
                >
                  {weeklyError}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => void handleRequestMemoryPrompts(false)}
                  disabled={weeklyLoading}
                  className="w-full py-3.5 px-6 rounded-full text-base font-extrabold font-display inline-flex items-center justify-center gap-2 cursor-pointer min-h-[54px] disabled:opacity-60 transition-transform active:scale-[0.99]"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-text)',
                  }}
                >
                  {weeklyLoading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                      <span>Ετοιμάζω ερωτήσεις υπενθύμισης...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5" aria-hidden="true" />
                      <span>Έλεγχος μήπως ξέχασα κάτι</span>
                    </>
                  )}
                </button>

                {weeklyObligations.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleGenerateWeeklySchedule(true)}
                    disabled={weeklyLoading}
                    className="w-full py-2.5 px-5 rounded-full text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--brand-ink)',
                    }}
                  >
                    Παράλειψη ερωτήσεων — φτιάξε το πρόγραμμα αμέσως
                  </button>
                )}
              </div>
            </section>
          )}

          {/* STAGE 2: Proactive AI Memory-Jogging Questions */}
          {weeklyStage === 'memory-check' && memoryPromptData && (
            <section className="space-y-4" aria-live="polite">
              <div
                className="p-5 rounded-[26px] border space-y-3 shadow-sm"
                style={{
                  backgroundColor: 'var(--tile-lost-bg)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--brand-ink)',
                    }}
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{memoryPromptData.detectedProfileSummary}</span>
                  </span>

                  <ReadAloudButton
                    compact
                    label="Ανάγνωση ερωτήσεων"
                    text={`${memoryPromptData.greeting} ${memoryPromptData.questions
                      .map((q, idx) => `Ερώτηση ${idx + 1}: ${q.question}`)
                      .join(' ')}`}
                  />
                </div>

                <h2
                  className="text-lg sm:text-xl font-extrabold font-display leading-snug"
                  style={{ color: 'var(--brand-ink)' }}
                >
                  {memoryPromptData.greeting}
                </h2>
                <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                  Πάτησε «Ναι, βάλε το» σε ό,τι θυμήθηκες για να μπει αυτόματα στο εβδομαδιαίο σου
                  πρόγραμμα.
                </p>
              </div>

              {/* Proactive Question Cards */}
              <div className="space-y-3">
                {memoryPromptData.questions.map((q) => {
                  const current = memoryAnswers[q.id];
                  const chosen = current?.answer;

                  return (
                    <article
                      key={q.id}
                      className="p-4 sm:p-5 rounded-[24px] border-2 space-y-3 shadow-sm transition-colors"
                      style={{
                        backgroundColor:
                          chosen === 'yes' ? 'var(--tile-guide-bg)' : 'var(--bg-surface)',
                        borderColor:
                          chosen === 'yes' ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold"
                          style={{
                            backgroundColor: 'var(--tile-study-bg)',
                            color: 'var(--tile-study-sub)',
                          }}
                        >
                          {q.category}
                        </span>
                        <span
                          className="text-[11px] font-bold font-mono-tabular"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {q.suggestedDay ? `${q.suggestedDay} · ` : ''}~{q.estimatedMinutes} λ.
                        </span>
                      </div>

                      <div className="space-y-1">
                        <h3
                          className="text-base font-extrabold font-display leading-snug"
                          style={{ color: 'var(--brand-ink)' }}
                        >
                          {q.question}
                        </h3>
                        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          {q.whySuggested}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => setPromptAnswer(q.id, 'yes')}
                          aria-pressed={chosen === 'yes'}
                          className="py-2.5 px-2 rounded-full text-xs font-extrabold cursor-pointer transition-colors"
                          style={{
                            backgroundColor:
                              chosen === 'yes' ? 'var(--tile-guide-sub)' : 'var(--bg-subtle)',
                            color: chosen === 'yes' ? '#ffffff' : 'var(--brand-ink)',
                          }}
                        >
                          Ναι, βάλε το
                        </button>
                        <button
                          type="button"
                          onClick={() => setPromptAnswer(q.id, 'no')}
                          aria-pressed={chosen === 'no'}
                          className="py-2.5 px-2 rounded-full text-xs font-bold cursor-pointer transition-colors"
                          style={{
                            backgroundColor:
                              chosen === 'no' ? 'var(--accent-primary)' : 'var(--bg-subtle)',
                            color: chosen === 'no' ? 'var(--accent-text)' : 'var(--text-secondary)',
                          }}
                        >
                          Όχι
                        </button>
                        <button
                          type="button"
                          onClick={() => setPromptAnswer(q.id, 'already_done')}
                          aria-pressed={chosen === 'already_done'}
                          className="py-2.5 px-2 rounded-full text-xs font-bold cursor-pointer transition-colors"
                          style={{
                            backgroundColor:
                              chosen === 'already_done'
                                ? 'var(--tile-study-sub)'
                                : 'var(--bg-subtle)',
                            color:
                              chosen === 'already_done' ? '#ffffff' : 'var(--text-secondary)',
                          }}
                        >
                          Ήδη έγινε
                        </button>
                      </div>

                      {chosen === 'yes' && (
                        <div className="pt-1">
                          <label htmlFor={`note-${q.id}`} className="sr-only">
                            Προαιρετική λεπτομέρεια ή ημέρα για {q.suggestedTaskTitle}
                          </label>
                          <input
                            id={`note-${q.id}`}
                            type="text"
                            value={current?.extraNote || ''}
                            onChange={(e) => setPromptExtraNote(q.id, e.target.value)}
                            placeholder={`Προαιρετική σημείωση (π.χ. «${q.suggestedDay || 'Πέμπτη'} απόγευμα»)`}
                            className="w-full px-3.5 py-2 rounded-full text-xs border focus:outline-none"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--tile-guide-sub)',
                              color: 'var(--text-primary)',
                            }}
                          />
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>

              {weeklyError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-2xl border text-sm"
                  style={{
                    backgroundColor: 'var(--status-alert-bg)',
                    borderColor: 'var(--status-alert)',
                    color: 'var(--status-alert)',
                  }}
                >
                  {weeklyError}
                </div>
              )}

              {/* Actions for Stage 2 */}
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void handleGenerateWeeklySchedule(false)}
                  disabled={weeklyLoading}
                  className="w-full py-4 px-6 rounded-full text-base font-extrabold font-display inline-flex items-center justify-center gap-2 cursor-pointer min-h-[54px] disabled:opacity-60 shadow-sm"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-text)',
                  }}
                >
                  {weeklyLoading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                      <span>Φτιάχνω το εβδομαδιαίο πρόγραμμα...</span>
                    </>
                  ) : (
                    <>
                      <CalendarDays className="w-5 h-5" aria-hidden="true" />
                      <span>
                        {confirmedYesCount > 0
                          ? `Εξαγωγή Προγράμματος (+${confirmedYesCount} υπενθυμίσεις)`
                          : 'Εξαγωγή Εβδομαδιαίου Προγράμματος'}
                      </span>
                    </>
                  )}
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setWeeklyStage('input')}
                    disabled={weeklyLoading}
                    className="py-2.5 px-3 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Πίσω</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleRequestMemoryPrompts(true)}
                    disabled={loadingMorePrompts || weeklyLoading}
                    className="py-2.5 px-3 rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--tile-todo-bg)',
                      color: 'var(--tile-todo-sub)',
                    }}
                  >
                    {loadingMorePrompts ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Κι άλλες ερωτήσεις</span>
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* STAGE 3: Extracted Day-by-Day Weekly Schedule */}
          {weeklyStage === 'schedule' && weeklySchedule && (
            <section className="space-y-4" aria-live="polite">
              {/* Calm Overview Card */}
              <div
                className="p-5 rounded-[26px] border space-y-3 shadow-sm"
                style={{
                  backgroundColor: 'var(--tile-lost-bg)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--brand-ink)',
                    }}
                  >
                    Το πρόγραμμα της εβδομάδας
                  </span>
                  <ReadAloudButton compact label="Ανάγνωση" text={scheduleReadAloudText} />
                </div>

                <p className="text-base font-bold leading-snug" style={{ color: 'var(--brand-ink)' }}>
                  {weeklySchedule.overview}
                </p>
                <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                  {weeklySchedule.gentleTip}
                </p>
              </div>

              {/* Focus Filter: All Days or 1 Day at a Time */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setFocusedDay('ALL')}
                  aria-pressed={focusedDay === 'ALL'}
                  className="px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer"
                  style={{
                    backgroundColor:
                      focusedDay === 'ALL' ? 'var(--accent-primary)' : 'var(--bg-subtle)',
                    color: focusedDay === 'ALL' ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  Όλες οι ημέρες
                </button>
                {weeklySchedule.days.map((d) => {
                  const active = focusedDay === d.day;
                  return (
                    <button
                      key={d.day}
                      type="button"
                      onClick={() => setFocusedDay(d.day)}
                      aria-pressed={active}
                      className="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                        color: active ? 'var(--tile-guide-sub)' : 'var(--text-secondary)',
                        border: active
                          ? '1.5px solid var(--tile-guide-sub)'
                          : '1.5px solid transparent',
                      }}
                    >
                      {d.day}
                    </button>
                  );
                })}
              </div>

              {/* Day Cards */}
              <div className="space-y-3.5">
                {visibleScheduleDays.map((dayPlan) => (
                  <article
                    key={dayPlan.day}
                    className="p-5 rounded-[26px] border space-y-3.5 shadow-sm"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2
                        className="text-lg font-extrabold font-display"
                        style={{ color: 'var(--brand-ink)' }}
                      >
                        {dayPlan.day}
                      </h2>
                      <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                        {dayPlan.focusNote}
                      </span>
                    </div>

                    {dayPlan.items.length === 0 ? (
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        Ελεύθερη ημέρα για ξεκούραση.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {dayPlan.items.map((item) => {
                          const isDone = doneScheduleIds.includes(item.id);
                          return (
                            <div
                              key={item.id}
                              className="p-3.5 rounded-[20px] space-y-2 transition-opacity"
                              style={{
                                backgroundColor: item.fromMemoryCheck
                                  ? 'var(--tile-guide-bg)'
                                  : 'var(--bg-subtle)',
                                opacity: isDone ? 0.6 : 1,
                              }}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => toggleScheduleItemDone(item.id)}
                                  aria-pressed={isDone}
                                  className="flex items-start gap-2.5 text-left cursor-pointer"
                                >
                                  <span
                                    aria-hidden="true"
                                    className="mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0"
                                    style={{
                                      backgroundColor: isDone
                                        ? 'var(--tile-guide-sub)'
                                        : 'var(--bg-surface)',
                                      borderColor: isDone
                                        ? 'var(--tile-guide-sub)'
                                        : 'var(--border-strong)',
                                      color: '#ffffff',
                                    }}
                                  >
                                    {isDone && <Check className="w-3 h-3" strokeWidth={3} />}
                                  </span>
                                  <span
                                    className={`text-sm sm:text-base font-extrabold font-display leading-snug ${
                                      isDone ? 'line-through' : ''
                                    }`}
                                    style={{ color: 'var(--brand-ink)' }}
                                  >
                                    {item.title}
                                  </span>
                                </button>

                                <span
                                  className="px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 font-mono-tabular"
                                  style={{
                                    backgroundColor: 'var(--bg-surface)',
                                    color: 'var(--text-secondary)',
                                  }}
                                >
                                  {item.timeSlot} · ~{item.estimatedMinutes} λ.
                                </span>
                              </div>

                              <p
                                className="text-xs sm:text-sm pl-7 leading-snug"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                <strong style={{ color: 'var(--text-primary)' }}>Πρώτη κίνηση:</strong>{' '}
                                {item.firstAction}
                              </p>

                              <div className="flex flex-wrap items-center justify-between gap-2 pl-7 pt-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className="px-2.5 py-0.5 rounded-full text-[10px] font-bold"
                                    style={{
                                      backgroundColor: 'var(--bg-surface)',
                                      color: 'var(--text-muted)',
                                    }}
                                  >
                                    {item.category}
                                  </span>
                                  {item.fromMemoryCheck && (
                                    <span
                                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold"
                                      style={{
                                        backgroundColor: 'var(--tile-guide-sub)',
                                        color: '#ffffff',
                                      }}
                                    >
                                      <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                                      <span>Υπενθύμιση AI</span>
                                    </span>
                                  )}
                                </div>

                                {onGuideTask && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onGuideTask(
                                        `${item.title}. Πρώτο βήμα: ${item.firstAction}`
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold cursor-pointer"
                                    style={{
                                      backgroundColor: 'var(--bg-surface)',
                                      color: 'var(--brand-ink)',
                                    }}
                                  >
                                    <span>Σπάσε το σε βήματα</span>
                                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </article>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setWeeklyStage('memory-check')}
                  className="py-3 px-4 rounded-full text-xs sm:text-sm font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--brand-ink)',
                  }}
                >
                  ← Επιστροφή στις ερωτήσεις μνήμης
                </button>
                <button
                  type="button"
                  onClick={handleResetWeekly}
                  className="py-3 px-4 rounded-full text-xs sm:text-sm font-extrabold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--tile-todo-bg)',
                    color: 'var(--tile-todo-sub)',
                  }}
                >
                  Νέο εβδομαδιαίο πρόγραμμα
                </button>
              </div>
            </section>
          )}
        </>
      )}

      {/* ================================================================= */}
      {/* TAB 2: SINGLE PRIORITY NOW (EXISTING BRAIN-DUMP FLOW PRESERVED)   */}
      {/* ================================================================= */}
      {activeTab === 'now' && (
        <>
          {/* Stage 1: Brain Dump Card in mitos style */}
          {!result && (
            <section
              className="p-5 sm:p-6 rounded-[28px] border space-y-5 shadow-sm"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div
                className="p-4 rounded-[22px] space-y-3"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <label htmlFor="brain-dump-textarea" className="sr-only">
                  Όλα όσα έχεις στο μυαλό σου
                </label>
                <textarea
                  id="brain-dump-textarea"
                  rows={5}
                  value={brainDump}
                  onChange={(e) => setBrainDump(e.target.value)}
                  placeholder="Άδειασε εδώ όσα έχεις στο μυαλό σου χωρίς σειρά... θα διαλέξουμε μόνο ένα πράγμα για τώρα."
                  className="w-full bg-transparent text-base resize-y focus:outline-none placeholder:opacity-70"
                  style={{ color: 'var(--text-primary)' }}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBrainDump(SAMPLE_BRAIN_DUMP);
                      setEnergyLevel('low');
                      setAvailableMinutes(45);
                      setError(null);
                    }}
                    className="px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--tile-todo-bg)',
                      color: 'var(--tile-todo-sub)',
                    }}
                  >
                    Δοκίμασε παράδειγμα
                  </button>

                  <VoiceRecorderButton
                    variant="green-pill"
                    label="Πες το δυνατά"
                    onTranscript={(txt) =>
                      setBrainDump((prev) => (prev ? `${prev} ${txt}` : txt))
                    }
                    onError={setError}
                  />
                </div>
              </div>

              {/* Energy Pills */}
              <div className="space-y-2">
                <div
                  className="text-sm font-bold font-display"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Επίπεδο ενέργειας
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {ENERGY_OPTIONS.map((opt) => {
                    const active = energyLevel === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setEnergyLevel(opt.id)}
                        aria-pressed={active}
                        className="py-2.5 px-3 rounded-full text-sm font-bold cursor-pointer min-h-[44px] transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--tile-lost-bg)' : 'var(--bg-subtle)',
                          color: active ? 'var(--tile-lost-sub)' : 'var(--text-secondary)',
                          border: active
                            ? '2px solid var(--tile-lost-sub)'
                            : '2px solid transparent',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time Pills */}
              <div className="space-y-2">
                <div
                  className="text-sm font-bold font-display"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Διαθέσιμος χρόνος
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {TIME_OPTIONS.map((opt) => {
                    const active = availableMinutes === opt.minutes;
                    return (
                      <button
                        key={opt.minutes}
                        type="button"
                        onClick={() => setAvailableMinutes(opt.minutes)}
                        aria-pressed={active}
                        className="py-2.5 px-3 rounded-full text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px] tabular-nums transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--tile-study-bg)' : 'var(--bg-subtle)',
                          color: active ? 'var(--tile-study-sub)' : 'var(--text-secondary)',
                          border: active
                            ? '2px solid var(--tile-study-sub)'
                            : '2px solid transparent',
                        }}
                      >
                        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3.5 rounded-2xl border text-sm"
                  style={{
                    backgroundColor: 'var(--status-alert-bg)',
                    borderColor: 'var(--status-alert)',
                    color: 'var(--status-alert)',
                  }}
                >
                  {error}
                </div>
              )}

              <button
                type="button"
                onClick={() => runPrioritize()}
                disabled={loading}
                className="w-full py-3.5 px-6 rounded-full text-base font-extrabold font-display inline-flex items-center justify-center gap-2 cursor-pointer min-h-[54px] disabled:opacity-60 transition-transform active:scale-[0.99]"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-text)',
                }}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                    <span>Τακτοποιώ τις σκέψεις σου...</span>
                  </>
                ) : (
                  <span>Βρες τη μία προτεραιότητα</span>
                )}
              </button>
            </section>
          )}

          {/* Stage 2: Single Recommended Priority */}
          {result && (
            <section className="space-y-5" aria-live="polite">
              <p className="text-sm text-center" style={{ color: 'var(--text-secondary)' }}>
                {result.acknowledgement}
              </p>

              {/* Compact quick recalibration row */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                {ENERGY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleEnergyReplan(opt.id)}
                    disabled={loading}
                    className="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                    style={{
                      backgroundColor:
                        energyLevel === opt.id ? 'var(--tile-lost-bg)' : 'var(--bg-surface)',
                      color:
                        energyLevel === opt.id ? 'var(--tile-lost-sub)' : 'var(--text-muted)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
                <span aria-hidden="true" style={{ color: 'var(--border-strong)' }}>
                  ·
                </span>
                {TIME_OPTIONS.map((opt) => (
                  <button
                    key={opt.minutes}
                    type="button"
                    onClick={() => handleTimeReplan(opt.minutes)}
                    disabled={loading}
                    className="px-3 py-1.5 rounded-full text-xs font-bold tabular-nums cursor-pointer"
                    style={{
                      backgroundColor:
                        availableMinutes === opt.minutes
                          ? 'var(--tile-study-bg)'
                          : 'var(--bg-surface)',
                      color:
                        availableMinutes === opt.minutes
                          ? 'var(--tile-study-sub)'
                          : 'var(--text-muted)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Focal Single-Priority Card */}
              <article
                className="p-6 sm:p-8 rounded-[28px] space-y-5 adaptive-prose shadow-sm"
                style={{
                  backgroundColor: 'var(--tile-lost-bg)',
                  color: 'var(--text-primary)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--brand-ink)',
                    }}
                  >
                    Μία προτεραιότητα τώρα
                  </span>
                  <span
                    className="text-xs font-bold font-mono-tabular"
                    style={{ color: 'var(--tile-lost-sub)' }}
                  >
                    ~{result.topPriority.estimatedMinutes} λ. · {result.topPriority.urgency}
                  </span>
                </div>

                <div className="flex items-start gap-4">
                  {(profile.aacSymbolSet || 'arasaac') !== 'off' && (
                    <AacPictogram
                      text={`${result.topPriority.title} ${result.topPriority.firstAction}`}
                      symbolSet={profile.aacSymbolSet || 'arasaac'}
                      theme={profile.visualTheme}
                      localOnlyMode={profile.localOnlyMode}
                      fallbackSlug="clock"
                      fallbackQuery="ξεκινώ"
                      size="md"
                      showLabel
                    />
                  )}
                  <h2
                    className="text-2xl sm:text-[26px] font-extrabold leading-snug font-display flex-1"
                    style={{ color: 'var(--brand-ink)' }}
                  >
                    {result.topPriority.title}
                  </h2>
                </div>

                <p className="text-base" style={{ color: 'var(--text-secondary)' }}>
                  {result.topPriority.whyNow}
                </p>

                <div
                  className="p-4 rounded-[20px] space-y-1"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  <div
                    className="text-xs font-extrabold uppercase tracking-wide"
                    style={{ color: 'var(--tile-guide-sub)' }}
                  >
                    Πρώτη μικρή κίνηση
                  </div>
                  <p className="text-base font-semibold">{result.topPriority.firstAction}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <ReadAloudButton
                    compact
                    text={`Η επόμενη προτεραιότητα είναι: ${result.topPriority.title}. ${result.topPriority.whyNow} Πρώτη κίνηση: ${result.topPriority.firstAction}`}
                    autoPlay={profile.autoReadAloud}
                    label="Ανάγνωση"
                  />
                  {onGuideTask && (
                    <button
                      type="button"
                      onClick={() =>
                        onGuideTask(
                          `${result.topPriority.title}. Πρώτο βήμα: ${result.topPriority.firstAction}`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-bold cursor-pointer min-h-[40px]"
                      style={{
                        backgroundColor: 'var(--tile-guide-bg)',
                        color: 'var(--tile-guide-sub)',
                      }}
                    >
                      <span>Σπάσε το σε βήματα</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {error && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-2xl border text-sm"
                    style={{
                      backgroundColor: 'var(--status-alert-bg)',
                      borderColor: 'var(--status-alert)',
                      color: 'var(--status-alert)',
                    }}
                  >
                    {error}
                  </div>
                )}
              </article>

              {/* Primary Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleCompleteCurrent}
                  disabled={loading}
                  className="py-3.5 px-5 rounded-full text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer min-h-[50px] disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-text)',
                  }}
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Check className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>Ολοκληρώθηκε — επόμενο</span>
                </button>

                <button
                  type="button"
                  onClick={handleRequestAlternative}
                  disabled={loading}
                  className="py-3.5 px-5 rounded-full border text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer min-h-[50px] disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  <span>Πρότεινε κάτι άλλο</span>
                </button>
              </div>

              {/* Optional hidden queue */}
              {result.queuedItems && result.queuedItems.length > 0 && (
                <div className="space-y-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowQueue((v) => !v)}
                    aria-expanded={showQueue}
                    className="w-full py-2.5 px-4 rounded-full text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {showQueue ? (
                      <ChevronUp className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>
                      {showQueue
                        ? 'Απόκρυψη υπόλοιπων'
                        : `Τα υπόλοιπα ${result.queuedItems.length} φυλάσσονται με ασφάλεια`}
                    </span>
                  </button>

                  {showQueue && (
                    <div
                      className="rounded-[24px] border divide-y overflow-hidden"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      {result.queuedItems.map((item) => (
                        <div
                          key={item.id}
                          className="p-4 flex items-center justify-between gap-3"
                          style={{ borderColor: 'var(--border-hairline)' }}
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-sm">{item.title}</div>
                            <div
                              className="text-xs mt-0.5"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {item.firstAction}
                            </div>
                          </div>
                          <span
                            className="text-xs font-mono-tabular shrink-0"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            ~{item.estimatedMinutes}λ
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
