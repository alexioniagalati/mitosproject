export const MITOS_STORAGE_KEYS = {
  profile: "vima_a11y_profile_v1",
  todos: "mitos_todos_v1",
  feedback: "mitos_user_feedback_v1",
  frictionReports: "vima_friction_reports_v1",
} as const;

export const MITOS_SURVEY_QUESTION_IDS = ["q1", "q2", "q3", "q4", "q5", "q6"] as const;

export type MitosDifficulty = "vision" | "hearing" | "motor" | "focus";
export type MitosEnergy = "low" | "medium" | "high";
export type MitosStudyMode = "explain" | "cards" | "solve";
export type MitosBuddyMode = "general" | "step_guide" | "vision_nav" | "color_assist" | "captions";
export type MitosSentiment = "good" | "improve";
export type MitosVisualTheme = "light" | "calm" | "dark" | "high-contrast";
export type MitosFontFamily = "atkinson" | "nunito" | "system";
export type MitosLanguageLevel = "clear" | "very-simple";

/** Mirrors vima_a11y_profile_v1. hfaLearningConsent is a separate Mitos extension. */
export interface MitosProfile {
  hasCompletedSetup: boolean;
  difficulties: MitosDifficulty[];
  visualTheme: MitosVisualTheme;
  fontFamily: MitosFontFamily;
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
  stepGranularity: "small";
  languageLevel: MitosLanguageLevel;
  buddyEnabled: boolean;
  surveyConsent: boolean;
  surveyAnswers: Partial<Record<(typeof MITOS_SURVEY_QUESTION_IDS)[number], string>>;
  timerEnabled: boolean;
  defaultTimerMinutes: number;
  alertSound: boolean;
  alertScreenFlash: boolean;
  alertVibration: boolean;
  privacyCameraTapOnly: boolean;
  privacyMicRecordingOnly: boolean;
  privacyMediaSharedOnly: boolean;
  privacyAutoDeleteMedia: boolean;
  localOnlyMode: boolean;
  /** Explicit opt-in to server-side learning; never inferred from surveyConsent. */
  hfaLearningConsent?: boolean;
}

export type MitosFeature =
  | "task-guide"
  | "study-help"
  | "time-planner"
  | "todo-list"
  | "buddy"
  | "accessibility-report"
  | "general-feedback";

export type MitosSignal =
  | "task_step_completed"
  | "task_step_skipped"
  | "task_breakdown_requested"
  | "study_session_completed"
  | "study_card_simpler_requested"
  | "study_card_example_requested"
  | "priority_completed"
  | "priority_skipped"
  | "todo_completed"
  | "todo_reopened"
  | "buddy_helpful"
  | "buddy_not_helpful"
  | "feedback_submitted"
  | "friction_reported"
  | "friction_user_verified";

export interface MitosContext {
  energyLevel?: MitosEnergy;
  availableMinutes?: 15 | 45 | 120;
  studyMode?: MitosStudyMode;
  buddyMode?: MitosBuddyMode;
  detectedContext?: string;
  stepGranularity?: "small";
  languageLevel?: MitosLanguageLevel;
  timerEnabled?: boolean;
  defaultTimerMinutes?: number;
}

export interface StartTaskRequest {
  description?: string;
  imageBase64?: string;
  imageMimeType?: string;
  energyLevel: MitosEnergy;
  profile: MitosProfile;
}
export interface MitosTaskStep {
  id: string;
  title: string;
  instruction: string;
  estimatedMinutes?: number;
  isMicroStep?: boolean;
  parentStepTitle?: string;
}
export interface StartTaskResponse {
  steps: MitosTaskStep[];
  detectedContext?: string;
  [key: string]: unknown;
}
export interface BreakDownStepRequest {
  stepTitle: string;
  stepInstruction: string;
  context?: string;
  profile: MitosProfile;
}
export interface AdaptiveCardsRequest {
  text?: string;
  fileBase64?: string;
  fileMimeType?: string;
  studyMode: MitosStudyMode;
  profile: MitosProfile;
}
export interface MitosStudyCard {
  heading: string;
  body: string;
  keyConcepts?: string[];
  bulletPoints?: string[];
  example?: string;
  glossary?: Array<{ term: string; explanation: string }>;
  originalExcerpt?: string;
}
export interface AdaptiveCardsResponse {
  documentTitle: string;
  summaryLine: string;
  cards: MitosStudyCard[];
  [key: string]: unknown;
}
export interface SimplifyCardRequest {
  card: MitosStudyCard;
  mode: "simpler" | "example";
  profile: MitosProfile;
}
export interface PrioritizeRequest {
  brainDump: string;
  energyLevel: MitosEnergy;
  availableMinutes: 15 | 45 | 120;
  completedTitles: string[];
  skippedTitles: string[];
  profile: MitosProfile;
}
export interface PriorityItem {
  id: string;
  title: string;
  whyNow?: string;
  firstAction: string;
  estimatedMinutes?: number;
  urgency?: string;
}
export interface PrioritizeResponse {
  topPriority: PriorityItem;
  queuedItems?: PriorityItem[];
  [key: string]: unknown;
}
export interface BuddyAnalyzeRequest {
  message: string;
  history: Array<{ role: string; text: string }>;
  screenBase64?: string;
  screenMimeType?: string;
  mode: MitosBuddyMode;
  inspectedColor?: unknown;
  appContext?: string;
  profile: MitosProfile;
}
export interface FrictionReportRequest {
  serviceName: string;
  pageUrl: string;
  barrierDescription: string;
  screenBase64?: string;
  screenMimeType?: string;
  profile: MitosProfile;
}
export interface MitosTodo {
  id: string;
  text: string;
  done: boolean;
  createdAt: string;
}
export interface MitosUserFeedback {
  id: string;
  sentiment: MitosSentiment;
  note: string;
  createdAt: string;
}
export interface MitosFrictionReport {
  id: string;
  title: string;
  serviceName: string;
  pageUrl: string;
  severity: string;
  wcagCriteria: string[];
  createdAt: string;
  userImpact: string;
  stepsToReproduce: string[];
  suggestedFix: string;
  privacyNote: string;
  /** Verification of a WCAG report, NOT reviewer reliability. */
  verifiedByUser: boolean;
}

