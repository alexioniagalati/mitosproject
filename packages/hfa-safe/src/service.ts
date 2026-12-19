import { createHash, randomUUID } from "node:crypto";
import type {
  HfaAnnotation,
  HfaEventRecord,
  HfaExposureRecord,
  HfaIdentity,
  MitosAdaptation,
  MitosContext,
  MitosExposureInput,
  MitosFeature,
  MitosProfile,
  MitosSignal,
  MitosSignalInput,
  ReviewerIdentity,
} from "./contracts.js";
import type { TextCipher } from "./crypto.js";
import { mitosContextKey, mitosLearningProfile, parseMitosProfile } from "./mitos-profile.js";
import { mitosOutcomeSemantics } from "./outcomes.js";
import type { HfaStore } from "./store.js";

export interface FeedbackAnnotator {
  annotate(note: string, sentiment: "good" | "improve"): Promise<HfaAnnotation>;
}

export type IngestStatus =
  | "recorded"
  | "duplicate"
  | "ignored_consent"
  | "ignored_local_only"
  | "unlinked_exposure"
  | "forbidden_exposure";

export interface IngestResult {
  status: IngestStatus;
  safetyEscalated: boolean;
  annotationRecorded: boolean;
}

const FEATURES: readonly MitosFeature[] = ["task-guide", "study-help", "time-planner", "todo-list", "buddy", "accessibility-report", "general-feedback"];
const SIGNALS: readonly MitosSignal[] = [
  "task_step_completed", "task_step_skipped", "task_breakdown_requested", "study_session_completed",
  "study_card_simpler_requested", "study_card_example_requested", "priority_completed", "priority_skipped",
  "todo_completed", "todo_reopened", "buddy_helpful", "buddy_not_helpful", "feedback_submitted",
  "friction_reported", "friction_user_verified",
];
const id = (value: unknown, name: string): string => {
  if (typeof value !== "string" || !/^[A-Za-z0-9_.:=|-]{1,180}$/.test(value)) throw new Error(`Invalid ${name}`);
  return value;
};
const timestamp = (value: unknown, name: string): string => {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) throw new Error(`Invalid ${name}`);
  return new Date(value).toISOString();
};
const strategy = (value: unknown, name: string): string => id(value, name);
const feature = (value: unknown): MitosFeature => {
  if (!FEATURES.includes(value as MitosFeature)) throw new Error("Invalid Mitos feature");
  return value as MitosFeature;
};
const signal = (value: unknown): MitosSignal => {
  if (!SIGNALS.includes(value as MitosSignal)) throw new Error("Invalid Mitos signal");
  return value as MitosSignal;
};

/** Allowlist instead of persisting arbitrary client JSON. */
export function sanitizeMitosContext(input: unknown): MitosContext {
  const value = input !== null && typeof input === "object" ? input as Record<string, unknown> : {};
  const result: MitosContext = {};
  const energy = value.energyLevel;
  if (energy === "low" || energy === "medium" || energy === "high") result.energyLevel = energy;
  const minutes = Number(value.availableMinutes);
  if (minutes === 15 || minutes === 45 || minutes === 120) result.availableMinutes = minutes;
  const studyMode = value.studyMode;
  if (studyMode === "explain" || studyMode === "cards" || studyMode === "solve") result.studyMode = studyMode;
  const buddyMode = value.buddyMode;
  if (buddyMode === "general" || buddyMode === "step_guide" || buddyMode === "vision_nav" || buddyMode === "color_assist" || buddyMode === "captions") result.buddyMode = buddyMode;
  if (value.stepGranularity === "small") result.stepGranularity = "small";
  const languageLevel = value.languageLevel;
  if (languageLevel === "clear" || languageLevel === "very-simple") result.languageLevel = languageLevel;
  if (typeof value.timerEnabled === "boolean") result.timerEnabled = value.timerEnabled;
  if (typeof value.defaultTimerMinutes === "number" && Number.isFinite(value.defaultTimerMinutes)) result.defaultTimerMinutes = Math.min(240, Math.max(0, value.defaultTimerMinutes));
  return result;
}

export class MitosHfaService {
  constructor(
    private readonly store: HfaStore,
    private readonly options: {
      annotator?: FeedbackAnnotator;
      textCipher?: TextCipher;
      clock?: () => Date;
    } = {},
  ) {}

  private now() { return (this.options.clock?.() ?? new Date()).toISOString(); }
  private consent(identity: HfaIdentity, profile?: MitosProfile): IngestStatus | null {
    if (!identity.learningConsent) return "ignored_consent";
    if (profile?.localOnlyMode) return "ignored_local_only";
    return null;
  }

