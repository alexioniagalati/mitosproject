export type VisualTheme = 'light' | 'calm' | 'dark' | 'high-contrast';
export type StepGranularity = 'standard' | 'small' | 'micro';
export type LanguageLevel = 'standard' | 'clear' | 'very-simple';
export type FontChoice = 'atkinson' | 'nunito' | 'system';
export type AacSymbolSet = 'arasaac' | 'mulberry' | 'custom' | 'off';
export type TimerDuration = 15 | 25 | 0; // 0 = Ελεύθερο (step-based / free)
export type DifficultyId = 'vision' | 'hearing' | 'motor' | 'focus';
export type AppView =
  | 'home'
  | 'start'
  | 'read'
  | 'lost'
  | 'todo'
  | 'buddy'
  | 'personalise'
  | 'privacy'
  | 'survey'
  | 'lift-me-up';
export type EnergyLevel = 'low' | 'medium' | 'high';

export interface SurveyQuestion {
  id: string;
  topicBadge: string;
  question: string;
  placeholder: string;
}

export const SURVEY_QUESTIONS: SurveyQuestion[] = [
  {
    id: 'q1',
    topicBadge: '1. Διάβασμα & κείμενα',
    question: '«Τι σε κουράζει ή σε δυσκολεύει περισσότερο όταν ανοίγεις ένα μεγάλο κείμενο στην οθόνη;»',
    placeholder: 'π.χ. Μικρά γράμματα, μεγάλες παράγραφοι χωρίς διάλειμμα, δύσκολες λέξεις...',
  },
  {
    id: 'q2',
    topicBadge: '2. Εκκίνηση δουλειάς',
    question: '«Τι συνήθως σε μπλοκάρει μπροστά σε μια μεγάλη δουλειά ή ακαταστασία;»',
    placeholder: 'π.χ. Δεν ξέρω από πού να αρχίσω, με αγχώνει το σύνολο...',
  },
  {
    id: 'q3',
    topicBadge: '3. Ερεθίσματα οθόνης',
    question: '«Τι σε βοηθάει να συγκεντρωθείς και τι σου αποσπά την προσοχή;»',
    placeholder: 'π.χ. Ήρεμα χρώματα χωρίς κινήσεις, ένα στοιχείο κάθε φορά...',
  },
  {
    id: 'q4',
    topicBadge: '4. Επικοινωνία',
    question: '«Πώς προτιμάς να εξηγείται μια οδηγία ή ένα νέο θέμα (αναλυτικά ή συνοπτικά);»',
    placeholder: 'π.χ. Με πολύ σύντομες προτάσεις και ένα καθημερινό παράδειγμα...',
  },
  {
    id: 'q5',
    topicBadge: '5. Χρόνος & πίεση',
    question: '«Πώς νιώθεις όταν βλέπεις χρονόμετρα ή προθεσμίες στη συγκέντρωση;»',
    placeholder: 'π.χ. Με βοηθούν ήπια διαστήματα 15 λεπτών, ή προτιμώ χωρίς αντίστροφη μέτρηση...',
  },
  {
    id: 'q6',
    topicBadge: '6. Σημερινή ενέργεια',
    question: '«Πώς θα περιέγραφες την ενέργεια και τη διάθεσή σου τώρα;»',
    placeholder: 'π.χ. Λίγο κουρασμένος/η αλλά θέλω να κάνω ένα μικρό πρώτο βήμα...',
  },
];

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
  createdAt: string;
}

export type AccountAuthMethod = 'email' | 'phone' | 'google';

export interface UserAccountProfile {
  method: AccountAuthMethod;
  identifier: string;
  displayName?: string;
  rememberMe: boolean;
  createdAt: string;
}

export type BuddyPresetColor = 'lilac' | 'sky' | 'sage' | 'custom';
export type BuddyAccessoryCategory = 'headwear' | 'eyewear' | 'masks' | 'extras';
export type BuddyColorPart = 'buddy' | 'headwear' | 'eyewear' | 'masks' | 'extras';

export interface BuddyCustomization {
  colorPreset: BuddyPresetColor;
  customColors: {
    buddy: string;
    headwear?: string;
    eyewear?: string;
    masks?: string;
    extras?: string;
  };
  recentColors: string[];
  headwear: string | null;
  eyewear: string | null;
  mask: string | null;
  extra: string | null;
}

