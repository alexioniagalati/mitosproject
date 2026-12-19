import { DEFAULT_MITOS_PROFILE } from "../dist/index.js";

export const identity = (profileId = "profile-test", extra = {}) => ({
  profileId,
  learningConsent: true,
  rawTextConsent: false,
  eligibleFields: ["languageLevel", "includeExamples", "includeGlossary"],
  ...extra,
});

export const profile = (extra = {}) => ({
  ...DEFAULT_MITOS_PROFILE,
  hasCompletedSetup: true,
  hfaLearningConsent: true,
  surveyAnswers: { q1: "PRIVATE-SURVEY-TEXT" },
  ...extra,
});

export const event = (id, extra = {}) => ({
  eventId: id,
  profileId: "profile-a",
  feature: "time-planner",
  signal: extra.outcome === 0 ? "priority_skipped" : "priority_completed",
  occurredAt: "2026-05-01T10:00:00.000Z",
  sessionId: `session-${id}`,
  strategyId: "candidate",
  strategyVersion: "v1",
  baselineStrategyId: "baseline",
  context: { energyLevel: "medium" },
  contextKey: "feature=time-planner;energy=medium",
  outcome: 1,
  burden: null,
  reviewerId: null,
  annotation: null,
  receivedAt: "2026-05-01T10:01:00.000Z",
  ...extra,
});

export const exposureInput = (extra = {}) => ({
  exposureId: "exp-1",
  feature: "task-guide",
  strategyId: "mitos.task.start.small.clear.ex1.gl1.v1",
  strategyVersion: "mitos-profile-v1",
  baselineStrategyId: "mitos.task.start.small.clear.ex1.gl1.v1",
  occurredAt: "2026-05-01T10:00:00.000Z",
  sessionId: "session-1",
  context: { energyLevel: "medium", stepGranularity: "small", languageLevel: "clear" },
  profile: profile(),
  ...extra,
});

export const annotation = (extra = {}) => ({
  aspect: "steps",
  polarity: "negative",
  severity: "high",
  confidence: 0.96,
  extractorVersion: "human-review-v1",
  humanValidated: true,
  ...extra,
});