  async recordExposure(input: MitosExposureInput, identity: HfaIdentity): Promise<IngestResult> {
    const profile = parseMitosProfile(input.profile);
    const ignored = this.consent(identity, profile);
    if (ignored) return { status: ignored, safetyEscalated: false, annotationRecorded: false };
    const exposure: HfaExposureRecord = {
      exposureId: id(input.exposureId, "exposureId"),
      feature: feature(input.feature),
      strategyId: strategy(input.strategyId, "strategyId"),
      strategyVersion: strategy(input.strategyVersion, "strategyVersion"),
      baselineStrategyId: strategy(input.baselineStrategyId, "baselineStrategyId"),
      occurredAt: timestamp(input.occurredAt, "occurredAt"),
      sessionId: id(input.sessionId, "sessionId"),
      context: sanitizeMitosContext(input.context),
      profileId: id(identity.profileId, "profileId"),
      learningProfile: mitosLearningProfile(profile),
      receivedAt: this.now(),
    };
    const result = await this.store.insertExposure(exposure);
    return { status: result === "inserted" ? "recorded" : "duplicate", safetyEscalated: false, annotationRecorded: false };
  }

  async recordSignal(
    input: MitosSignalInput,
    identity: HfaIdentity,
    server: { reviewer?: ReviewerIdentity } = {},
  ): Promise<IngestResult> {
    const ignored = this.consent(identity);
    if (ignored) return { status: ignored, safetyEscalated: false, annotationRecorded: false };
    const eventId = id(input.eventId, "eventId");
    const occurredAt = timestamp(input.occurredAt, "occurredAt");
    const sessionId = id(input.sessionId, "sessionId");
    const inputFeature = feature(input.feature);
    const inputSignal = signal(input.signal);
    const semantics = mitosOutcomeSemantics(inputSignal);
    let exposure: HfaExposureRecord | null = null;
    if (input.exposureId) {
      exposure = await this.store.getExposure(id(input.exposureId, "exposureId"));
      if (!exposure) return { status: "unlinked_exposure", safetyEscalated: false, annotationRecorded: false };
      if (exposure.profileId !== identity.profileId) return { status: "forbidden_exposure", safetyEscalated: false, annotationRecorded: false };
      if (exposure.feature !== inputFeature) throw new Error("Signal feature does not match exposure");
    }
    if (semantics.requiresExposure && !exposure) throw new Error(`${inputSignal} requires a valid exposure`);
    if (!exposure && (!input.strategyId || !input.strategyVersion || !input.baselineStrategyId)) {
      throw new Error("Unlinked signals require explicit strategy identifiers");
    }

    let annotation: HfaAnnotation | null = null;
    let annotationRecorded = false;
    if (input.sentiment !== undefined && input.sentiment !== "good" && input.sentiment !== "improve") throw new Error("Invalid Mitos sentiment");
    const note = typeof input.note === "string" ? input.note.slice(0, 16_000) : "";
    if (note && inputSignal === "feedback_submitted" && this.options.annotator) {
      try {
        const candidate = await this.options.annotator.annotate(note, input.sentiment ?? "improve");
        annotation = this.validateAnnotation(candidate);
        annotationRecorded = true;
      } catch {
        annotation = null;
      }
    }

    const reviewer = server.reviewer?.verified ? server.reviewer : undefined;
    const event: HfaEventRecord = {
      eventId,
      ...(input.exposureId ? { exposureId: input.exposureId } : {}),
      feature: inputFeature,
      signal: inputSignal,
      occurredAt,
      sessionId,
      profileId: id(identity.profileId, "profileId"),
      strategyId: exposure?.strategyId ?? strategy(input.strategyId, "strategyId"),
      strategyVersion: exposure?.strategyVersion ?? strategy(input.strategyVersion, "strategyVersion"),
      baselineStrategyId: exposure?.baselineStrategyId ?? strategy(input.baselineStrategyId, "baselineStrategyId"),
      context: exposure?.context ?? sanitizeMitosContext(input.context),
      contextKey: mitosContextKey(inputFeature, exposure?.context ?? sanitizeMitosContext(input.context)),
      outcome: semantics.outcome,
      burden: semantics.burden,
      reviewerId: reviewer?.reviewerId ?? null,
      annotation,
      receivedAt: this.now(),
      ...(input.sentiment ? { sentiment: input.sentiment } : {}),
    };
    const severe = annotation && ["high", "critical"].includes(annotation.severity);
    const credible = Boolean(reviewer || annotation?.humanValidated);
    const safetyEscalated = Boolean(severe && credible);
    const encryptedText = identity.rawTextConsent && note && this.options.textCipher
      ? this.options.textCipher.encrypt(note)
      : undefined;
    const result = await this.store.insertEvent(event, encryptedText);
    if (result === "duplicate") return { status: "duplicate", safetyEscalated: false, annotationRecorded };

    if (safetyEscalated && annotation && (annotation.severity === "high" || annotation.severity === "critical")) {
      await this.store.insertSafetyAlert({
        alertId: randomUUID(), eventId, strategyId: event.strategyId, severity: annotation.severity,
        reason: "Credible severe Mitos feedback; statistical gates bypassed for review", createdAt: this.now(), status: "open",
      });
      await this.store.pauseStrategy(event.strategyId, `Safety alert for event ${eventId}`, reviewer?.reviewerId ?? "human-validation");
    }
    return { status: "recorded", safetyEscalated, annotationRecorded };
  }

