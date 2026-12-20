export type VisualTheme = 'light' | 'calm' | 'dark' | 'high-contrast';
export type StepGranularity = 'standard' | 'small' | 'micro';
export type LanguageLevel = 'standard' | 'clear' | 'very-simple';
export type FontChoice = 'atkinson' | 'nunito' | 'system';
export type AacSymbolSet = 'arasaac' | 'mulberry' | 'custom' | 'off';
export type TimerDuration = 15 | 25 | 0; // 0 = Ελεύθερο
export type DifficultyId = 'vision' | 'hearing' | 'motor' | 'focus';

export type MitosMode =
  | 'kids_elementary'
  | 'kids_highschool'
  | 'university'
  | 'elderly'
  | 'workers'
  | 'parents'
  | 'general';

export type UserRole = 'self' | 'caregiver';

export type DisplayFontSize = 'normal' | 'large' | 'xlarge';
export type DisplaySpacing = 'normal' | 'comfortable';
export type DisplayFontFamily = 'clean' | 'bold_clear';
export type DisplayThemeContrast = 'light' | 'cream' | 'dark' | 'high_contrast';
export type NotesFormat = 'bullets' | 'cards' | 'paragraphs' | 'images_bold';

export interface DisplayPrefs {
  font_size: DisplayFontSize;
  spacing: DisplaySpacing;
  font_family: DisplayFontFamily;
  theme_contrast: DisplayThemeContrast;
  notes_format: NotesFormat;
  freeTextPreferenceNote?: string;
}

export const DEFAULT_DISPLAY_PREFS: DisplayPrefs = {
  font_size: 'normal',
  spacing: 'normal',
  font_family: 'clean',
  theme_contrast: 'light',
  notes_format: 'bullets',
  freeTextPreferenceNote: '',
};

export type PriorityDomainId =
  | 'health'
  | 'family'
  | 'work_study'
  | 'home'
  | 'pet'
  | 'leisure';

export const DEFAULT_PRIORITIES: PriorityDomainId[] = [
  'health',
  'family',
  'work_study',
  'home',
  'pet',
  'leisure',
];

export type AnchorCategory = 'meds' | 'pet_kids' | 'routine';

export interface RecurringAnchor {
  id: string;
  title: string;
  time: string; // e.g. "09:00" or "Μετά το πρωινό"
  category: AnchorCategory;
  days?: string[];
  photoDataUrl?: string;
}

export interface MedicationItem {
  id: string;
  name: string;
  timeOrContext: string;
  photoDataUrl?: string;
  priority: 'CRITICAL';
  takenDates: string[]; // ISO YYYY-MM-DD dates when taken
}

export type SymbolPackChoice = 'default' | 'custom_symbols' | 'home_photos';

export interface HomePhotoItem {
  id: string;
  label: string;
  dataUrl: string;
  createdAt: string;
}

export type DailyTaskStatus = 'pending' | 'done' | 'skipped' | 'tomorrow';

export interface DailyTaskItem {
  id: string;
  title: string;
  priority: 'CRITICAL' | 'high' | 'normal' | 'bonus';
  domain?: PriorityDomainId;
  timeSlot?: string;
  estimatedMinutes: number;
  status: DailyTaskStatus;
  isCritical?: boolean;
  medicationId?: string;
  anchorId?: string;
  photoDataUrl?: string;
  createdAt: string;
  completedAt?: string;
}

export type BuddyReaction =
  | 'neutral'
  | 'thumbs_up'
  | 'happy'
  | 'sad_empathetic'
  | 'calm'
  | 'reminder_wave';

export interface AchievementRecord {
  id: string;
  label: string;
  timestamp: string; // ISO
  kind: 'step' | 'task' | 'med' | 'checkin' | 'study' | 'anchor';
}

export interface SosContact {
  id: string;
  name: string;
  phone: string;
  relation: string;
}

export type CaregiverShareLevel = 'full' | 'essentials_only';
export type LocationTrackingMode = 'off' | 'sos_inactivity' | 'live';

export interface SharedLocationSnapshot {
  lat: number;
  lng: number;
  accuracyMeters?: number;
  updatedAt: string;
  label?: string;
}

export interface CaregiverNotification {
  id: string;
  type: 'sos' | 'inactivity_sos' | 'location_change' | 'praise' | 'info';
  message: string;
  createdAt: string;
  location?: SharedLocationSnapshot;
  acknowledged?: boolean;
}

export interface JointStudyConstraints {
  startWindow: string; // e.g. "16:00"
  endWindow: string; // e.g. "18:30"
  totalRequiredMinutes: number;
  preferredTimerPreset: '15_5' | '25_5';
  subjects: string[];
}

export interface CaregiverConfig {
  enabled: boolean;
  isPaired: boolean;
  isMinorOrVulnerable: boolean;
  pinHash: string | null;
  pairCode: string | null;
  pairedCaregiverName?: string;
  sosContacts: SosContact[];
  shareLevel: CaregiverShareLevel;
  locationMode: LocationTrackingMode;
  locationDisclosureAccepted: boolean;
  lastLocation: SharedLocationSnapshot | null;
  inactivityThresholdMinutes: number;
  lastActivityAt: string;
  notifications: CaregiverNotification[];
  jointStudyConstraints: JointStudyConstraints;
}