export const DEFAULT_BUDDY_CUSTOMIZATION: BuddyCustomization = {
  colorPreset: 'lilac',
  customColors: {
    buddy: '#C4B7DE',
  },
  recentColors: ['#E6B49C', '#95B5A1', '#A58ABF', '#BBD4EA', '#E8B8C8', '#E7CF86'],
  headwear: null,
  eyewear: null,
  mask: null,
  extra: null,
};

export type LiftMeUpTone = 'gentle' | 'direct' | 'playful';
export type LiftMeUpMode = 'reassurance' | 'motivation' | 'one-small-step';

export interface LiftMeUpFeedbackEntry {
  mode: LiftMeUpMode;
  tone: LiftMeUpTone;
  headline: string;
  timestamp: string;
}

export interface LiftMeUpPreferences {
  useGoal: boolean;
  goalText: string;
  useWhatFeelsHard: boolean;
  whatFeelsHardText: string;
  useInterests: boolean;
  interestsText: string;
  useSmallWins: boolean;
  smallWins: string[];
  preferredTone: LiftMeUpTone;
  helpfulHistory: LiftMeUpFeedbackEntry[];
}

export const DEFAULT_LIFT_ME_UP: LiftMeUpPreferences = {
  useGoal: true,
  goalText: 'Να νιώθω ότι η μελέτη είναι διαχειρίσιμη',
  useWhatFeelsHard: true,
  whatFeelsHardText: 'Το ξεκίνημα είναι το πιο δύσκολο',
  useInterests: false,
  interestsText: '',
  useSmallWins: false,
  smallWins: [],
  preferredTone: 'gentle',
  helpfulHistory: [],
};

export type HfaAdaptiveField =
  | 'languageLevel'
  | 'includeExamples'
  | 'includeGlossary'
  | 'highlightKeyConcepts'
  | 'avoidDoubleNegatives'
  | 'literalLanguage';

export const DEFAULT_HFA_ELIGIBLE_FIELDS: HfaAdaptiveField[] = [
  'languageLevel',
  'includeExamples',
  'includeGlossary',
  'highlightKeyConcepts',
  'avoidDoubleNegatives',
  'literalLanguage',
];

export interface AccessibilityProfile {
  hasCompletedSetup: boolean;
  account: UserAccountProfile | null;
  rememberMe: boolean;
  difficulties: DifficultyId[];
  visualTheme: VisualTheme;
  fontFamily: FontChoice;
  easyReading: boolean;
  fontScale: number; // 1.0 to 1.35
  wordSpacing: number; // 0 to 0.25 (em)
  letterSpacing: number; // 0 to 0.08 (em)
  lineHeight: number; // 1.5 to 2.1
  reduceMotion: boolean;
  readingGuide: boolean;
  simplifiedInterface: boolean;
  colorBlindSupport: boolean;
  highlightKeyConcepts: boolean;
  avoidDoubleNegatives: boolean;
  literalLanguage: boolean;
  includeExamples: boolean;
  includeGlossary: boolean;
  autoReadAloud: boolean;
  stepGranularity: StepGranularity;
  languageLevel: LanguageLevel;
  buddyEnabled: boolean;
  aacSymbolSet: AacSymbolSet;

  // User life/study/work profile context (e.g. "Φοιτητής στο Χημικό, 1ο έτος")
  userContext: string;

  // 6-question Personalization Survey
  surveyConsent: boolean;
  surveyAnswers: Record<string, string>;

  // Task Timer & Sensory Alerts (Personalise Screen 2)
  timerEnabled: boolean;
  defaultTimerMinutes: TimerDuration;
  alertSound: boolean;
  alertScreenFlash: boolean;
  alertVibration: boolean;

  // Privacy & Data Controls (Privacy_Data_01)
  privacyCameraTapOnly: boolean;
  privacyMicRecordingOnly: boolean;
  privacyMediaSharedOnly: boolean;
  privacyAutoDeleteMedia: boolean;
  localOnlyMode: boolean;

  // @mitosteam/hfa-safe explicit opt-in controls (strictly separate from surveyConsent)
  hfaLearningConsent: boolean;
  hfaRawTextConsent: boolean;
  hfaEligibleFields: HfaAdaptiveField[];

  // Customize My Buddy wardrobe & custom colours
  buddyCustomization: BuddyCustomization;