  /** User-initiated erasure remains available even after learning consent is withdrawn. */
  async forgetProfile(identity: HfaIdentity): Promise<{ status: "erased" }> {
    const profileId = id(identity.profileId, "profileId");
    await this.store.deleteProfile(profileId);
    await this.store.appendAudit({
      auditId: randomUUID(), actorId: profileId, action: "profile_erased", entityId: profileId,
      createdAt: this.now(),
      metadata: { deleted: ["exposures", "events", "feedback_ciphertext", "profile_candidates", "related_safety_alerts"] },
    });
    return { status: "erased" };
  }

  /** Applies only active, reviewed rules and only to fields for which this user opted in. */
  async resolveAdaptation(profileInput: unknown, featureInput: MitosFeature, identity: HfaIdentity, contextInput: MitosContext = {}): Promise<MitosAdaptation> {
    const profile = parseMitosProfile(profileInput);
    if (profile.localOnlyMode || !identity.learningConsent) return {};
    const currentFeature = feature(featureInput);
    const context = sanitizeMitosContext({
      languageLevel: profile.languageLevel, stepGranularity: profile.stepGranularity,
      timerEnabled: profile.timerEnabled, ...contextInput,
    });
    const rules = await this.store.listActiveCandidates(currentFeature, mitosContextKey(currentFeature, context), identity.profileId);
    const inRollout = rules.filter((rule) => {
      if (rule.scope === "profile") return true;
      const bucket = createHash("sha256").update(`${identity.profileId}:${rule.candidateId}`).digest().readUInt32BE(0) % 10_000;
      return bucket < Math.round(rule.rolloutPercent * 100);
    });
    const rank = { global: 0, group: 1, profile: 2 };
    inRollout.sort((a, b) => rank[a.scope] - rank[b.scope] || a.createdAt.localeCompare(b.createdAt));
    const eligible = new Set(identity.eligibleFields);
    const result: MitosAdaptation = {};
    for (const rule of inRollout) {
      for (const [key, value] of Object.entries(rule.adaptation)) {
        if (!eligible.has(key as keyof MitosAdaptation)) continue;
        if (key === "languageLevel" && (value === "clear" || value === "very-simple")) result.languageLevel = value;
        if (key !== "languageLevel" && typeof value === "boolean") {
          (result as Record<string, boolean | string>)[key] = value;
        }
      }
    }
    return result;
  }

  private validateAnnotation(value: HfaAnnotation): HfaAnnotation {
    if (!value || typeof value.confidence !== "number" || value.confidence < 0 || value.confidence > 1) throw new Error("Invalid annotation confidence");
    if (!value.extractorVersion || typeof value.extractorVersion !== "string") throw new Error("Invalid extractor version");
    if (!["language", "steps", "examples", "glossary", "notifications", "interface", "other"].includes(value.aspect)) throw new Error("Invalid annotation aspect");
    if (!["positive", "negative", "mixed", "unclear"].includes(value.polarity)) throw new Error("Invalid annotation polarity");
    if (!["none", "low", "medium", "high", "critical"].includes(value.severity)) throw new Error("Invalid annotation severity");
    return {
      aspect: value.aspect,
      ...(value.strategyId ? { strategyId: strategy(value.strategyId, "annotation.strategyId") } : {}),
      polarity: value.polarity,
      severity: value.severity,
      confidence: value.confidence,
      extractorVersion: value.extractorVersion.slice(0, 100),
      humanValidated: value.humanValidated === true,
    };
  }
}