export const DEFAULT_CAREGIVER_CONFIG: CaregiverConfig = {
  enabled: false,
  isPaired: false,
  isMinorOrVulnerable: false,
  pinHash: null,
  pairCode: null,
  pairedCaregiverName: '',
  sosContacts: [],
  shareLevel: 'essentials_only',
  locationMode: 'sos_inactivity',
  locationDisclosureAccepted: false,
  lastLocation: null,
  inactivityThresholdMinutes: 180,
  lastActivityAt: new Date().toISOString(),
  notifications: [],
  jointStudyConstraints: {
    startWindow: '16:30',
    endWindow: '18:30',
    totalRequiredMinutes: 60,
    preferredTimerPreset: '15_5',
    subjects: ['Μαθηματικά', 'Γλώσσα'],
  },
};

export type AppView =
  | 'home'
  | 'start' // Button 1: active_step_view
  | 'active-task' // Button 2: active_task_view
  | 'schedule' // Button 3: full_schedule_view
  | 'mode-module' // Button 4: Study / Focus / Companion module
  | 'buddy'
  | 'caregiver'
  | 'personalise'
  | 'privacy'
  | 'lift-me-up'
  // Legacy aliases retained so deep links or internal callers never break
  | 'read'
  | 'lost'
  | 'todo'
  | 'survey';

export type EnergyLevel = 'low' | 'medium' | 'high';

export interface GroceryItem {
  id: string;
  name: string;
  quantity?: string;
  checked: boolean;
  photoDataUrl?: string;
  addedBy?: string;
  createdAt: string;
}

export interface TrackedHabitItem {
  id: string;
  label: string;
  completedDates: string[]; // ISO YYYY-MM-DD
}

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
  createdAt: string;
}

export type AccountAuthMethod = 'username' | 'pair_code' | 'email' | 'phone' | 'google';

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
  goalText: 'Να νιώθω ότι η μέρα μου είναι διαχειρίσιμη',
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
  hasAuthenticated: boolean;
  account: UserAccountProfile | null;
  rememberMe: boolean;

  // New 7-step Mitos onboarding & daily engine fields
  role: UserRole;
  mode: MitosMode;
  display_prefs: DisplayPrefs;
  modeAnswers: Record<string, string>;
  priorities: PriorityDomainId[];
  recurring_anchors: RecurringAnchor[];
  takesMedications: boolean;
  medications: MedicationItem[];
  symbolPackChoice: SymbolPackChoice;
  homePhotos: HomePhotoItem[];
  dailyTasks: DailyTaskItem[];
  groceryItems: GroceryItem[];
  trackedHabits: TrackedHabitItem[];
  energy_level: EnergyLevel;
  lowEnergyDates: string[]; // YYYY-MM-DD dates when user chose low energy
  achievements48h: AchievementRecord[];
  caregiver: CaregiverConfig;

  // Legacy/derived accessibility properties retained for full compatibility with existing TTS/AI/HFA
  difficulties: DifficultyId[];
  visualTheme: VisualTheme;
  fontFamily: FontChoice;
  easyReading: boolean;
  fontScale: number;
  wordSpacing: number;
  letterSpacing: number;
  lineHeight: number;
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

  userContext: string;
  surveyConsent: boolean;
  surveyAnswers: Record<string, string>;

  timerEnabled: boolean;
  defaultTimerMinutes: TimerDuration;
  alertSound: boolean;
  alertScreenFlash: boolean;
  alertVibration: boolean;

  privacyCameraTapOnly: boolean;
  privacyMicRecordingOnly: boolean;
  privacyMediaSharedOnly: boolean;
  privacyAutoDeleteMedia: boolean;
  localOnlyMode: boolean;

  hfaLearningConsent: boolean;
  hfaRawTextConsent: boolean;
  hfaEligibleFields: HfaAdaptiveField[];

  buddyCustomization: BuddyCustomization;
  liftMeUp: LiftMeUpPreferences;
}

export const DEFAULT_PROFILE: AccessibilityProfile = {
  hasCompletedSetup: false,
  hasAuthenticated: false,
  account: null,
  rememberMe: true,

  role: 'self',
  mode: 'general',
  display_prefs: { ...DEFAULT_DISPLAY_PREFS },
  modeAnswers: {},
  priorities: [...DEFAULT_PRIORITIES],
  recurring_anchors: [],
  takesMedications: false,
  medications: [],
  symbolPackChoice: 'default',
  homePhotos: [],
  dailyTasks: [],
  groceryItems: [],
  trackedHabits: [],
  energy_level: 'medium',
  lowEnergyDates: [],
  achievements48h: [],
  caregiver: { ...DEFAULT_CAREGIVER_CONFIG },

  difficulties: [],
  visualTheme: 'light',
  fontFamily: 'atkinson',
  easyReading: false,
  fontScale: 1,
  wordSpacing: 0,
  letterSpacing: 0,
  lineHeight: 1.4,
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
  alertScreenFlash: true,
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

// Study Enhancements (Batch 4)
export interface ActiveRecallEvaluation {
  recalledCorrectly: string[];
  missedPoints: string[];
  encouragingFeedback: string;
  modelSummary: string;
}

export interface StudyQuizQuestion {
  id: string;
  type: 'multiple_choice' | 'matching' | 'short_answer' | 'visual_kids';
  prompt: string;
  options?: string[];
  correctAnswer: string;
  matchingPairs?: Array<{ left: string; right: string }>;
  explanation: string;
  symbolHint?: string;
}

export interface StudyQuizResponse {
  title: string;
  questions: StudyQuizQuestion[];
}

export interface StudySolverStep {
  stepNumber: number;
  title: string;
  explanation: string;
  simplerExplanation?: string;
  formulaOrKey?: string;
}

export interface StudySolverResponse {
  problemSummary: string;
  steps: StudySolverStep[];
  finalAnswer: string;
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
