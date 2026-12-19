import type {
  HfaIdentity,
  MitosExposureInput,
  MitosFeature,
  MitosProfile,
  MitosSignal,
  MitosSignalInput,
  MitosUserFeedback,
} from "./contracts.js";
import { defaultMitosSignalStrategy, MitosStrategyAdapters, type ExposureIds } from "./strategies.js";
import { DEFAULT_MITOS_PROFILE } from "./mitos-profile.js";

type Fetch = typeof globalThis.fetch;
type RequestByAdapter = {
  [K in keyof typeof MitosStrategyAdapters]: Parameters<(typeof MitosStrategyAdapters)[K]>[0];
};

export interface MitosBrowserTelemetryOptions {
  getProfile: () => MitosProfile;
  fetchImpl?: Fetch;
  basePath?: string;
}

/** Browser bridge for the actual Mitos client; it never sends in local-only/no-consent mode. */
export class MitosBrowserTelemetry {
  private readonly fetchImpl: Fetch;
  private readonly basePath: string;
  constructor(private readonly options: MitosBrowserTelemetryOptions) {
    const fetchImpl = options.fetchImpl ?? globalThis.fetch;
    if (!fetchImpl) throw new Error("fetch is required");
    this.fetchImpl = fetchImpl.bind(globalThis);
    this.basePath = options.basePath ?? "/api/hfa/v1";
  }

  private allowed(): boolean {
    const profile = this.options.getProfile();
    return profile.hfaLearningConsent === true && !profile.localOnlyMode;
  }

  private async post(path: string, body: unknown): Promise<void> {
    if (!this.allowed()) return;
    const response = await this.fetchImpl(`${this.basePath}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`Mitos HFA request failed (${response.status})`);
  }

  async exposure<K extends keyof RequestByAdapter>(
    kind: K,
    request: RequestByAdapter[K],
    ids: ExposureIds,
  ): Promise<void> {
    if (!this.allowed()) return;
    const adapter = MitosStrategyAdapters[kind] as (request: RequestByAdapter[K], ids: ExposureIds) => MitosExposureInput;
    const mapped = adapter(request, ids);
    const profile = mapped.profile;
    mapped.profile = {
      ...DEFAULT_MITOS_PROFILE,
      languageLevel: profile.languageLevel,
      includeExamples: profile.includeExamples,
      includeGlossary: profile.includeGlossary,
      highlightKeyConcepts: profile.highlightKeyConcepts,
      avoidDoubleNegatives: profile.avoidDoubleNegatives,
      literalLanguage: profile.literalLanguage,
      stepGranularity: profile.stepGranularity,
      timerEnabled: profile.timerEnabled,
      defaultTimerMinutes: profile.defaultTimerMinutes,
      localOnlyMode: profile.localOnlyMode,
      hfaLearningConsent: profile.hfaLearningConsent === true,
    };
    await this.post("/exposures", mapped);
  }

  async signal(input: Omit<MitosSignalInput, "feature" | "signal"> & { feature: MitosFeature; signal: MitosSignal }): Promise<void> {
    await this.post("/signals", input);
  }

  async taskStepCompleted(exposureId: string, sessionId: string, eventId: string): Promise<void> {
    await this.signal({ eventId, exposureId, feature: "task-guide", signal: "task_step_completed", occurredAt: new Date().toISOString(), sessionId });
  }
  async taskStepSkipped(exposureId: string, sessionId: string, eventId: string): Promise<void> {
    await this.signal({ eventId, exposureId, feature: "task-guide", signal: "task_step_skipped", occurredAt: new Date().toISOString(), sessionId });
  }
  async taskBreakdownRequested(exposureId: string, sessionId: string, eventId: string): Promise<void> {
    await this.signal({ eventId, exposureId, feature: "task-guide", signal: "task_breakdown_requested", occurredAt: new Date().toISOString(), sessionId });
  }
  async priorityOutcome(exposureId: string, sessionId: string, eventId: string, completed: boolean): Promise<void> {
    await this.signal({ eventId, exposureId, feature: "time-planner", signal: completed ? "priority_completed" : "priority_skipped", occurredAt: new Date().toISOString(), sessionId });
  }
  async studyCompleted(exposureId: string, sessionId: string, eventId: string): Promise<void> {
    await this.signal({ eventId, exposureId, feature: "study-help", signal: "study_session_completed", occurredAt: new Date().toISOString(), sessionId });
  }
  async studyCardAction(exposureId: string, sessionId: string, eventId: string, mode: "simpler" | "example"): Promise<void> {
    await this.signal({
      eventId, exposureId, feature: "study-help",
      signal: mode === "simpler" ? "study_card_simpler_requested" : "study_card_example_requested",
      occurredAt: new Date().toISOString(), sessionId,
    });
  }
  /** Todo text remains in mitos_todos_v1 and is never sent; this is an explicitly unlinked outcome. */
  async todoOutcome(sessionId: string, eventId: string, completed: boolean): Promise<void> {
    const strategy = defaultMitosSignalStrategy("todo-list", this.options.getProfile());
    await this.signal({
      eventId, feature: "todo-list", signal: completed ? "todo_completed" : "todo_reopened",
      occurredAt: new Date().toISOString(), sessionId, ...strategy,
    });
  }
  async buddyFeedback(exposureId: string, sessionId: string, eventId: string, helpful: boolean): Promise<void> {
    await this.signal({ eventId, exposureId, feature: "buddy", signal: helpful ? "buddy_helpful" : "buddy_not_helpful", occurredAt: new Date().toISOString(), sessionId });
  }

  async frictionReported(exposureId: string, sessionId: string, eventId: string): Promise<void> {
    await this.signal({ eventId, exposureId, feature: "accessibility-report", signal: "friction_reported", occurredAt: new Date().toISOString(), sessionId });
  }
  async frictionUserVerified(exposureId: string, sessionId: string, eventId: string): Promise<void> {
    await this.signal({ eventId, exposureId, feature: "accessibility-report", signal: "friction_user_verified", occurredAt: new Date().toISOString(), sessionId });
  }

  /** Existing general feedback is intentionally unlinked and never becomes a binary outcome. */
  async submitFeedback(feedback: MitosUserFeedback): Promise<void> {
    const profile = this.options.getProfile();
    const strategy = defaultMitosSignalStrategy("general-feedback", profile);
    await this.post("/signals", {
      eventId: feedback.id,
      feature: "general-feedback",
      signal: "feedback_submitted",
      occurredAt: feedback.createdAt,
      sessionId: `feedback-${feedback.id}`,
      sentiment: feedback.sentiment,
      note: feedback.note,
      ...strategy,
    });
  }
}

export { DEFAULT_MITOS_PROFILE, parseMitosProfile } from "./mitos-profile.js";
export { MITOS_STORAGE_KEYS } from "./contracts.js";
export type * from "./contracts.js";
export type { ExposureIds } from "./strategies.js";

/** Type helper for backend-forged identity; browser callers never construct this object. */
export type MitosServerIdentity = HfaIdentity;