  // Lift me up personalised encouragement preferences
  liftMeUp: LiftMeUpPreferences;
}

export const DEFAULT_PROFILE: AccessibilityProfile = {
  hasCompletedSetup: false,
  account: null,
  rememberMe: false,
  difficulties: [],
  visualTheme: 'light',
  fontFamily: 'atkinson',
  easyReading: false,
  fontScale: 1,
  wordSpacing: 0,
  letterSpacing: 0,
  lineHeight: 1.65,
  reduceMotion: false,
  readingGuide: false,
  simplifiedInterface: false,
  colorBlindSupport: false,
  highlightKeyConcepts: true,
  avoidDoubleNegatives: true,
  literalLanguage: false,
  includeExamples: true,
  includeGlossary: true,
  autoReadAloud: false,
  stepGranularity: 'small',
  languageLevel: 'clear',
  buddyEnabled: true,
  aacSymbolSet: 'arasaac',

  userContext: '',
  surveyConsent: false,
  surveyAnswers: {},

  timerEnabled: true,
  defaultTimerMinutes: 15,
  alertSound: false,
  alertScreenFlash: false,
  alertVibration: true,

  privacyCameraTapOnly: true,
  privacyMicRecordingOnly: true,
  privacyMediaSharedOnly: true,
  privacyAutoDeleteMedia: true,
  localOnlyMode: false,

  hfaLearningConsent: false,
  hfaRawTextConsent: false,
  hfaEligibleFields: [...DEFAULT_HFA_ELIGIBLE_FIELDS],

  buddyCustomization: { ...DEFAULT_BUDDY_CUSTOMIZATION },
  liftMeUp: { ...DEFAULT_LIFT_ME_UP },
};

export interface ProfilePreset {
  id: string;
  label: string;
  description: string;
  patch: Partial<AccessibilityProfile>;
}

// Strictly functional needs — never medical stereotypes
export const FUNCTIONAL_PRESETS: ProfilePreset[] = [
  {
    id: 'readable-text',
    label: 'Ευανάγνωστο κείμενο',
    description: 'Μεγαλύτερα γράμματα, αυξημένα διαστήματα λέξεων και καθαρές, σύντομες προτάσεις.',
    patch: {
      fontFamily: 'atkinson',
      easyReading: true,
      fontScale: 1.15,
      wordSpacing: 0.14,
      letterSpacing: 0.04,
      lineHeight: 1.9,
      readingGuide: true,
      highlightKeyConcepts: true,
      avoidDoubleNegatives: true,
      languageLevel: 'very-simple',
      includeGlossary: true,
    },
  },
  {
    id: 'low-stimulation',
    label: 'Χαμηλά οπτικά ερεθίσματα',
    description: 'Ήπιο φόντο χαμηλής λάμψης, χωρίς κινήσεις και πιο ήσυχη διάταξη.',
    patch: {
      visualTheme: 'calm',
      reduceMotion: true,
      simplifiedInterface: true,
      literalLanguage: true,
      avoidDoubleNegatives: true,
      languageLevel: 'clear',
      aacSymbolSet: 'mulberry',
    },
  },
  {
    id: 'micro-steps',
    label: 'Πολύ μικρά βήματα',
    description: 'Διάσπαση κάθε εργασίας σε μικροσκοπικές ενέργειες 1–2 λεπτών χωρίς λίστες.',
    patch: {
      stepGranularity: 'micro',
      highlightKeyConcepts: true,
      includeExamples: true,
      languageLevel: 'clear',
      aacSymbolSet: 'arasaac',
    },
  },
  {
    id: 'color-contrast',
    label: 'Υποστήριξη χρωμάτων & αντίθεσης',
    description: 'Υψηλή αντίθεση, λεκτικές ενδείξεις χρωμάτων και εργαλεία αναγνώρισης χρώματος.',
    patch: {
      visualTheme: 'high-contrast',
      fontScale: 1.15,
      colorBlindSupport: true,
      highlightKeyConcepts: true,
      aacSymbolSet: 'mulberry',
    },
  },
  {
    id: 'audio-first',
    label: 'Φωνητική υποστήριξη',
    description: 'Αυτόματη φωνητική ανάγνωση καρτών και βημάτων, με καθαρή δομή.',
    patch: {
      autoReadAloud: true,
      fontScale: 1.1,
      lineHeight: 1.75,
      languageLevel: 'clear',
    },
  },
];