export interface MitosExposureInput {
  exposureId: string;
  feature: MitosFeature;
  strategyId: string;
  strategyVersion: string;
  baselineStrategyId: string;
  occurredAt: string;
  sessionId: string;
  context: MitosContext;
  profile: MitosProfile;
}

export interface MitosSignalInput {
  eventId: string;
  exposureId?: string;
  feature: MitosFeature;
  signal: MitosSignal;
  occurredAt: string;
  sessionId: string;
  context?: MitosContext;
  /** Used only for unlinked todo/general-feedback signals with an explicit server strategy. */
  strategyId?: string;
  strategyVersion?: string;
  baselineStrategyId?: string;
  sentiment?: MitosSentiment;
  note?: string;
}

export interface HfaIdentity {
  /** Stable pseudonymous server identity. Never accepted from the request body. */
  profileId: string;
  learningConsent: boolean;
  rawTextConsent: boolean;
  /** Fields the user allows the reviewed policy to adapt. */
  eligibleFields: MitosAdaptiveField[];
}

export type MitosAdaptiveField =
  | "languageLevel"
  | "includeExamples"
  | "includeGlossary"
  | "highlightKeyConcepts"
  | "avoidDoubleNegatives"
  | "literalLanguage";

export type MitosAdaptation = Partial<Pick<MitosProfile, MitosAdaptiveField>>;

export interface ReviewerIdentity {
  reviewerId: string;
  verified: boolean;
  reliability: number;
}

export interface HfaAnnotation {
  aspect: "language" | "steps" | "examples" | "glossary" | "notifications" | "interface" | "other";
  strategyId?: string;
  polarity: "positive" | "negative" | "mixed" | "unclear";
  severity: "none" | "low" | "medium" | "high" | "critical";
  confidence: number;
  extractorVersion: string;
  humanValidated: boolean;
}

export interface HfaEventRecord extends MitosSignalInput {
  profileId: string;
  strategyId: string;
  strategyVersion: string;
  baselineStrategyId: string;
  context: MitosContext;
  contextKey: string;
  outcome: 0 | 1 | null;
  burden: number | null;
  reviewerId: string | null;
  annotation: HfaAnnotation | null;
  receivedAt: string;
}

export interface HfaExposureRecord extends Omit<MitosExposureInput, "profile"> {
  profileId: string;
  /** Non-sensitive prompt settings only; no survey answers, media or free text. */
  learningProfile: MitosAdaptation;
  receivedAt: string;
}

export type HfaScope = "global" | "group" | "profile";

export interface EvaluationRequest {
  feature: MitosFeature;
  strategyId: string;
  baselineStrategyId: string;
  scope: HfaScope;
  contextKey?: string;
  profileId?: string;
  before?: string;
  after?: string;
}

export interface Posterior {
  alpha: number;
  beta: number;
  mean: number;
}

export interface EvaluationResult {
  status: "ok" | "insufficient_data";
  reasons: string[];
  posterior: Posterior;
  baselinePosterior: Posterior;
  probabilityMeaningfulImprovement: number | null;
  support: {
    distinctProfiles: number;
    distinctDays: number;
    distinctContexts: number;
    effectiveSampleSize: number;
    maximumProfileShare: number;
  };
}

export type CandidateStatus =
  | "pending_review"
  | "rejected"
  | "approved"
  | "shadow"
  | "canary"
  | "active"
  | "rolled_back";

export interface HfaCandidate {
  candidateId: string;
  createdAt: string;
  feature: MitosFeature;
  strategyId: string;
  baselineStrategyId: string;
  scope: HfaScope;
  contextKey: string | null;
  profileId: string | null;
  adaptation: MitosAdaptation;
  training: EvaluationResult;
  holdout: EvaluationResult;
  status: CandidateStatus;
  rolloutPercent: number;
  reviewerId: string | null;
  statusReason: string;
}

export interface ReviewCheck {
  passed: boolean;
  reason: string;
  checkedAt: string;
}
