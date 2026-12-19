import {
  MITOS_SURVEY_QUESTION_IDS,
  type MitosAdaptation,
  type MitosContext,
  type MitosDifficulty,
  type MitosFeature,
  type MitosProfile,
} from "./contracts.js";

export const DEFAULT_MITOS_PROFILE: MitosProfile = {
  hasCompletedSetup: false,
  difficulties: [],
  visualTheme: "light",
  fontFamily: "atkinson",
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
  stepGranularity: "small",
  languageLevel: "clear",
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
  hfaLearningConsent: false,
};

const asRecord = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);
const str = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === "string" && allowed.includes(value as T) ? (value as T) : fallback;
const num = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

/** Fail-safe parser: malformed or newly introduced values fall back to the current Mitos defaults. */
export function parseMitosProfile(input: unknown): MitosProfile {
  const value = asRecord(input);
  const answers = asRecord(value.surveyAnswers);
  const surveyAnswers: MitosProfile["surveyAnswers"] = {};
  for (const id of MITOS_SURVEY_QUESTION_IDS) {
    if (typeof answers[id] === "string") surveyAnswers[id] = (answers[id] as string).slice(0, 8_000);
  }
  const allowedDifficulties: readonly MitosDifficulty[] = ["vision", "hearing", "motor", "focus"];
  return {
    hasCompletedSetup: bool(value.hasCompletedSetup, false),
    difficulties: Array.isArray(value.difficulties)
      ? [...new Set(value.difficulties.filter((x): x is MitosDifficulty => allowedDifficulties.includes(x as MitosDifficulty)))]
      : [],
    visualTheme: str(value.visualTheme, ["light", "calm", "dark", "high-contrast"] as const, "light"),
    fontFamily: str(value.fontFamily, ["atkinson", "nunito", "system"] as const, "atkinson"),
    easyReading: bool(value.easyReading, false),
    fontScale: num(value.fontScale, 1, 0.8, 2.5),
    wordSpacing: num(value.wordSpacing, 0, 0, 0.3),
    letterSpacing: num(value.letterSpacing, 0, 0, 0.2),
    lineHeight: num(value.lineHeight, 1.65, 1.2, 2.5),
    reduceMotion: bool(value.reduceMotion, false),
    readingGuide: bool(value.readingGuide, false),
    simplifiedInterface: bool(value.simplifiedInterface, false),
    colorBlindSupport: bool(value.colorBlindSupport, false),
    highlightKeyConcepts: bool(value.highlightKeyConcepts, true),
    avoidDoubleNegatives: bool(value.avoidDoubleNegatives, true),
    literalLanguage: bool(value.literalLanguage, false),
    includeExamples: bool(value.includeExamples, true),
    includeGlossary: bool(value.includeGlossary, true),
    autoReadAloud: bool(value.autoReadAloud, false),
    stepGranularity: "small",
    languageLevel: str(value.languageLevel, ["clear", "very-simple"] as const, "clear"),
    buddyEnabled: bool(value.buddyEnabled, true),
    surveyConsent: bool(value.surveyConsent, false),
    surveyAnswers,
    timerEnabled: bool(value.timerEnabled, true),
    defaultTimerMinutes: num(value.defaultTimerMinutes, 15, 0, 240),
    alertSound: bool(value.alertSound, false),
    alertScreenFlash: bool(value.alertScreenFlash, true),
    alertVibration: bool(value.alertVibration, true),
    privacyCameraTapOnly: bool(value.privacyCameraTapOnly, true),
    privacyMicRecordingOnly: bool(value.privacyMicRecordingOnly, true),
    privacyMediaSharedOnly: bool(value.privacyMediaSharedOnly, true),
    privacyAutoDeleteMedia: bool(value.privacyAutoDeleteMedia, true),
    localOnlyMode: bool(value.localOnlyMode, false),
    hfaLearningConsent: bool(value.hfaLearningConsent, false),
  };
}

/** Only generation settings enter an exposure. Disabilities, survey text and media never do. */
export function mitosLearningProfile(profile: MitosProfile): MitosAdaptation {
  return {
    languageLevel: profile.languageLevel,
    includeExamples: profile.includeExamples,
    includeGlossary: profile.includeGlossary,
    highlightKeyConcepts: profile.highlightKeyConcepts,
    avoidDoubleNegatives: profile.avoidDoubleNegatives,
    literalLanguage: profile.literalLanguage,
  };
}

/**
 * Stable, non-sensitive grouping key. Free text, URLs, detected scene descriptions,
 * difficulties and survey answers are deliberately excluded.
 */
export function mitosContextKey(feature: MitosFeature, context: MitosContext = {}): string {
  const time = context.availableMinutes === undefined ? "na" : String(context.availableMinutes);
  return [
    `feature=${feature}`,
    `energy=${context.energyLevel ?? "na"}`,
    `minutes=${time}`,
    `study=${context.studyMode ?? "na"}`,
    `buddy=${context.buddyMode ?? "na"}`,
    `language=${context.languageLevel ?? "na"}`,
    `steps=${context.stepGranularity ?? "na"}`,
    `timer=${context.timerEnabled === undefined ? "na" : context.timerEnabled ? "on" : "off"}`,
  ].join(";");
}

export function profileContext(profile: MitosProfile): Pick<MitosContext, "stepGranularity" | "languageLevel" | "timerEnabled" | "defaultTimerMinutes"> {
  return {
    stepGranularity: profile.stepGranularity,
    languageLevel: profile.languageLevel,
    timerEnabled: profile.timerEnabled,
    defaultTimerMinutes: profile.defaultTimerMinutes,
  };
}
