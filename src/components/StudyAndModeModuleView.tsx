import { useEffect, useRef, useState } from 'react';
import {
  Clock,
  FileText,
  Layers,
  Brain,
  CheckSquare,
  Calculator,
  Play,
  Pause,
  RotateCcw,
  Upload,
  ChevronLeft,
  ChevronRight,
  Star,
  Sparkles,
  Check,
  Loader2,
  HelpCircle,
  Heart,
  Coffee,
  Users,
  Volume2,
  VolumeX,
  Wind,
  Plus,
  Trash2,
  Grid3X3,
} from 'lucide-react';
import type {
  AccessibilityProfile,
  ActiveRecallEvaluation,
  AdaptiveCard,
  BuddyReaction,
  StudyQuizResponse,
  StudySolverResponse,
  TrackedHabitItem,
} from '../types/accessibility';
import { MITOS_MODES, getTodayIsoDate } from '../utils/mitosModes';
import {
  AMBIENT_NOISE_OPTIONS,
  getAmbientNoiseState,
  setAmbientNoiseVolume,
  startAmbientNoise,
  stopAmbientNoise,
  subscribeAmbientNoise,
  type AmbientNoiseType,
} from '../utils/ambientNoise';
import {
  createAdaptiveCardsApi,
  evaluateActiveRecallApi,
  generateStudyQuizApi,
  solveStudyProblemApi,
} from '../utils/apiClient';
import { fileToEncodedMedia, type EncodedMedia } from '../utils/mediaHelpers';
import { notifyStudyCardAction, notifyStudyCompleted } from '../utils/hfaClient';
import { playGentleChime, triggerVibration } from '../utils/sensoryAlerts';
import { ReadAloudButton } from './ReadAloudButton';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import { AacPictogram } from './AacPictogram';

interface StudyAndModeModuleViewProps {
  profile: AccessibilityProfile;
  onUpdateProfile: (patch: Partial<AccessibilityProfile>) => void;
  onRecordAchievement: (label: string, kind: 'study' | 'task' | 'anchor') => void;
  onSetBuddyReaction: (reaction: BuddyReaction) => void;
  onTriggerScreenFlash: () => void;
  onBackHome: () => void;
}

type StudyTab = 'timer' | 'notes' | 'cards' | 'recall' | 'quiz' | 'solver';

const DEFAULT_SAMPLE_NOTES = `Η φωτοσύνθεση είναι η διαδικασία με την οποία τα φυτά παράγουν την τροφή τους χρησιμοποιώντας το φως του ήλιου, το νερό και το διοξείδιο του άνθρακα.
Κατά τη φωτοσύνθεση τα φυτά απελευθερώνουν οξυγόνο στον αέρα.
Η χλωροφύλλη στα φύλλα απορροφά την ηλιακή ενέργεια.`;

const DEFAULT_STUDY_CARDS: AdaptiveCard[] = [
  {
    id: 'sample-card-1',
    heading: 'Τι είναι η φωτοσύνθεση;',
    body: 'Είναι η διαδικασία με την οποία τα φυτά φτιάχνουν την τροφή τους με φως, νερό και διοξείδιο του άνθρακα.',
    bulletPoints: ['Χρειάζεται ήλιο & νερό', 'Γίνεται στα πράσινα φύλλα', 'Παράγει οξυγόνο'],
    keyConcepts: ['φωτοσύνθεση', 'οξυγόνο', 'χλωροφύλλη'],
    glossary: [{ term: 'Χλωροφύλλη', explanation: 'Η πράσινη ουσία των φύλλων που κρατάει το φως του ήλιου.' }],
    originalExcerpt: 'Η φωτοσύνθεση είναι η διαδικασία με την οποία τα φυτά παράγουν την τροφή τους.',
  },
  {
    id: 'sample-card-2',
    heading: 'Τι απελευθερώνουν τα φυτά;',
    body: 'Κατά τη φωτοσύνθεση τα φυτά δίνουν καθαρό οξυγόνο στην ατμόσφαιρα.',
    bulletPoints: ['Απορροφούν διοξείδιο του άνθρακα', 'Εκλύουν οξυγόνο'],
    keyConcepts: ['οξυγόνο', 'ατμόσφαιρα'],
    glossary: [],
    originalExcerpt: 'Κατά τη φωτοσύνθεση τα φυτά απελευθερώνουν οξυγόνο στον αέρα.',
  },
];

/* -------------------------------------------------------------------------- */
/* Non-Study Mode Modules (Elderly, Workers, Parents, General)                */
/* -------------------------------------------------------------------------- */

const ELDERLY_CROSSWORD_CLUES = [
  { id: 'cw1', clue: '1. Οριζόντια: Το φωτεινό αστέρι της ημέρας (5 γράμματα)', answer: 'ΗΛΙΟΣ', hint: 'Η _ Ι _ Σ' },
  { id: 'cw2', clue: '2. Οριζόντια: Πρωινό ζεστό ρόφημα (5 γράμματα)', answer: 'ΚΑΦΕΣ', hint: 'Κ _ Φ _ Σ' },
  { id: 'cw3', clue: '3. Κάθετα: Το δέντρο της ειρήνης και του λαδιού (4 γράμματα)', answer: 'ΕΛΙΑ', hint: 'Ε _ _ Α' },
  { id: 'cw4', clue: '4. Κάθετα: Μεγάλο μπλε νερό για κολύμπι (7 γράμματα)', answer: 'ΘΑΛΑΣΣΑ', hint: 'Θ _ Λ _ Σ Σ Α' },
];

const ELDERLY_GENTLE_QUIZ = [
  {
    id: 'eq1',
    question: 'Ποια εποχή του χρόνου ανθίζουν περισσότερο τα λουλούδια;',
    options: ['Άνοιξη', 'Χειμώνας', 'Φθινόπωρο'],
    correct: 'Άνοιξη',
    note: 'Την Άνοιξη μεγαλώνει η μέρα και γεμίζουν τα δέντρα άνθη!',
  },
  {
    id: 'eq2',
    question: 'Συμπληρώστε τη γνωστή ελληνική παροιμία: «Κάλλιο πέντε και στο χέρι, παρά δέκα και...»',
    options: ['καρτέρει', 'φεύγει', 'τρέχει'],
    correct: 'καρτέρει',
    note: 'Μία από τις πιο αγαπημένες λαϊκές παροιμίες μας.',
  },
  {
    id: 'eq3',
    question: 'Ποιο νησί της Ελλάδας είναι γνωστό ως η «Μεγαλόνησος»;',
    options: ['Κρήτη', 'Κέρκυρα', 'Σύρος'],
    correct: 'Κρήτη',
    note: 'Η Κρήτη είναι το μεγαλύτερο νησί της Ελλάδας.',
  },
];

const HABIT_SUGGESTIONS = ['Νερό', 'Περπάτημα', 'Διάβασμα', 'Ύπνος'];