// Mode 1: Task Decomposition
export interface TaskStep {
  id: string;
  title: string;
  instruction: string;
  estimatedMinutes: number;
  objectFocus?: string;
  tip?: string;
  isMicroStep?: boolean;
  parentStepTitle?: string;
}

export interface TaskPlanResponse {
  detectedContext: string;
  reassurance: string;
  steps: TaskStep[];
}

// Mode 2: Adaptive Information Cards
export interface GlossaryTerm {
  term: string;
  explanation: string;
}

export interface AdaptiveCard {
  id: string;
  heading: string;
  body: string;
  bulletPoints?: string[];
  keyConcepts: string[];
  example?: string;
  glossary: GlossaryTerm[];
  originalExcerpt: string;
}

export interface AdaptiveCardsResponse {
  documentTitle: string;
  summaryLine: string;
  originalExtractedText: string;
  cards: AdaptiveCard[];
}

// Mode 3: Cognitive Offloading & Prioritization
export interface ClarifyingQuestion {
  id: string;
  question: string;
  options: string[];
}

export interface PriorityTask {
  id: string;
  title: string;
  whyNow: string;
  firstAction: string;
  estimatedMinutes: number;
  effort: 'χαμηλή' | 'μέτρια' | 'υψηλή';
  urgency: 'άμεσο' | 'σύντομα' | 'όταν μπορείς';
  deadlineNote?: string;
  dependencies?: string;
}

export interface PrioritizeResponse {
  acknowledgement: string;
  clarifyingQuestions: ClarifyingQuestion[];
  topPriority: PriorityTask;
  queuedItems: PriorityTask[];
}

export type WeekdayId = 'Δευτέρα' | 'Τρίτη' | 'Τετάρτη' | 'Πέμπτη' | 'Παρασκευή' | 'Σάββατο' | 'Κυριακή';

export interface ProactiveMemoryQuestion {
  id: string;
  category: string;
  question: string;
  whySuggested: string;
  suggestedTaskTitle: string;
  suggestedDay?: string;
  estimatedMinutes: number;
}

export interface MemoryPromptsResponse {
  greeting: string;
  detectedProfileSummary: string;
  questions: ProactiveMemoryQuestion[];
}

export interface MemoryPromptAnswer {
  questionId: string;
  question: string;
  suggestedTaskTitle: string;
  answer: 'yes' | 'no' | 'already_done';
  extraNote?: string;
}

export interface WeeklyScheduleItem {
  id: string;
  title: string;
  timeSlot: 'Πρωί' | 'Μεσημέρι' | 'Απόγευμα' | 'Βράδυ';
  firstAction: string;
  estimatedMinutes: number;
  category: string;
  fromMemoryCheck?: boolean;
}

export interface WeeklyScheduleDay {
  day: string;
  focusNote: string;
  items: WeeklyScheduleItem[];
}

export interface WeeklyScheduleResponse {
  overview: string;
  gentleTip: string;
  days: WeeklyScheduleDay[];
}

// Mode 4: AI Desktop Buddy
export type BuddyMode =
  | 'general'
  | 'step_guide'
  | 'vision_nav'
  | 'color_assist'
  | 'captions'
  | 'friction';

export interface InspectedColor {
  hex: string;
  r: number;
  g: number;
  b: number;
  greekName: string;
  contrastWithWhite: number;
  contrastWithBlack: number;
  xPercent: number;
  yPercent: number;
  safeAlternatives: Array<{ hex: string; label: string }>;
}

export interface BuddyMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  nextSingleAction?: string;
  screenElements?: Array<{ label: string; purpose: string; locationHint: string }>;
  colorGuidance?: {
    identifiedColor: string;
    meaningInContext: string;
    alternativePalette: string[];
  };
  timestamp: string;
}

export interface FrictionReport {
  id: string;
  createdAt: string;
  serviceName: string;
  pageUrl: string;
  title: string;
  severity: 'Υψηλή' | 'Μεσαία' | 'Χαμηλή';
  wcagCriteria: string[];
  userImpact: string;
  stepsToReproduce: string[];
  suggestedFix: string;
  privacyNote: string;
  verifiedByUser: boolean;
}
