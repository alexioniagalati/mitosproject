export type VisualTheme = 'light' | 'calm' | 'dark' | 'high-contrast';
export type StepGranularity = 'standard' | 'small' | 'micro';
export type LanguageLevel = 'standard' | 'clear' | 'very-simple';
export type FontChoice = 'atkinson' | 'nunito' | 'system';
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
  | 'survey';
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

export interface AccessibilityProfile {
  hasCompletedSetup: boolean;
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
}

export const DEFAULT_PROFILE: AccessibilityProfile = {
  hasCompletedSetup: false,
  difficulties: ['focus'],
  visualTheme: 'light',
  fontFamily: 'atkinson',
  easyReading: true,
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

  surveyConsent: false,
  surveyAnswers: {},

  timerEnabled: true,
  defaultTimerMinutes: 15,
  alertSound: false,
  alertScreenFlash: true,
  alertVibration: true,

  privacyCameraTapOnly: true,
  privacyMicRecordingOnly: true,
  privacyMediaSharedOnly: true,
  privacyAutoDeleteMedia: true,
  localOnlyMode: false,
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