function normalizeGreekUpper(s: string): string {
  return s
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function deriveInitialHabits(profile: AccessibilityProfile): TrackedHabitItem[] {
  if (profile.trackedHabits && profile.trackedHabits.length > 0) {
    return profile.trackedHabits;
  }
  const q4 = (profile.modeAnswers?.q4 || '').trim();
  if (q4) {
    const parsed = q4
      .split(/[,;\n/]+/)
      .map((x) => x.trim())
      .filter((x) => x.length >= 2)
      .slice(0, 3);
    if (parsed.length > 0) {
      return parsed.map((label, idx) => ({
        id: `hab-init-${idx}`,
        label,
        completedDates: [],
      }));
    }
  }
  return [
    { id: 'hab-water', label: 'Νερό', completedDates: [] },
    { id: 'hab-walk', label: 'Περπάτημα', completedDates: [] },
    { id: 'hab-sleep', label: 'Ύπνος', completedDates: [] },
  ];
}

function NonStudyModeModule({
  profile,
  onUpdateProfile,
  onRecordAchievement,
  onSetBuddyReaction,
  onTriggerScreenFlash,
}: StudyAndModeModuleViewProps) {
  const modeMeta = MITOS_MODES[profile.mode];
  const todayIso = getTodayIsoDate();

  /* --- ELDERLY: Memory + Crossword + Gentle Quiz --- */
  const [elderlyTab, setElderlyTab] = useState<'memory' | 'crossword' | 'quiz'>('memory');
  const memoryPairs = [
    { id: '1', emoji: '☀️', label: 'Ήλιος' },
    { id: '2', emoji: '🌿', label: 'Φύλλο' },
    { id: '3', emoji: '☕', label: 'Καφές' },
    { id: '4', emoji: '🎶', label: 'Μουσική' },
  ];
  const [memoryDeck] = useState(() =>
    [...memoryPairs, ...memoryPairs]
      .map((item, idx) => ({ ...item, uid: `${item.id}-${idx}` }))
      .sort((a, b) => a.uid.localeCompare(b.uid))
  );
  const [flippedUids, setFlippedUids] = useState<string[]>([]);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [crosswordInputs, setCrosswordInputs] = useState<Record<string, string>>({});
  const [crosswordHintsShown, setCrosswordHintsShown] = useState<Record<string, boolean>>({});
  const [elderlyQuizAnswers, setElderlyQuizAnswers] = useState<Record<string, string>>({});

  /* --- WORKERS & GENERAL: Focus Timer («Χρονόμετρο Εστίασης») --- */
  const [focusMins, setFocusMins] = useState<number>(profile.mode === 'parents' ? 5 : 25);
  const [secondsLeft, setSecondsLeft] = useState<number>((profile.mode === 'parents' ? 5 : 25) * 60);
  const [running, setRunning] = useState<boolean>(false);

  /* --- WORKERS: Shared 4-Sound Ambient Noise Selector + 2-Minute Reset --- */
  const initialAmbient = getAmbientNoiseState();
  const [activeAmbient, setActiveAmbient] = useState<AmbientNoiseType | null>(initialAmbient.type);
  const [ambientVolume, setAmbientVolume] = useState<number>(initialAmbient.volume);

  const [reset2MinRunning, setReset2MinRunning] = useState(false);
  const [reset2MinSeconds, setReset2MinSeconds] = useState(120);

  /* --- PARENTS: 5-Minute Calm / Self-Care Rituals --- */
  const [selectedSelfCare, setSelectedSelfCare] = useState<string>(
    '5 λεπτά ηρεμίας χωρίς οθόνες — χαμήλωσε τους ώμους και πάρε αργές ανάσες.'
  );

  /* --- GENERAL: 1-3 Chosen Habit Tracker --- */
  const [newHabitDraft, setNewHabitDraft] = useState('');
  const habits: TrackedHabitItem[] = deriveInitialHabits(profile);

  // Stay in sync with TopBar AmbientNoiseControl
  useEffect(() => {
    return subscribeAmbientNoise((state) => {
      setActiveAmbient(state.type);
      setAmbientVolume(state.volume);
    });
  }, []);

  // Main Focus / Parents 5-min Calm Timer tick
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (profile.alertSound) playGentleChime();
          if (profile.alertVibration) triggerVibration();
          if (profile.alertScreenFlash) onTriggerScreenFlash();
          onRecordAchievement(
            profile.mode === 'parents'
              ? `Πήρα ${focusMins} λεπτά ηρεμίας για μένα`
              : `Ολοκλήρωσα ${focusMins} λεπτά εστίασης`,
            'study'
          );
          onSetBuddyReaction('happy');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    running,
    focusMins,
    profile.mode,
    profile.alertSound,
    profile.alertVibration,
    profile.alertScreenFlash,
    onTriggerScreenFlash,
    onRecordAchievement,
    onSetBuddyReaction,
  ]);

  // Workers 2-minute Reset countdown
  useEffect(() => {
    if (!reset2MinRunning) return;
    const id = window.setInterval(() => {
      setReset2MinSeconds((prev) => {
        if (prev <= 1) {
          setReset2MinRunning(false);
          if (profile.alertSound) playGentleChime();
          if (profile.alertVibration) triggerVibration();
          onRecordAchievement('Ολοκλήρωσα επαναφορά 2 λεπτών', 'anchor');
          onSetBuddyReaction('calm');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [reset2MinRunning, profile.alertSound, profile.alertVibration, onRecordAchievement, onSetBuddyReaction]);

  const handleFlipMemory = (uid: string, pairId: string) => {
    if (matchedIds.includes(pairId) || flippedUids.includes(uid) || flippedUids.length >= 2) return;
    const next = [...flippedUids, uid];
    setFlippedUids(next);
    if (next.length === 2) {
      const first = memoryDeck.find((c) => c.uid === next[0]);
      if (first && first.id === pairId) {
        const nextMatched = [...matchedIds, pairId];
        setMatchedIds(nextMatched);
        setFlippedUids([]);
        onRecordAchievement(`Βρήκα ζευγάρι μνήμης: ${first.label}`, 'anchor');
        if (nextMatched.length === memoryPairs.length) {
          onSetBuddyReaction('happy');
        }
      } else {
        window.setTimeout(() => setFlippedUids([]), 750);
      }
    }
  };

  const toggleHabitToday = (habit: TrackedHabitItem) => {
    const doneToday = habit.completedDates.includes(todayIso);
    const updated = habits.map((h) =>
      h.id === habit.id
        ? {
            ...h,
            completedDates: doneToday
              ? h.completedDates.filter((d) => d !== todayIso)
              : [...h.completedDates, todayIso],
          }
        : h
    );
    onUpdateProfile({ trackedHabits: updated });
    if (!doneToday) {
      onRecordAchievement(`Συνήθεια: ${habit.label}`, 'anchor');
      onSetBuddyReaction('thumbs_up');
    }
  };

  const addTrackedHabit = (label: string) => {
    const clean = label.trim();
    if (!clean || habits.length >= 3) return;
    if (habits.some((h) => h.label.toLowerCase() === clean.toLowerCase())) return;
    onUpdateProfile({
      trackedHabits: [
        ...habits,
        { id: `hab-${Date.now()}`, label: clean, completedDates: [] },
      ],
    });
    setNewHabitDraft('');
  };

  const removeTrackedHabit = (id: string) => {
    onUpdateProfile({
      trackedHabits: habits.filter((h) => h.id !== id),
    });
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const resetMins = Math.floor(reset2MinSeconds / 60);
  const resetSecs = String(reset2MinSeconds % 60).padStart(2, '0');
  const resetCue =
    reset2MinSeconds > 90
      ? '1. Χαμήλωσε απαλά τους ώμους και ξεκούρασε το σαγόνι σου.'
      : reset2MinSeconds > 60
      ? '2. Κοίταξε ένα σημείο μακριά από την οθόνη για να ξεκουραστούν τα μάτια.'
      : reset2MinSeconds > 30
      ? '3. Πάρε 3 αργές, βαθιές ανάσες (4 δευτερόλεπτα εισπνοή, 4 εκπνοή).'
      : reset2MinSeconds > 0
      ? '4. Πιες μια γουλιά νερό — επιστρέφεις με καθαρό μυαλό.'
      : 'Τέλεια! Η επαναφορά 2 λεπτών ολοκληρώθηκε.';

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-5 pt-2 pb-12 space-y-5 text-left">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
          {modeMeta.buttons.modeModule}
        </h1>
        <p className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
          {modeMeta.shortDesc}
        </p>
      </div>

      {/* ================================================================= */}
      {/* 1. ELDERLY: «Εξάσκηση Μυαλού & Παρέα» (Memory, Crossword, Quiz)   */}
      {/* ================================================================= */}
      {profile.mode === 'elderly' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Δραστηριότητες παρέας">
            {(
              [
                { id: 'memory' as const, label: 'Μνήμη', Icon: Brain },
                { id: 'crossword' as const, label: 'Σταυρόλεξο', Icon: Grid3X3 },
                { id: 'quiz' as const, label: 'Ήπιο Κουίζ', Icon: Sparkles },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = elderlyTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setElderlyTab(id)}
                  className="min-h-[60px] px-3 rounded-2xl border-2 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-surface)',
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                    color: active ? 'var(--accent-text)' : 'var(--brand-ink)',
                  }}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {elderlyTab === 'memory' && (
            <section
              className="p-5 rounded-[28px] border space-y-4"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                  Ασκήσεις Μνήμης (Βρείτε τα Ζευγάρια)
                </h2>
                <ReadAloudButton
                  compact
                  text="Πάτησε δύο κάρτες για να βρεις τα ίδια ζευγάρια. Χωρίς χρονόμετρο και χωρίς πίεση."
                  label="Οδηγίες"
                />
              </div>
              <div className="grid grid-cols-4 gap-2.5">
                {memoryDeck.map((card) => {
                  const revealed = flippedUids.includes(card.uid) || matchedIds.includes(card.id);
                  return (
                    <button
                      key={card.uid}
                      type="button"
                      onClick={() => handleFlipMemory(card.uid, card.id)}
                      className="min-h-[82px] rounded-2xl border-2 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: matchedIds.includes(card.id)
                          ? 'var(--tile-guide-bg)'
                          : revealed
                          ? 'var(--bg-surface)'
                          : 'var(--tile-lost-bg)',
                        borderColor: matchedIds.includes(card.id)
                          ? 'var(--tile-guide-sub)'
                          : 'var(--border-hairline)',
                      }}
                    >
                      {revealed ? (
                        <>
                          <span className="text-2xl">{card.emoji}</span>
                          <span className="text-[11px] font-extrabold">{card.label}</span>
                        </>
                      ) : (
                        <Sparkles className="w-6 h-6 opacity-50" />
                      )}
                    </button>
                  );
                })}
              </div>
              {matchedIds.length === memoryPairs.length && (
                <div
                  className="p-4 rounded-2xl font-extrabold text-sm flex items-center justify-between gap-2"
                  style={{ backgroundColor: 'var(--tile-guide-bg)', color: 'var(--tile-guide-sub)' }}
                >
                  <span>Μπράβο! Βρήκατε όλα τα ζευγάρια!</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMatchedIds([]);
                      setFlippedUids([]);
                    }}
                    className="px-4 py-2 rounded-xl bg-white text-xs font-extrabold cursor-pointer"
                  >
                    Παίξτε ξανά
                  </button>
                </div>
              )}
            </section>
          )}

          {elderlyTab === 'crossword' && (
            <section
              className="p-5 rounded-[28px] border space-y-4"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                  Ήρεμο Σταυρόλεξο Λέξεων
                </h2>
                <ReadAloudButton
                  compact
                  text="Συμπληρώστε όσες λέξεις θέλετε με ηρεμία. Μπορείτε να πατήσετε Βοήθεια σε κάθε γραμμή."
                  label="Οδηγίες"
                />
              </div>

              <div className="space-y-3">
                {ELDERLY_CROSSWORD_CLUES.map((item) => {
                  const val = crosswordInputs[item.id] || '';
                  const isSolved = normalizeGreekUpper(val) === item.answer;
                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-2xl border space-y-2.5"
                      style={{
                        backgroundColor: isSolved ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                        borderColor: isSolved ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-extrabold">{item.clue}</div>
                        <ReadAloudButton compact text={item.clue} label="Άκουσε" />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={val}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            setCrosswordInputs((prev) => ({ ...prev, [item.id]: nextVal }));
                            if (normalizeGreekUpper(nextVal) === item.answer) {
                              onRecordAchievement(`Έλυσα λέξη σταυρολέξου: ${item.answer}`, 'anchor');
                              onSetBuddyReaction('thumbs_up');
                            }
                          }}
                          placeholder="Γράψτε τη λέξη..."
                          className="flex-1 min-w-[160px] px-4 py-3 rounded-xl border text-base font-extrabold uppercase tracking-wider"
                          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setCrosswordHintsShown((prev) => ({ ...prev, [item.id]: true }))
                          }
                          className="px-4 py-3 rounded-xl border text-xs font-extrabold cursor-pointer min-h-[48px]"
                          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                        >
                          Βοήθεια
                        </button>
                      </div>
                      {crosswordHintsShown[item.id] && !isSolved && (
                        <div className="text-xs font-extrabold tracking-widest" style={{ color: 'var(--brand-ink)' }}>
                          Υπόδειξη: {item.hint}
                        </div>
                      )}
                      {isSolved && (
                        <div className="text-xs font-extrabold" style={{ color: 'var(--tile-guide-sub)' }}>
                          ✓ Μπράβο! Σωστή λέξη ({item.answer})!
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {elderlyTab === 'quiz' && (
            <section
              className="p-5 rounded-[28px] border space-y-4"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <h2 className="text-lg font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                Ήπιο Κουίζ Παρέας (Χωρίς Άγχος)
              </h2>
              {ELDERLY_GENTLE_QUIZ.map((q) => {
                const picked = elderlyQuizAnswers[q.id];
                return (
                  <article
                    key={q.id}
                    className="p-4 rounded-2xl border space-y-3"
                    style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-extrabold">{q.question}</h3>
                      <ReadAloudButton compact text={q.question} label="Άκουσε" />
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {q.options.map((opt) => {
                        const selected = picked === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              setElderlyQuizAnswers((prev) => ({ ...prev, [q.id]: opt }));
                              if (opt === q.correct) {
                                onRecordAchievement('Απάντησα σωστά στο ήπιο κουίζ', 'anchor');
                                onSetBuddyReaction('happy');
                              }
                            }}
                            className="min-h-[56px] px-4 rounded-2xl border-2 text-left text-sm font-extrabold cursor-pointer"
                            style={{
                              backgroundColor: selected ? 'var(--tile-guide-bg)' : 'var(--bg-surface)',
                              borderColor: selected ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                            }}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {picked && (
                      <p className="text-sm font-bold" style={{ color: 'var(--brand-ink)' }}>
                        {picked === q.correct ? '✓ Εξαιρετικά! ' : `Η σωστή απάντηση είναι «${q.correct}». `}
                        {q.note}
                      </p>
                    )}
                  </article>
                );
              })}
            </section>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 2. WORKERS: «Focus & Αποσυμπίεση» (Timer + White Noise + 2' Reset) */}
      {/* ================================================================= */}
      {profile.mode === 'workers' && (
        <div className="space-y-5">
          {/* Χρονόμετρο Εστίασης */}
          <section
            className="p-5 sm:p-6 rounded-[28px] border space-y-4"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5" style={{ color: 'var(--brand-ink)' }} />
              <h2 className="text-lg font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                Χρονόμετρο Εστίασης
              </h2>
            </div>

            <div className="space-y-2">
              {[
                { m: 15, label: '15 λεπτά εστίαση, 5 λεπτά διάλειμμα' },
                { m: 25, label: '25 λεπτά εστίαση, 5 λεπτά διάλειμμα' },
                { m: 50, label: '50 λεπτά εστίαση, 10 λεπτά διάλειμμα' },
              ].map((opt) => (
                <button
                  key={opt.m}
                  type="button"
                  onClick={() => {
                    setRunning(false);
                    setFocusMins(opt.m);
                    setSecondsLeft(opt.m * 60);
                  }}
                  className="w-full min-h-[56px] px-4 rounded-2xl text-left text-sm font-extrabold border-2 cursor-pointer"
                  style={{
                    backgroundColor: focusMins === opt.m ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                    borderColor: focusMins === opt.m ? 'var(--tile-guide-sub)' : 'transparent',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="p-5 rounded-3xl space-y-4" style={{ backgroundColor: 'var(--bg-subtle)' }}>
              <div className="text-4xl font-extrabold font-mono-tabular" style={{ color: 'var(--brand-ink)' }}>
                {mins}:{secs}
              </div>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setRunning((r) => !r)}
                  className="flex-1 min-h-[80px] rounded-2xl font-extrabold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                >
                  {running ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6" />}
                  <span>{running ? 'Παύση Εστίασης' : 'Έναρξη Εστίασης'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRunning(false);
                    setSecondsLeft(focusMins * 60);
                  }}
                  aria-label="Επαναφορά χρονομέτρου"
                  className="min-h-[80px] px-5 rounded-2xl border cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <RotateCcw className="w-5 h-5" />
                </button>
              </div>
            </div>
          </section>

          {/* Ambient Focus & Relaxation Sounds (White / Pink / Brown / Green) */}
          <section
            className="p-5 rounded-[26px] border space-y-3.5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                  Ήχοι Εστίασης & Χαλάρωσης
                </h2>
                <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Διάλεξε ήχο υποβάθρου για απομόνωση, ισορροπία, βαθιά εστίαση ή χαλάρωση.
                </p>
              </div>
              {activeAmbient && (
                <button
                  type="button"
                  onClick={() => stopAmbientNoise()}
                  className="min-h-[48px] px-4 rounded-2xl font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  style={{
                    backgroundColor: 'var(--tile-todo-bg)',
                    color: 'var(--tile-todo-sub)',
                  }}
                >
                  <VolumeX className="w-4 h-4" />
                  <span>Διακοπή</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {AMBIENT_NOISE_OPTIONS.map((opt) => {
                const selected = activeAmbient === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      if (selected) {
                        stopAmbientNoise();
                      } else {
                        startAmbientNoise(opt.id, ambientVolume);
                      }
                    }}
                    aria-pressed={selected}
                    className="min-h-[72px] p-3.5 rounded-2xl border-2 text-left cursor-pointer transition-colors space-y-0.5"
                    style={{
                      backgroundColor: selected ? opt.tileBgVar : 'var(--bg-subtle)',
                      borderColor: selected ? opt.tileSubVar : 'transparent',
                      color: selected ? opt.tileSubVar : 'var(--text-primary)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold">{opt.label}</span>
                      {selected && <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />}
                    </div>
                    <div
                      className="text-xs font-bold"
                      style={{ color: selected ? opt.tileSubVar : 'var(--text-secondary)' }}
                    >
                      {opt.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>

            {activeAmbient && (
              <div className="space-y-1">
                <label className="text-xs font-bold" htmlFor="wn-vol">
                  Ένταση ήχου ({Math.round(ambientVolume * 100)}%)
                </label>
                <input
                  id="wn-vol"
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={ambientVolume}
                  onChange={(e) => setAmbientNoiseVolume(Number(e.target.value))}
                  className="w-full cursor-pointer"
                />
              </div>
            )}
          </section>

          {/* 2-Minute Decompression Reset */}
          <section
            className="p-5 rounded-[26px] border-2 space-y-4"
            style={{ backgroundColor: '#E0F7F4', borderColor: '#5EEAD4', color: '#134E4A' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wind className="w-5 h-5 text-[#0D9488]" />
                <h2 className="text-lg font-extrabold">Αποσυμπίεση — Επαναφορά 2 Λεπτών</h2>
              </div>
              <span className="text-2xl font-extrabold font-mono-tabular">
                {resetMins}:{resetSecs}
              </span>
            </div>

            <p className="text-base font-bold">{resetCue}</p>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (reset2MinSeconds === 0) setReset2MinSeconds(120);
                  setReset2MinRunning((r) => !r);
                }}
                className="flex-1 min-h-[68px] px-5 rounded-2xl bg-[#0F766E] text-white font-extrabold text-base cursor-pointer"
              >
                {reset2MinRunning ? 'Παύση' : 'Έναρξη Επαναφοράς 2 Λεπτών'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setReset2MinRunning(false);
                  setReset2MinSeconds(120);
                }}
                className="min-h-[68px] px-4 rounded-2xl bg-white text-[#0F766E] font-extrabold text-sm border border-[#99E2D5] cursor-pointer"
              >
                Επαναφορά
              </button>
            </div>
            <ReadAloudButton compact text={resetCue} label="Άκουσε την καθοδήγηση" />
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* 3. PARENTS: «Χρόνος για Μένα» (5 minutes of calm / self-care)      */}
      {/* ================================================================= */}
      {profile.mode === 'parents' && (
        <div className="space-y-5">
          <section
            className="p-6 rounded-[28px] border-2 space-y-4"
            style={{ backgroundColor: '#F0FDF9', borderColor: '#5EEAD4', color: '#134E4A' }}
          >
            <div className="flex items-center gap-2.5">
              <Coffee className="w-6 h-6 text-[#0D9488]" />
              <h2 className="text-xl font-extrabold">5 Λεπτά Ηρεμίας & Αυτοφροντίδας</h2>
            </div>
            <p className="text-sm font-semibold">
              Φροντίζεις όλη την οικογένεια — αυτά τα 5 λεπτά ανήκουν αποκλειστικά σε σένα, χωρίς ενοχές.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                '5 λεπτά ηρεμίας χωρίς οθόνες — χαμήλωσε τους ώμους και πάρε αργές ανάσες.',
                'Ένα ζεστό ρόφημα ή ποτήρι νερό καθισμένος/η με ησυχία.',
                'Απαλό τέντωμα αυχένα & πλάτης για 5 λεπτά.',
                'Κλείσε τα μάτια για 5 λεπτά και άκουσε μόνο την αναπνοή σου.',
              ].map((ritual) => (
                <button
                  key={ritual}
                  type="button"
                  onClick={() => setSelectedSelfCare(ritual)}
                  className="p-3.5 rounded-2xl border-2 text-left text-xs font-extrabold cursor-pointer"
                  style={{
                    backgroundColor: selectedSelfCare === ritual ? '#CCFBF1' : '#FFFFFF',
                    borderColor: selectedSelfCare === ritual ? '#0D9488' : '#A7DFD4',
                  }}
                >
                  {ritual}
                </button>
              ))}
            </div>

            <div className="p-5 rounded-3xl bg-white border border-[#99E2D5] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase text-[#0F766E]">
                  Χρόνος Αυτοφροντίδας
                </span>
                <div className="flex gap-1.5">
                  {[5, 10].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setRunning(false);
                        setFocusMins(m);
                        setSecondsLeft(m * 60);
                      }}
                      className="px-3 py-1 rounded-full text-xs font-extrabold cursor-pointer"
                      style={{
                        backgroundColor: focusMins === m ? '#0F766E' : '#E0F7F4',
                        color: focusMins === m ? '#FFFFFF' : '#134E4A',
                      }}
                    >
                      {m} λεπτά
                    </button>
                  ))}
                </div>
              </div>

              <div className="text-5xl font-extrabold font-mono-tabular text-[#134E4A]">
                {mins}:{secs}
              </div>

              <p className="text-sm font-bold text-[#115E59]">{selectedSelfCare}</p>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setRunning((r) => !r)}
                  className="flex-1 min-h-[80px] px-5 rounded-2xl bg-[#0F766E] text-white font-extrabold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {running ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6" />}
                  <span>{running ? 'Παύση' : `Ξεκίνα τα ${focusMins} Λεπτά μου`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRunning(false);
                    setSecondsLeft(focusMins * 60);
                  }}
                  aria-label="Επαναφορά"
                  className="min-h-[80px] px-5 rounded-2xl bg-[#E0F7F4] text-[#0F766E] cursor-pointer"
                >
                  <RotateCcw className="w-5 h-5" />
                </button>
              </div>
              <ReadAloudButton compact text={selectedSelfCare} label="Άκουσε την υπενθύμιση ηρεμίας" />
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* 4. GENERAL: «Συγκέντρωση & Συνήθειες» (Focus Timer + 1-3 Habits)   */}
      {/* ================================================================= */}
      {profile.mode === 'general' && (
        <div className="space-y-5">
          {/* Χρονόμετρο Εστίασης */}
          <section
            className="p-5 sm:p-6 rounded-[28px] border space-y-4"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5" style={{ color: 'var(--brand-ink)' }} />
              <h2 className="text-lg font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                Χρονόμετρο Εστίασης
              </h2>
            </div>

            <div className="space-y-2">
              {[
                { m: 15, label: '15 λεπτά εστίαση, 5 λεπτά διάλειμμα' },
                { m: 25, label: '25 λεπτά εστίαση, 5 λεπτά διάλειμμα' },
                { m: 50, label: '50 λεπτά εστίαση, 10 λεπτά διάλειμμα' },
              ].map((opt) => (
                <button
                  key={opt.m}
                  type="button"
                  onClick={() => {
                    setRunning(false);
                    setFocusMins(opt.m);
                    setSecondsLeft(opt.m * 60);
                  }}
                  className="w-full min-h-[56px] px-4 rounded-2xl text-left text-sm font-extrabold border-2 cursor-pointer"
                  style={{
                    backgroundColor: focusMins === opt.m ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                    borderColor: focusMins === opt.m ? 'var(--tile-guide-sub)' : 'transparent',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="p-5 rounded-3xl space-y-4" style={{ backgroundColor: 'var(--bg-subtle)' }}>
              <div className="text-4xl font-extrabold font-mono-tabular" style={{ color: 'var(--brand-ink)' }}>
                {mins}:{secs}
              </div>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setRunning((r) => !r)}
                  className="flex-1 min-h-[80px] rounded-2xl font-extrabold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                >
                  {running ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6" />}
                  <span>{running ? 'Παύση' : 'Έναρξη Εστίασης'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRunning(false);
                    setSecondsLeft(focusMins * 60);
                  }}
                  aria-label="Επαναφορά"
                  className="min-h-[80px] px-5 rounded-2xl border cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <RotateCcw className="w-5 h-5" />
                </button>
              </div>
            </div>
          </section>

          {/* 1-3 Chosen Habits Tracker */}
          <section
            className="p-5 rounded-[26px] border space-y-3.5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Heart className="w-5 h-5 text-rose-500" />
                <h2 className="text-base font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                  Οι 1–3 Καθημερινές μου Συνήθειες ({habits.length}/3)
                </h2>
              </div>
            </div>

            <div className="space-y-2.5">
              {habits.map((h) => {
                const done = h.completedDates.includes(todayIso);
                return (
                  <div
                    key={h.id}
                    className="p-3.5 rounded-2xl border-2 flex items-center justify-between gap-3"
                    style={{
                      backgroundColor: done ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                      borderColor: done ? 'var(--tile-guide-sub)' : 'transparent',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleHabitToday(h)}
                      className="flex-1 min-h-[56px] flex items-center gap-3 text-left cursor-pointer"
                    >
                      <span
                        className="w-8 h-8 rounded-full flex items-center justify-center border-2 shrink-0"
                        style={{
                          backgroundColor: done ? 'var(--tile-guide-sub)' : 'var(--bg-surface)',
                          borderColor: done ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                          color: '#FFFFFF',
                        }}
                      >
                        {done && <Check className="w-4 h-4" />}
                      </span>
                      <div>
                        <div className={`font-extrabold text-base ${done ? 'line-through' : ''}`}>
                          {h.label}
                        </div>
                        <div className="text-xs font-semibold opacity-80">
                          {done ? 'Ολοκληρώθηκε σήμερα ✓' : 'Πάτησε όταν την κάνεις'}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label={`Αφαίρεση συνήθειας ${h.label}`}
                      onClick={() => removeTrackedHabit(h.id)}
                      className="p-2 text-red-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>

            {habits.length < 3 && (
              <div className="pt-2 space-y-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="flex flex-wrap gap-1.5">
                  {HABIT_SUGGESTIONS.filter(
                    (s) => !habits.some((h) => h.label.toLowerCase() === s.toLowerCase())
                  ).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => addTrackedHabit(preset)}
                      className="px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newHabitDraft}
                    onChange={(e) => setNewHabitDraft(e.target.value)}
                    placeholder="Ή γράψε δική σου συνήθεια..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl border text-sm"
                    style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                  />
                  <button
                    type="button"
                    onClick={() => addTrackedHabit(newHabitDraft)}
                    className="px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Προσθήκη</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Button 4 Export: Full Study Suite (Elementary / Highschool / Uni)     */
/* -------------------------------------------------------------------------- */

export function StudyAndModeModuleView(props: StudyAndModeModuleViewProps) {
  const { profile, onRecordAchievement, onSetBuddyReaction, onTriggerScreenFlash } = props;
  const modeMeta = MITOS_MODES[profile.mode] || MITOS_MODES.general;

  if (!modeMeta.isStudyMode) {
    return <NonStudyModeModule {...props} />;
  }

  return <StudySuiteInner {...props} />;
}

function StudySuiteInner({
  profile,
  onRecordAchievement,
  onSetBuddyReaction,
  onTriggerScreenFlash,
}: StudyAndModeModuleViewProps) {
  const isElementary = profile.mode === 'kids_elementary';
  const modeMeta = MITOS_MODES[profile.mode];

  const [activeTab, setActiveTab] = useState<StudyTab>('timer');

  /* --- TAB 1: Study Timer (NO trademarked name; Elementary ONLY 15/5 & 25/5) --- */
  const defaultWork =
    isElementary && profile.caregiver.jointStudyConstraints.preferredTimerPreset === '25_5'
      ? 25
      : 15;
  const [studyWorkMins, setStudyWorkMins] = useState<number>(isElementary ? defaultWork : 25);
  const [studyBreakMins, setStudyBreakMins] = useState<number>(5);
  const [customMinutes, setCustomMinutes] = useState<number>(35);
  const [timerPhase, setTimerPhase] = useState<'study' | 'break'>('study');
  const [secondsLeft, setSecondsLeft] = useState<number>((isElementary ? defaultWork : 25) * 60);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  // Joint Study Plan (Kids Elementary: child selects pace, break preference, first subject)
  const parentConstraints = profile.caregiver.jointStudyConstraints;
  const [childFirstSubject, setChildFirstSubject] = useState<string>(
    parentConstraints.subjects[0] || 'Μαθηματικά'
  );
  const [childPace, setChildPace] = useState<'15_5' | '25_5'>(
    parentConstraints.preferredTimerPreset
  );
  const [jointPlanResult, setJointPlanResult] = useState<{
    isCompromise: boolean;
    plans: Array<{ title: string; summary: string }>;
  } | null>(null);

  /* --- SHARED STUDY MATERIAL (Text / PDF / Photo OCR) --- */
  const [sourceText, setSourceText] = useState<string>(DEFAULT_SAMPLE_NOTES);
  const [uploadedFile, setUploadedFile] = useState<EncodedMedia | null>(null);
  const [notesLoading, setNotesLoading] = useState(false);
  const [studyError, setStudyError] = useState<string | null>(null);
  const [notesTitle, setNotesTitle] = useState('Σημειώσεις: Φωτοσύνθεση');
  const [notesCards, setNotesCards] = useState<AdaptiveCard[]>(DEFAULT_STUDY_CARDS);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  /* --- TAB 3: «Κάρτες» (Strictly 1 card at a time, flip, back, swipe-left / retry queue -> summary) --- */
  const [cardQueue, setCardQueue] = useState<AdaptiveCard[]>(DEFAULT_STUDY_CARDS);
  const [cardIndex, setCardIndex] = useState<number>(0);
  const [cardFlipped, setCardFlipped] = useState<boolean>(false);
  const [retryQueue, setRetryQueue] = useState<AdaptiveCard[]>([]);
  const [inRetryRound, setInRetryRound] = useState<boolean>(false);
  const [cardsFinished, setCardsFinished] = useState<boolean>(false);
  const touchStartXRef = useRef<number | null>(null);

  /* --- TAB 4: Active Recall --- */
  const [recallCardIdx, setRecallCardIdx] = useState(0);
  const [recallAnswer, setRecallAnswer] = useState('');
  const [recallBusy, setRecallBusy] = useState(false);
  const [recallEval, setRecallEval] = useState<ActiveRecallEvaluation | null>(null);

  /* --- TAB 5: Quizzes («Τεστάκια») --- */
  const [quizData, setQuizData] = useState<StudyQuizResponse | null>(null);
  const [quizBusy, setQuizBusy] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  /* --- TAB 6: Step-by-Step Solver (strictly 1 step at a time) --- */
  const [solverInput, setSolverInput] = useState('');
  const [solverFile, setSolverFile] = useState<EncodedMedia | null>(null);
  const [solverBusy, setSolverBusy] = useState(false);
  const [solverResult, setSolverResult] = useState<StudySolverResponse | null>(null);
  const [solverStepIdx, setSolverStepIdx] = useState(0);
  const [showSimplerForStep, setShowSimplerForStep] = useState<Record<number, string>>({});
  const [simplifyingStep, setSimplifyingStep] = useState(false);
  const solverFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          if (profile.alertSound) playGentleChime();
          if (profile.alertVibration) triggerVibration();
          if (profile.alertScreenFlash) onTriggerScreenFlash();
          if (timerPhase === 'study') {
            onRecordAchievement(`Ολοκλήρωσα ${studyWorkMins} λεπτά διάβασμα`, 'study');
            onSetBuddyReaction('happy');
            setTimerPhase('break');
            return studyBreakMins * 60;
          } else {
            setTimerPhase('study');
            return studyWorkMins * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    timerRunning,
    timerPhase,
    studyWorkMins,
    studyBreakMins,
    profile.alertSound,
    profile.alertVibration,
    profile.alertScreenFlash,
    onTriggerScreenFlash,
    onRecordAchievement,
    onSetBuddyReaction,
  ]);

  const selectTimerPreset = (work: number, brk: number) => {
    setTimerRunning(false);
    setTimerPhase('study');
    setStudyWorkMins(work);
    setStudyBreakMins(brk);
    setSecondsLeft(work * 60);
  };

  const handleGenerateJointPlan = () => {
    const subjects = parentConstraints.subjects.length > 0 ? parentConstraints.subjects : ['Μαθηματικά', 'Γλώσσα'];
    const ordered = [childFirstSubject, ...subjects.filter((s) => s !== childFirstSubject)];
    const samePace = childPace === parentConstraints.preferredTimerPreset;

    if (samePace) {
      const label = childPace === '15_5' ? '15 λεπτά διάβασμα, 5 λεπτά διάλειμμα' : '25 λεπτά διάβασμα, 5 λεπτά διάλειμμα';
      setJointPlanResult({
        isCompromise: true,
        plans: [
          {
            title: 'Συμφωνημένο Πρόγραμμα Γονέα + Παιδιού',
            summary: `Παράθυρο ${parentConstraints.startWindow}–${parentConstraints.endWindow}. Ξεκινάμε με «${ordered[0]}» με ρυθμό ${label}. Έπειτα συνεχίζουμε με ${ordered.slice(1).join(', ') || 'επανάληψη'}.`,
          },
        ],
      });
    } else {
      setJointPlanResult({
        isCompromise: false,
        plans: [
          {
            title: 'Επιλογή Α: Πρώτα το αγαπημένο σου, ρυθμός 15/5',
            summary: `Ξεκινάμε στις ${parentConstraints.startWindow} με «${ordered[0]}» σε 15 λεπτά διάβασμα, 5 λεπτά διάλειμμα μέχρι τις ${parentConstraints.endWindow}.`,
          },
          {
            title: 'Επιλογή Β: Γρήγορο τελείωμα με 25/5',
            summary: `Ξεκινάμε με «${ordered[0]}» σε 25 λεπτά διάβασμα, 5 λεπτά διάλειμμα ώστε να τελειώσουμε νωρίτερα για παιχνίδι!`,
          },
        ],
      });
    }
    const [w, b] = childPace === '15_5' ? [15, 5] : [25, 5];
    selectTimerPreset(w, b);
    onRecordAchievement('Φτιάξαμε κοινό πρόγραμμα μελέτης', 'study');
  };

  const handleUploadStudyFile = async (file?: File) => {
    if (!file) return;
    setStudyError(null);
    try {
      const enc = await fileToEncodedMedia(file, 'document');
      setUploadedFile(enc);
    } catch (err) {
      setStudyError(err instanceof Error ? err.message : 'Αδυναμία φόρτωσης αρχείου.');
    }
  };

  const handleGenerateNotesAndCards = async () => {
    if (!sourceText.trim() && !uploadedFile) {
      setStudyError('Πρόσθεσε κείμενο ή ανέβασε PDF/φωτογραφία σημειώσεων.');
      return;
    }
    setNotesLoading(true);
    setStudyError(null);
    try {
      const res = await createAdaptiveCardsApi({
        text: sourceText.trim() || undefined,
        fileBase64: uploadedFile?.base64,
        fileMimeType: uploadedFile?.mimeType,
        studyMode: 'cards',
        profile,
      });
      setNotesTitle(res.documentTitle || 'Σημειώσεις Μελέτης');
      setNotesCards(res.cards || []);
      setCardQueue(res.cards || []);
      setCardIndex(0);
      setCardFlipped(false);
      setRetryQueue([]);
      setInRetryRound(false);
      setCardsFinished(false);
      onRecordAchievement(`Δημιούργησα σημειώσεις: ${res.documentTitle}`, 'study');
    } catch {
      // Offline sentence-split fallback so Notes & Cards always work
      const sentences = sourceText
        .split(/(?<=[.!?;])\s+|\n+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 8);
      const fallbackCards: AdaptiveCard[] = (sentences.length ? sentences : [sourceText.trim()]).map(
        (s, i) => ({
          id: `local-card-${i + 1}`,
          heading: `Βασικό σημείο ${i + 1}`,
          body: s,
          bulletPoints: [s],
          keyConcepts: s
            .split(/\s+/)
            .filter((w) => w.length > 6)
            .slice(0, 3),
          glossary: [],
          originalExcerpt: s,
        })
      );
      setNotesTitle('Οι Σημειώσεις μου (Τοπικά)');
      setNotesCards(fallbackCards);
      setCardQueue(fallbackCards);
      setCardIndex(0);
      setCardFlipped(false);
      setRetryQueue([]);
      setInRetryRound(false);
      setCardsFinished(false);
    } finally {
      setNotesLoading(false);
    }
  };

  /* --- «Κάρτες» Queue Advancement Logic --- */
  const currentCard = cardQueue[cardIndex];

  const advanceCard = (didNotUnderstand: boolean) => {
    if (!currentCard) return;
    let nextRetries = retryQueue;
    if (didNotUnderstand && !inRetryRound) {
      notifyStudyCardAction('simpler');
      if (!retryQueue.some((c) => c.id === currentCard.id)) {
        nextRetries = [...retryQueue, currentCard];
        setRetryQueue(nextRetries);
      }
    } else {
      onRecordAchievement(`Ολοκλήρωσα κάρτα: ${currentCard.heading}`, 'study');
    }

    setCardFlipped(false);
    if (cardIndex + 1 < cardQueue.length) {
      setCardIndex((i) => i + 1);
    } else if (!inRetryRound && nextRetries.length > 0) {
      // Replay misunderstood cards once more at the end of the round
      setInRetryRound(true);
      setCardQueue(nextRetries);
      setCardIndex(0);
    } else {
      // Show single-screen summary of all cards
      setCardsFinished(true);
      notifyStudyCompleted();
      onSetBuddyReaction('happy');
    }
  };

  const resetCardsSession = () => {
    setCardQueue(notesCards);
    setCardIndex(0);
    setCardFlipped(false);
    setRetryQueue([]);
    setInRetryRound(false);
    setCardsFinished(false);
  };

  /* --- Active Recall Evaluation --- */
  const recallCard = notesCards[recallCardIdx] || notesCards[0];

  const handleEvaluateRecall = async () => {
    if (!recallCard || !recallAnswer.trim()) return;
    setRecallBusy(true);
    try {
      const res = await evaluateActiveRecallApi({
        prompt: recallCard.heading,
        referenceAnswer: `${recallCard.body} ${(recallCard.bulletPoints || []).join(' ')}`,
        userAnswer: recallAnswer.trim(),
        profile,
      });
      setRecallEval(res);
      onRecordAchievement(`Ενεργή ανάκληση: ${recallCard.heading}`, 'study');
      onSetBuddyReaction('thumbs_up');
    } catch {
      // Local word overlap evaluation fallback
      const refWords = recallCard.keyConcepts.length
        ? recallCard.keyConcepts
        : recallCard.body.split(/\s+/).filter((w) => w.length > 5).slice(0, 4);
      const lowerAns = recallAnswer.toLowerCase();
      const recalled = refWords.filter((w) => lowerAns.includes(w.toLowerCase().slice(0, 4)));
      const missed = refWords.filter((w) => !recalled.includes(w));
      setRecallEval({
        recalledCorrectly: recalled.length ? recalled : ['Προσπάθησες με δικά σου λόγια!'],
        missedPoints: missed,
        encouragingFeedback:
          'Πολύ καλή προσπάθεια ενεργής ανάκλησης! Δες σύντομα τα σημεία που μπορείς να συμπληρώσεις.',
        modelSummary: recallCard.body,
      });
    } finally {
      setRecallBusy(false);
    }
  };

  /* --- Quizzes («Τεστάκια») --- */
  const handleGenerateQuiz = async () => {
    setQuizBusy(true);
    setQuizSubmitted(false);
    setQuizAnswers({});
    try {
      const res = await generateStudyQuizApi({
        text: sourceText.trim() || notesCards.map((c) => `${c.heading}: ${c.body}`).join('\n'),
        fileBase64: uploadedFile?.base64,
        fileMimeType: uploadedFile?.mimeType,
        mode: profile.mode,
        profile,
      });
      setQuizData(res);
    } catch {
      // Built-in mode-adapted offline fallback quiz
      setQuizData({
        title: isElementary ? 'Τεστάκι με Αστέρια' : 'Τεστάκι Εξάσκησης',
        questions: [
          {
            id: 'q-1',
            type: isElementary ? 'visual_kids' : 'multiple_choice',
            prompt: notesCards[0]?.heading || 'Τι παράγουν τα φυτά κατά τη φωτοσύνθεση;',
            options: ['Οξυγόνο & τροφή', 'Μόνο νερό', 'Άμμο'],
            correctAnswer: 'Οξυγόνο & τροφή',
            explanation: notesCards[0]?.body || 'Τα φυτά παράγουν την τροφή τους και απελευθερώνουν οξυγόνο.',
            symbolHint: 'φυτό',
          },
          {
            id: 'q-2',
            type: profile.mode === 'kids_highschool' ? 'short_answer' : 'multiple_choice',
            prompt: 'Ποια ουσία στα φύλλα απορροφά το φως του ήλιου;',
            options:
              profile.mode === 'kids_highschool'
                ? undefined
                : ['Χλωροφύλλη', 'Οξυγόνο', 'Άζωτο'],
            correctAnswer: 'Χλωροφύλλη',
            explanation: 'Η χλωροφύλλη δίνει το πράσινο χρώμα στα φύλλα και απορροφά την ηλιακή ενέργεια.',
            symbolHint: 'ήλιος',
          },
        ],
      });
    } finally {
      setQuizBusy(false);
    }
  };

  /* --- Step-by-Step Solver --- */
  const handleSolveProblem = async () => {
    if (!solverInput.trim() && !solverFile) return;
    setSolverBusy(true);
    setSolverStepIdx(0);
    setShowSimplerForStep({});
    try {
      const res = await solveStudyProblemApi({
        problemText: solverInput.trim() || undefined,
        fileBase64: solverFile?.base64,
        fileMimeType: solverFile?.mimeType,
        profile,
      });
      setSolverResult(res);
    } catch {
      setSolverResult({
        problemSummary: solverInput.trim() || 'Άσκηση βήμα-βήμα',
        steps: [
          {
            stepNumber: 1,
            title: 'Εντοπίζουμε τα δεδομένα',
            explanation: 'Γράφουμε καθαρά τι μας δίνει η εκφώνηση και τι ζητάει να βρούμε.',
            simplerExplanation: 'Διάβασε την άσκηση αργά και υπογράμμισε τους αριθμούς και την ερώτηση στο τέλος.',
          },
          {
            stepNumber: 2,
            title: 'Επιλέγουμε τη σωστή πράξη ή τύπο',
            explanation: 'Συνδέουμε τα δεδομένα με τη βασική σχέση του κεφαλαίου.',
            simplerExplanation: 'Σκέψου: χρειάζεται να ενώσουμε ποσότητες (πρόσθεση/πολλαπλασιασμός) ή να μοιράσουμε (αφαίρεση/διαίρεση);',
          },
          {
            stepNumber: 3,
            title: 'Υπολογίζουμε & ελέγχουμε το αποτέλεσμα',
            explanation: 'Κάνουμε την πράξη ήρεμα και ελέγχουμε αν βγάζει λογικό νόημα.',
            simplerExplanation: 'Κάνε μια γρήγορη επαλήθευση για να σιγουρευτείς ότι ο αριθμός ταιριάζει με αυτό που ρωτάει η άσκηση.',
          },
        ],
        finalAnswer: 'Ελέγξαμε όλα τα βήματα της άσκησης με ηρεμία!',
      });
    } finally {
      setSolverBusy(false);
    }
  };

  const handleRequestSimplerSolverStep = async () => {
    if (!solverResult) return;
    const step = solverResult.steps[solverStepIdx];
    if (!step) return;
    if (step.simplerExplanation) {
      setShowSimplerForStep((prev) => ({ ...prev, [solverStepIdx]: step.simplerExplanation! }));
      return;
    }
    setSimplifyingStep(true);
    try {
      const res = await solveStudyProblemApi({
        simplifyStepTitle: step.title,
        simplifyStepText: step.explanation,
        profile,
      });
      setShowSimplerForStep((prev) => ({
        ...prev,
        [solverStepIdx]: res.simplerExplanation || step.explanation,
      }));
    } catch {
      setShowSimplerForStep((prev) => ({
        ...prev,
        [solverStepIdx]: `Με πιο απλά λόγια: εστίασε μόνο στο «${step.title}» και προχώρα ένα μικρό κομμάτι τη φορά.`,
      }));
    } finally {
      setSimplifyingStep(false);
    }
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const TABS: Array<{ id: StudyTab; label: string; Icon: typeof Clock }> = [
    { id: 'timer', label: 'Χρονόμετρο', Icon: Clock },
    { id: 'notes', label: 'Σημειώσεις', Icon: FileText },
    { id: 'cards', label: 'Κάρτες', Icon: Layers },
    { id: 'recall', label: 'Ανάκληση', Icon: Brain },
    { id: 'quiz', label: 'Τεστάκια', Icon: CheckSquare },
    { id: 'solver', label: 'Επίλυση', Icon: Calculator },
  ];

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-5 pt-2 pb-12 space-y-5 text-left">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
          {modeMeta.buttons.modeModule}
        </h1>
        <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
          {modeMeta.label} · Όλα τα εργαλεία μελέτης προσαρμοσμένα στις προτιμήσεις ανάγνωσής σου.
        </p>
      </div>

      {/* 6 Study Tool Tabs */}
      <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Εργαλεία μελέτης">
        {TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(id)}
              className="min-h-[54px] px-2.5 py-2.5 rounded-2xl border-2 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-surface)',
                borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                color: active ? 'var(--accent-text)' : 'var(--brand-ink)',
              }}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: Study Timer («Χρονόμετρο Διαβάσματος / Εστίασης»)           */}
      {/* ================================================================= */}
      {activeTab === 'timer' && (
        <div className="space-y-5">
          <section
            className="p-5 sm:p-6 rounded-[28px] border space-y-4 shadow-xs"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <h2 className="text-lg font-extrabold" style={{ color: 'var(--brand-ink)' }}>
              Χρονόμετρο Διαβάσματος / Εστίασης
            </h2>

            {/* Strict full Greek wording — Elementary ONLY 15/5 and 25/5 (NO 50-min option!) */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => selectTimerPreset(15, 5)}
                className="w-full min-h-[60px] p-4 rounded-2xl border-2 text-left text-sm font-extrabold cursor-pointer"
                style={{
                  backgroundColor: studyWorkMins === 15 ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                  borderColor: studyWorkMins === 15 ? 'var(--tile-guide-sub)' : 'transparent',
                }}
              >
                15 λεπτά διάβασμα, 5 λεπτά διάλειμμα
              </button>

              <button
                type="button"
                onClick={() => selectTimerPreset(25, 5)}
                className="w-full min-h-[60px] p-4 rounded-2xl border-2 text-left text-sm font-extrabold cursor-pointer"
                style={{
                  backgroundColor: studyWorkMins === 25 ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                  borderColor: studyWorkMins === 25 ? 'var(--tile-guide-sub)' : 'transparent',
                }}
              >
                25 λεπτά διάβασμα, 5 λεπτά διάλειμμα
              </button>

              {!isElementary && (
                <>
                  <button
                    type="button"
                    onClick={() => selectTimerPreset(50, 10)}
                    className="w-full min-h-[60px] p-4 rounded-2xl border-2 text-left text-sm font-extrabold cursor-pointer"
                    style={{
                      backgroundColor: studyWorkMins === 50 ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                      borderColor: studyWorkMins === 50 ? 'var(--tile-guide-sub)' : 'transparent',
                    }}
                  >
                    50 λεπτά διάβασμα, 10 λεπτά διάλειμμα
                  </button>

                  <div
                    className="p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2"
                    style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                  >
                    <label className="text-xs font-extrabold" htmlFor="custom-study-mins">
                      Προσαρμοσμένη διάρκεια (λεπτά):
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="custom-study-mins"
                        type="number"
                        min={5}
                        max={90}
                        value={customMinutes}
                        onChange={(e) => setCustomMinutes(Math.max(5, Math.min(90, Number(e.target.value) || 20)))}
                        className="w-20 px-3 py-2 rounded-xl border text-sm font-bold"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                      />
                      <button
                        type="button"
                        onClick={() => selectTimerPreset(customMinutes, 5)}
                        className="px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer"
                        style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                      >
                        Εφαρμογή
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Active Timer Display */}
            <div
              className="p-6 rounded-3xl space-y-4"
              style={{
                backgroundColor: timerPhase === 'study' ? 'var(--tile-lost-bg)' : 'var(--tile-guide-bg)',
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider">
                  {timerPhase === 'study' ? 'Φάση Διαβάσματος' : 'Φάση Διαλείμματος'}
                </span>
                <span className="text-xs font-bold">
                  {studyWorkMins} λεπτά / {studyBreakMins} λεπτά
                </span>
              </div>
              <div className="text-5xl font-extrabold font-mono-tabular" style={{ color: 'var(--brand-ink)' }}>
                {mins}:{secs}
              </div>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  className="flex-1 min-h-[68px] rounded-2xl text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                >
                  {timerRunning ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                  <span>{timerRunning ? 'Παύση' : 'Έναρξη'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => selectTimerPreset(studyWorkMins, studyBreakMins)}
                  aria-label="Επαναφορά χρονομέτρου"
                  className="min-h-[68px] px-5 rounded-2xl border cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <RotateCcw className="w-5 h-5" />
                </button>
              </div>
            </div>
          </section>

          {/* Joint Study Plan (Kids Elementary: parent hard constraints + child choices -> compromise or 2 alternatives) */}
          {isElementary && (
            <section
              className="p-5 rounded-[28px] border space-y-4"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5" style={{ color: 'var(--brand-ink)' }} />
                <h3 className="text-base font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                  Κοινό Πρόγραμμα Μελέτης (Εσύ & ο Γονέας σου)
                </h3>
              </div>
              <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Όρια γονέα: {parentConstraints.startWindow}–{parentConstraints.endWindow} ({parentConstraints.totalRequiredMinutes} λεπτά). Διάλεξε εσύ πώς θέλεις να ξεκινήσεις!
              </p>

              <div className="space-y-2">
                <div className="text-xs font-extrabold">1. Με ποιο μάθημα θες να ξεκινήσεις πρώτα;</div>
                <div className="flex flex-wrap gap-2">
                  {(parentConstraints.subjects.length ? parentConstraints.subjects : ['Μαθηματικά', 'Γλώσσα']).map(
                    (subj) => (
                      <button
                        key={subj}
                        type="button"
                        onClick={() => setChildFirstSubject(subj)}
                        className="px-4 py-2.5 rounded-2xl border-2 text-xs font-extrabold cursor-pointer"
                        style={{
                          backgroundColor: childFirstSubject === subj ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                          borderColor: childFirstSubject === subj ? 'var(--tile-guide-sub)' : 'transparent',
                        }}
                      >
                        {subj}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-extrabold">2. Ποιον ρυθμό προτιμάς σήμερα;</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setChildPace('15_5')}
                    className="p-3 rounded-2xl border-2 text-left text-xs font-extrabold cursor-pointer"
                    style={{
                      backgroundColor: childPace === '15_5' ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                      borderColor: childPace === '15_5' ? 'var(--tile-guide-sub)' : 'transparent',
                    }}
                  >
                    15 λεπτά διάβασμα, 5 λεπτά διάλειμμα
                  </button>
                  <button
                    type="button"
                    onClick={() => setChildPace('25_5')}
                    className="p-3 rounded-2xl border-2 text-left text-xs font-extrabold cursor-pointer"
                    style={{
                      backgroundColor: childPace === '25_5' ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                      borderColor: childPace === '25_5' ? 'var(--tile-guide-sub)' : 'transparent',
                    }}
                  >
                    25 λεπτά διάβασμα, 5 λεπτά διάλειμμα
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGenerateJointPlan}
                className="w-full min-h-[60px] rounded-2xl text-sm font-extrabold cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
              >
                Φτιάξε το Κοινό μας Πρόγραμμα
              </button>

              {jointPlanResult && (
                <div className="space-y-2.5 pt-2">
                  {jointPlanResult.plans.map((p) => (
                    <div
                      key={p.title}
                      className="p-4 rounded-2xl border space-y-1"
                      style={{ backgroundColor: 'var(--tile-guide-bg)', borderColor: 'var(--tile-guide-sub)' }}
                    >
                      <div className="text-sm font-extrabold" style={{ color: 'var(--tile-guide-sub)' }}>
                        {p.title}
                      </div>
                      <p className="text-xs font-semibold">{p.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: Notes («Σημειώσεις» — all together on one screen)           */}
      {/* ================================================================= */}
      {activeTab === 'notes' && (
        <div className="space-y-5">
          <section
            className="p-5 rounded-[26px] border space-y-3.5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <h2 className="text-lg font-extrabold" style={{ color: 'var(--brand-ink)' }}>
              Σημειώσεις από Κείμενο, PDF ή Φωτογραφία (OCR)
            </h2>
            <textarea
              rows={4}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="Επικόλλησε εδώ το κείμενο του μαθήματος..."
              className="w-full p-4 rounded-2xl border text-sm"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => handleUploadStudyFile(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-extrabold border cursor-pointer min-h-[46px]"
                style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
              >
                <Upload className="w-4 h-4" />
                <span>{uploadedFile ? `Αρχείο: ${uploadedFile.name}` : 'Ανέβασμα PDF / Φωτογραφίας'}</span>
              </button>
              <VoiceRecorderButton
                variant="green-pill"
                label="Υπαγόρευση"
                onTranscript={(t) => setSourceText((p) => (p ? `${p}\n${t}` : t))}
              />
            </div>

            {studyError && (
              <p role="alert" className="text-xs font-bold text-red-600">
                {studyError}
              </p>
            )}

            <button
              type="button"
              onClick={handleGenerateNotesAndCards}
              disabled={notesLoading}
              className="w-full min-h-[68px] rounded-2xl text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              {notesLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Οργανώνω τις σημειώσεις...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5" />
                  <span>Δημιουργία Σημειώσεων & Καρτών</span>
                </>
              )}
            </button>
          </section>

          {/* All Notes Together on One Screen — honoring display_prefs.notes_format */}
          <section
            className="p-5 sm:p-6 rounded-[28px] border space-y-4 adaptive-prose"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xl font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                {notesTitle}
              </h3>
              <ReadAloudButton
                compact
                text={notesCards.map((c) => `${c.heading}. ${c.body}`).join(' ')}
                label="Άκουσε όλες τις σημειώσεις"
              />
            </div>

            <div className="space-y-4">
              {notesCards.map((card) => (
                <article
                  key={card.id}
                  className="p-4 rounded-2xl border space-y-2"
                  style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                >
                  {profile.display_prefs.notes_format === 'images_bold' && (
                    <AacPictogram
                      text={`${card.heading} ${card.keyConcepts.join(' ')}`}
                      symbolSet={profile.aacSymbolSet || 'arasaac'}
                      theme={profile.visualTheme}
                      localOnlyMode={profile.localOnlyMode}
                      size="sm"
                    />
                  )}
                  <h4 className="text-base font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                    {card.heading}
                  </h4>

                  {profile.display_prefs.notes_format === 'bullets' && card.bulletPoints?.length ? (
                    <ul className="space-y-1 text-sm">
                      {card.bulletPoints.map((bp, i) => (
                        <li key={i}>• {bp}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm leading-relaxed">{card.body}</p>
                  )}

                  {card.keyConcepts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {card.keyConcepts.map((kc) => (
                        <span
                          key={kc}
                          className="px-2.5 py-1 rounded-lg text-xs font-extrabold"
                          style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--brand-ink)' }}
                        >
                          {kc}
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: «Κάρτες» (Strictly 1 card at a time, swipe-left retry, summary) */}
      {/* ================================================================= */}
      {activeTab === 'cards' && (
        <section className="space-y-4" aria-live="polite">
          {!cardsFinished && currentCard ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span
                  className="px-3.5 py-1.5 rounded-full text-xs font-extrabold font-mono-tabular"
                  style={{ backgroundColor: 'var(--tile-study-bg)', color: 'var(--tile-study-sub)' }}
                >
                  {inRetryRound
                    ? `ΕΠΑΝΑΛΗΨΗ · ΚΑΡΤΑ ${cardIndex + 1} ΑΠΟ ${cardQueue.length}`
                    : `ΚΑΡΤΑ ${cardIndex + 1} ΑΠΟ ${cardQueue.length}`}
                </span>
                <ReadAloudButton
                  compact
                  text={cardFlipped ? currentCard.body : currentCard.heading}
                  label="Άκουσε την κάρτα"
                />
              </div>

              {/* Single Tap-to-Flip Card (supports touch swipe left for «Δεν την κατάλαβα») */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => setCardFlipped((f) => !f)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setCardFlipped((f) => !f);
                  }
                }}
                onTouchStart={(e) => {
                  touchStartXRef.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  const startX = touchStartXRef.current;
                  const endX = e.changedTouches[0]?.clientX ?? null;
                  if (startX !== null && endX !== null && startX - endX > 65) {
                    advanceCard(true);
                  }
                  touchStartXRef.current = null;
                }}
                className="min-h-[240px] p-7 rounded-[28px] border-2 flex flex-col justify-between gap-4 cursor-pointer shadow-sm adaptive-prose text-left"
                style={{
                  backgroundColor: cardFlipped ? 'var(--tile-guide-bg)' : 'var(--bg-surface)',
                  borderColor: cardFlipped ? 'var(--tile-guide-sub)' : 'var(--accent-primary)',
                }}
              >
                <span className="text-xs font-extrabold uppercase tracking-wider opacity-75">
                  {cardFlipped ? 'Απάντηση / Εξήγηση (πάτησε για αναστροφή)' : 'Ερώτηση / Έννοια (πάτησε για να γυρίσει)'}
                </span>

                <div className="space-y-3">
                  <h2 className="text-xl sm:text-2xl font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                    {cardFlipped ? currentCard.body : currentCard.heading}
                  </h2>

                  {cardFlipped && currentCard.bulletPoints && currentCard.bulletPoints.length > 0 && (
                    <ul className="space-y-1 text-sm font-semibold">
                      {currentCard.bulletPoints.map((b, i) => (
                        <li key={i}>• {b}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <span className="text-xs font-bold opacity-75">
                  Σύρε αριστερά ή πάτησε «Δεν την κατάλαβα» για να ξαναβγεί στο τέλος του γύρου.
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => advanceCard(true)}
                  className="min-h-[76px] px-4 rounded-2xl border-2 text-sm sm:text-base font-extrabold cursor-pointer"
                  style={{
                    backgroundColor: '#FEF3C7',
                    borderColor: '#F59E0B',
                    color: '#92400E',
                  }}
                >
                  Δεν την κατάλαβα (Επανάληψη)
                </button>

                <button
                  type="button"
                  onClick={() => advanceCard(false)}
                  className="min-h-[76px] px-4 rounded-2xl text-sm sm:text-base font-extrabold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                >
                  Την κατάλαβα ✓
                </button>
              </div>

              <button
                type="button"
                disabled={cardIndex === 0}
                onClick={() => {
                  setCardFlipped(false);
                  setCardIndex((i) => Math.max(0, i - 1));
                }}
                className="w-full min-h-[52px] rounded-2xl border text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Προηγούμενη</span>
              </button>
            </>
          ) : (
            /* Single-Screen Summary of ALL Cards after Round + Retries */
            <div
              className="p-6 rounded-[28px] border space-y-4 adaptive-prose"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xl font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                  Μπράβο! Σύνοψη όλων των καρτών
                </h2>
                <button
                  type="button"
                  onClick={resetCardsSession}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                >
                  Νέος γύρος
                </button>
              </div>
              <div className="space-y-3">
                {notesCards.map((c, idx) => (
                  <div
                    key={c.id}
                    className="p-4 rounded-2xl border space-y-1"
                    style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="font-extrabold text-sm" style={{ color: 'var(--brand-ink)' }}>
                      {idx + 1}. {c.heading}
                    </div>
                    <p className="text-sm">{c.body}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ================================================================= */}
      {/* TAB 4: Active Recall (Hides answer; user responds in own words)    */}
      {/* ================================================================= */}
      {activeTab === 'recall' && recallCard && (
        <section
          className="p-5 sm:p-6 rounded-[28px] border space-y-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase" style={{ color: 'var(--brand-ink)' }}>
              Ενεργή Ανάκληση ({recallCardIdx + 1}/{notesCards.length})
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={recallCardIdx === 0}
                onClick={() => {
                  setRecallCardIdx((i) => Math.max(0, i - 1));
                  setRecallAnswer('');
                  setRecallEval(null);
                }}
                className="px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Προηγ.
              </button>
              <button
                type="button"
                disabled={recallCardIdx + 1 >= notesCards.length}
                onClick={() => {
                  setRecallCardIdx((i) => Math.min(notesCards.length - 1, i + 1));
                  setRecallAnswer('');
                  setRecallEval(null);
                }}
                className="px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Επόμ.
              </button>
            </div>
          </div>

          <div className="p-4 rounded-2xl" style={{ backgroundColor: 'var(--tile-lost-bg)' }}>
            <div className="text-xs font-bold opacity-75">Η απάντηση είναι κρυμμένη. Πες με δικά σου λόγια:</div>
            <h2 className="text-xl font-extrabold mt-1" style={{ color: 'var(--brand-ink)' }}>
              {recallCard.heading}
            </h2>
          </div>

          <textarea
            rows={4}
            value={recallAnswer}
            onChange={(e) => setRecallAnswer(e.target.value)}
            placeholder="Γράψε ή πες φωνητικά ό,τι θυμάσαι με δικά σου λόγια..."
            className="w-full p-4 rounded-2xl border text-base"
            style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
          />

          <div className="flex items-center justify-between gap-2">
            <VoiceRecorderButton
              variant="green-pill"
              label="Απάντηση με φωνή"
              onTranscript={(t) => setRecallAnswer((p) => (p ? `${p} ${t}` : t))}
            />
            <button
              type="button"
              onClick={handleEvaluateRecall}
              disabled={recallBusy || !recallAnswer.trim()}
              className="min-h-[56px] px-6 rounded-2xl text-sm font-extrabold cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              {recallBusy ? 'Έλεγχος...' : 'Έλεγχος Ανάκλησης'}
            </button>
          </div>

          {recallEval && (
            <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
              <p className="text-sm font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                {recallEval.encouragingFeedback}
              </p>

              <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 space-y-1">
                <div className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                  Τι θυμήθηκες σωστά:
                </div>
                <ul className="text-sm space-y-0.5">
                  {recallEval.recalledCorrectly.map((r, i) => (
                    <li key={i}>✓ {r}</li>
                  ))}
                </ul>
              </div>

              {recallEval.missedPoints.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 space-y-1">
                  <div className="text-xs font-extrabold text-amber-800 dark:text-amber-300">
                    Σημεία που έμειναν για συμπλήρωση:
                  </div>
                  <ul className="text-sm space-y-0.5">
                    {recallEval.missedPoints.map((m, i) => (
                      <li key={i}>• {m}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="p-3.5 rounded-2xl text-sm" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                <strong>Σύνοψη αναφοράς:</strong> {recallEval.modelSummary}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ================================================================= */}
      {/* TAB 5: Quizzes («Τεστάκια» — mode-adapted)                         */}
      {/* ================================================================= */}
      {activeTab === 'quiz' && (
        <section className="space-y-4">
          <div
            className="p-5 rounded-[26px] border space-y-3"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <h2 className="text-lg font-extrabold" style={{ color: 'var(--brand-ink)' }}>
              {isElementary
                ? 'Τεστάκι με Εικόνες & Αστέρια'
                : profile.mode === 'kids_highschool'
                ? 'Τεστάκι Γυμνασίου-Λυκείου (Πολλαπλής, Αντιστοίχιση, Σύντομη)'
                : 'Πανεπιστημιακό Τεστάκι με Υποχρεωτικές Επεξηγήσεις'}
            </h2>
            <button
              type="button"
              onClick={handleGenerateQuiz}
              disabled={quizBusy}
              className="w-full min-h-[64px] rounded-2xl text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              {quizBusy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
              <span>{quizBusy ? 'Ετοιμάζω το τεστάκι...' : 'Δημιουργία Τεστ από τις Σημειώσεις'}</span>
            </button>
          </div>

          {quizData && (
            <div className="space-y-4">
              {quizData.questions.map((q, idx) => {
                const chosen = quizAnswers[q.id] || '';
                const isRight =
                  chosen.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();

                return (
                  <article
                    key={q.id}
                    className="p-5 rounded-[24px] border space-y-3"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                        {idx + 1}. {q.prompt}
                      </h3>
                      {isElementary && q.symbolHint && (
                        <AacPictogram
                          text={q.symbolHint}
                          symbolSet={profile.aacSymbolSet || 'arasaac'}
                          theme={profile.visualTheme}
                          localOnlyMode={profile.localOnlyMode}
                          size="sm"
                        />
                      )}
                    </div>

                    {q.options && q.options.length > 0 ? (
                      <div className="space-y-2">
                        {q.options.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                            className="w-full min-h-[52px] p-3.5 rounded-2xl border-2 text-left text-sm font-bold cursor-pointer"
                            style={{
                              backgroundColor: chosen === opt ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                              borderColor: chosen === opt ? 'var(--tile-guide-sub)' : 'transparent',
                            }}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={chosen}
                        onChange={(e) => setQuizAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                        placeholder="Γράψε τη σύντομη απάντησή σου..."
                        className="w-full p-3.5 rounded-2xl border text-sm"
                        style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                      />
                    )}

                    {quizSubmitted && (
                      <div
                        className="p-3.5 rounded-2xl text-sm space-y-1 border"
                        style={{
                          backgroundColor: isRight ? '#ECFDF5' : '#FEF3C7',
                          borderColor: isRight ? '#10B981' : '#F59E0B',
                          color: '#1F2937',
                        }}
                      >
                        <div className="font-extrabold flex items-center gap-1.5">
                          {isRight ? (
                            <>
                              {isElementary && <Star className="w-4 h-4 fill-amber-400 text-amber-500" />}
                              <span>Σωστά!</span>
                            </>
                          ) : (
                            <span>Σωστή απάντηση: {q.correctAnswer}</span>
                          )}
                        </div>
                        <p className="text-xs font-semibold">
                          <strong>Επεξήγηση:</strong> {q.explanation}
                        </p>
                      </div>
                    )}
                  </article>
                );
              })}

              {!quizSubmitted && (
                <button
                  type="button"
                  onClick={() => {
                    setQuizSubmitted(true);
                    onRecordAchievement(`Ολοκλήρωσα τεστάκι: ${quizData.title}`, 'study');
                    onSetBuddyReaction('happy');
                  }}
                  className="w-full min-h-[72px] rounded-2xl text-base font-extrabold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                >
                  Έλεγχος Απαντήσεων & Επεξηγήσεις
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* ================================================================= */}
      {/* TAB 6: Step-by-Step Solver (strictly 1 step at a time)             */}
      {/* ================================================================= */}
      {activeTab === 'solver' && (
        <section className="space-y-4">
          <div
            className="p-5 rounded-[26px] border space-y-3.5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <h2 className="text-lg font-extrabold" style={{ color: 'var(--brand-ink)' }}>
              Επίλυση Άσκησης Βήμα-Βήμα
            </h2>
            <textarea
              rows={3}
              value={solverInput}
              onChange={(e) => setSolverInput(e.target.value)}
              placeholder="Γράψε την άσκηση (π.χ. Λύσε την εξίσωση 2x + 6 = 14) ή ανέβασε φωτογραφία..."
              className="w-full p-4 rounded-2xl border text-sm"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            />
            <div className="flex flex-wrap gap-2">
              <input
                ref={solverFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    const enc = await fileToEncodedMedia(f, 'document');
                    setSolverFile(enc);
                  }
                }}
              />
              <button
                type="button"
                onClick={() => solverFileRef.current?.click()}
                className="px-4 py-2.5 rounded-2xl border text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5"
                style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
              >
                <Upload className="w-4 h-4" />
                <span>{solverFile ? `Φωτό: ${solverFile.name}` : 'Φωτογραφία Άσκησης'}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={handleSolveProblem}
              disabled={solverBusy}
              className="w-full min-h-[68px] rounded-2xl text-base font-extrabold cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              {solverBusy ? 'Ετοιμάζω το 1ο βήμα...' : 'Επίλυση Βήμα-Βήμα'}
            </button>
          </div>

          {/* Strictly render ONLY solverResult.steps[solverStepIdx] */}
          {solverResult && solverResult.steps[solverStepIdx] && (
            <article
              className="p-6 rounded-[28px] border-2 space-y-4 adaptive-prose"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--accent-primary)' }}
              aria-live="polite"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="px-3.5 py-1 rounded-full text-xs font-extrabold font-mono-tabular"
                  style={{ backgroundColor: 'var(--tile-guide-bg)', color: 'var(--tile-guide-sub)' }}
                >
                  ΒΗΜΑ {solverStepIdx + 1} ΑΠΟ {solverResult.steps.length}
                </span>
                <ReadAloudButton
                  compact
                  text={`${solverResult.steps[solverStepIdx].title}. ${solverResult.steps[solverStepIdx].explanation}`}
                  label="Άκουσε"
                />
              </div>

              <h3 className="text-xl font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                {solverResult.steps[solverStepIdx].title}
              </h3>

              <p className="text-base leading-relaxed">
                {solverResult.steps[solverStepIdx].explanation}
              </p>

              {solverResult.steps[solverStepIdx].formulaOrKey && (
                <div
                  className="p-3.5 rounded-2xl font-mono-tabular font-extrabold text-sm"
                  style={{ backgroundColor: 'var(--bg-subtle)' }}
                >
                  {solverResult.steps[solverStepIdx].formulaOrKey}
                </div>
              )}

              {showSimplerForStep[solverStepIdx] && (
                <div className="p-4 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-300 text-sm space-y-1">
                  <div className="font-extrabold text-sky-900 dark:text-sky-200">
                    Πιο απλή εξήγηση:
                  </div>
                  <p>{showSimplerForStep[solverStepIdx]}</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={simplifyingStep}
                  onClick={handleRequestSimplerSolverStep}
                  className="min-h-[64px] px-4 rounded-2xl border-2 text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: '#E0F2FE',
                    borderColor: '#38BDF8',
                    color: '#075985',
                  }}
                >
                  <HelpCircle className="w-4 h-4 shrink-0" />
                  <span>{simplifyingStep ? 'Απλοποιεί...' : 'Δεν το κατάλαβα'}</span>
                </button>

                {solverStepIdx + 1 < solverResult.steps.length ? (
                  <button
                    type="button"
                    onClick={() => setSolverStepIdx((i) => i + 1)}
                    className="min-h-[64px] px-4 rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                  >
                    <span>Επόμενο βήμα</span>
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onRecordAchievement(`Έλυσα άσκηση βήμα-βήμα`, 'study');
                      onSetBuddyReaction('happy');
                    }}
                    className="min-h-[64px] px-4 rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: 'var(--tile-guide-sub)', color: '#FFFFFF' }}
                  >
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Ολοκλήρωσα ✓</span>
                  </button>
                )}
              </div>

              {solverStepIdx + 1 === solverResult.steps.length && (
                <div
                  className="p-4 rounded-2xl text-sm font-extrabold"
                  style={{ backgroundColor: 'var(--tile-guide-bg)', color: 'var(--tile-guide-sub)' }}
                >
                  Τελικό αποτέλεσμα: {solverResult.finalAnswer}
                </div>
              )}
            </article>
          )}
        </section>
      )}
    </div>
  );
}
