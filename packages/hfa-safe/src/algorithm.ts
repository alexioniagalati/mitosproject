import { randomUUID } from "node:crypto";
import type {
  EvaluationRequest,
  EvaluationResult,
  HfaCandidate,
  HfaEventRecord,
  HfaScope,
  MitosAdaptation,
  MitosAdaptiveField,
  Posterior,
  ReviewCheck,
  ReviewerIdentity,
} from "./contracts.js";
import { mergeHfaConfig, type HfaConfig } from "./config.js";
import {
  boundedWeights,
  globalPosterior,
  posteriorFromParent,
  probabilityMeaningfulImprovement,
  supportFor,
  supportReasons,
} from "./statistics.js";
import type { AuditEntry, HfaStore } from "./store.js";

export interface RebuildRequest extends EvaluationRequest {
  holdoutSince: string;
  adaptation: MitosAdaptation;
}

const ALLOWED_ADAPTATION_FIELDS: readonly MitosAdaptiveField[] = [
  "languageLevel", "includeExamples", "includeGlossary", "highlightKeyConcepts", "avoidDoubleNegatives", "literalLanguage",
];

export class HfaEngine {
  readonly config: HfaConfig;
  constructor(private readonly store: HfaStore, config: Partial<HfaConfig> = {}, private readonly clock: () => Date = () => new Date()) {
    this.config = mergeHfaConfig(config);
  }

  private inRange(event: HfaEventRecord, request: EvaluationRequest): boolean {
    const time = Date.parse(event.occurredAt);
    return event.outcome !== null &&
      (!request.before || time < Date.parse(request.before)) &&
      (!request.after || time >= Date.parse(request.after));
  }

  private inScope(event: HfaEventRecord, request: EvaluationRequest): boolean {
    if (request.scope === "group") return event.contextKey === request.contextKey;
    if (request.scope === "profile") return event.profileId === request.profileId && event.contextKey === request.contextKey;
    return true;
  }

  private prior(): Posterior {
    const { priorAlpha: alpha, priorBeta: beta } = this.config;
    return { alpha, beta, mean: alpha / (alpha + beta) };
  }

  async evaluate(request: EvaluationRequest): Promise<EvaluationResult> {
    if (request.scope === "group" && !request.contextKey) throw new Error("contextKey is required for group evaluation");
    if (request.scope === "profile" && (!request.contextKey || !request.profileId)) {
      throw new Error("contextKey and profileId are required for profile evaluation");
    }
    const [allEvents, reviewerList] = await Promise.all([this.store.listEvents(), this.store.listReviewers()]);
    const reviewers = new Map(reviewerList.map((reviewer) => [reviewer.reviewerId, reviewer]));
    const asOf = request.before ? new Date(request.before) : this.clock();
    const eligible = allEvents.filter((event) => event.feature === request.feature && this.inRange(event, request));

    const estimate = (strategyId: string, scope: HfaScope): { posterior: Posterior; support: EvaluationResult["support"]; reasons: string[] } => {
      const strategyEvents = eligible.filter((event) => event.strategyId === strategyId);
      const localEvents = strategyEvents.filter((event) => this.inScope(event, { ...request, scope }));
      const localWeighted = boundedWeights(localEvents, this.config, asOf, reviewers);
      const support = supportFor(localWeighted, scope);
      const reasons = supportReasons(support, scope, this.config);
      if (scope === "global") return { posterior: globalPosterior(localWeighted, this.config), support, reasons };

      const globalParentEvents = strategyEvents.filter((event) => event.contextKey !== request.contextKey);
      const globalParent = globalPosterior(boundedWeights(globalParentEvents, this.config, asOf, reviewers), this.config);
      if (scope === "group") {
        return { posterior: posteriorFromParent(localWeighted, globalParent, this.config.groupKappa), support, reasons };
      }

      const groupEvents = strategyEvents.filter((event) => event.contextKey === request.contextKey && event.profileId !== request.profileId);
      const groupParent = posteriorFromParent(
        boundedWeights(groupEvents, this.config, asOf, reviewers),
        globalParent,
        this.config.groupKappa,
      );
      return { posterior: posteriorFromParent(localWeighted, groupParent, this.config.profileKappa), support, reasons };
    };

    const candidate = estimate(request.strategyId, request.scope);
    const baseline = estimate(request.baselineStrategyId, request.scope);
    const reasons = [...candidate.reasons, ...baseline.reasons.map((reason) => `baseline_${reason}`)];
    const probability = reasons.length === 0
      ? probabilityMeaningfulImprovement(candidate.posterior, baseline.posterior, this.config.minimumImprovement)
      : null;
    return {
      status: reasons.length === 0 ? "ok" : "insufficient_data",
      reasons,
      posterior: candidate.posterior,
      baselinePosterior: baseline.posterior,
      probabilityMeaningfulImprovement: probability,
      support: candidate.support,
    };
  }

  async rebuildAndEvaluate(request: RebuildRequest): Promise<{ decision: "pending_review" | "rejected" | "insufficient_data" | "no_improvement"; candidate: HfaCandidate }> {
    for (const key of Object.keys(request.adaptation)) {
      if (!ALLOWED_ADAPTATION_FIELDS.includes(key as MitosAdaptiveField)) throw new Error(`Adaptation field is not allowed: ${key}`);
    }
    const base: EvaluationRequest = {
      feature: request.feature,
      strategyId: request.strategyId,
      baselineStrategyId: request.baselineStrategyId,
      scope: request.scope,
    };
    if (request.contextKey !== undefined) base.contextKey = request.contextKey;
    if (request.profileId !== undefined) base.profileId = request.profileId;
    const training = await this.evaluate({ ...base, before: request.holdoutSince });
    const holdout = await this.evaluate({ ...base, after: request.holdoutSince });
    const passes = (result: EvaluationResult) => result.status === "ok" &&
      (result.probabilityMeaningfulImprovement ?? 0) >= this.config.probabilityThreshold;
    const decision = training.status !== "ok" || holdout.status !== "ok"
      ? "insufficient_data"
      : passes(training) && passes(holdout)
        ? "pending_review"
        : training.status === "ok" && holdout.status === "ok" &&
            (training.probabilityMeaningfulImprovement ?? 0) < this.config.probabilityThreshold
          ? "no_improvement"
          : "rejected";
    const candidate: HfaCandidate = {
      candidateId: randomUUID(),
      createdAt: this.clock().toISOString(),
      feature: request.feature,
      strategyId: request.strategyId,
      baselineStrategyId: request.baselineStrategyId,
      scope: request.scope,
      contextKey: request.contextKey ?? null,
      profileId: request.profileId ?? null,
      adaptation: { ...request.adaptation },
      training,
      holdout,
      status: decision === "pending_review" ? "pending_review" : "rejected",
      rolloutPercent: 0,
      reviewerId: null,
      statusReason: decision,
    };
    await this.store.saveCandidate(candidate);
    await this.audit("system", "candidate_evaluated", candidate.candidateId, { decision });
    return { decision, candidate };
  }

  async approve(candidateId: string, reviewerId: string, check: ReviewCheck): Promise<HfaCandidate> {
    const reviewers = await this.store.listReviewers();
    const reviewer = reviewers.find((item) => item.reviewerId === reviewerId);
    if (!reviewer?.verified || reviewer.reliability < 0.8) throw new Error("A verified, reliable reviewer is required");
    if (!check.passed) throw new Error(`Review did not pass: ${check.reason}`);
    return this.transition(candidateId, "pending_review", "approved", reviewerId, check.reason, 0);
  }
  async startShadow(candidateId: string, actorId: string): Promise<HfaCandidate> {
    return this.transition(candidateId, "approved", "shadow", actorId, "shadow_started", 0);
  }
  async startCanary(candidateId: string, actorId: string, check: ReviewCheck, rolloutPercent: number): Promise<HfaCandidate> {
    if (!check.passed) return this.transition(candidateId, "shadow", "rejected", actorId, check.reason, 0);
    if (rolloutPercent <= 0 || rolloutPercent > 10) throw new Error("Initial canary must be in (0, 10] percent");
    return this.transition(candidateId, "shadow", "canary", actorId, check.reason, rolloutPercent);
  }
  async finishCanary(candidateId: string, actorId: string, check: ReviewCheck): Promise<HfaCandidate> {
    const candidate = await this.requiredCandidate(candidateId);
    const rollout = candidate.scope === "profile" && check.passed ? 100 : candidate.rolloutPercent;
    return this.transition(candidateId, "canary", check.passed ? "active" : "rolled_back", actorId, check.reason, rollout);
  }
  async promote(candidateId: string, actorId: string, check: ReviewCheck, rolloutPercent: number): Promise<HfaCandidate> {
    const candidate = await this.requiredCandidate(candidateId);
    if (candidate.scope === "profile") throw new Error("Profile rules activate only for their own profile");
    if (!check.passed) return this.rollback(candidateId, actorId, check.reason);
    if (rolloutPercent <= candidate.rolloutPercent || rolloutPercent > 100) throw new Error("Promotion must increase rollout up to 100 percent");
    return this.transition(candidateId, "active", "active", actorId, check.reason, rolloutPercent);
  }
  async rollback(candidateId: string, actorId: string, reason: string): Promise<HfaCandidate> {
    const candidate = await this.requiredCandidate(candidateId);
    if (!["shadow", "canary", "active"].includes(candidate.status)) throw new Error(`Cannot rollback from ${candidate.status}`);
    return this.transition(candidateId, candidate.status, "rolled_back", actorId, reason, 0);
  }
  async resumeStrategy(strategyId: string, reviewerId: string, check: ReviewCheck): Promise<{ strategyId: string; status: "resumed" }> {
    const reviewers = await this.store.listReviewers();
    const reviewer = reviewers.find((item) => item.reviewerId === reviewerId);
    if (!reviewer?.verified || reviewer.reliability < 0.8) throw new Error("A verified, reliable reviewer is required");
    if (!check?.passed || !check.reason?.trim() || !Number.isFinite(Date.parse(check.checkedAt))) {
      throw new Error("A passed, timestamped safety review is required");
    }
    if (!(await this.store.isStrategyPaused(strategyId))) throw new Error("Strategy is not paused");
    await this.store.resumeStrategy(strategyId);
    await this.audit(reviewerId, "strategy_resumed", strategyId, { reason: check.reason, checkedAt: check.checkedAt });
    return { strategyId, status: "resumed" };
  }

  private async requiredCandidate(candidateId: string): Promise<HfaCandidate> {
    const candidate = await this.store.getCandidate(candidateId);
    if (!candidate) throw new Error("Candidate not found");
    return candidate;
  }

  private async transition(
    candidateId: string,
    expected: HfaCandidate["status"],
    next: HfaCandidate["status"],
    actorId: string,
    reason: string,
    rolloutPercent: number,
  ): Promise<HfaCandidate> {
    const candidate = await this.requiredCandidate(candidateId);
    if (candidate.status !== expected) throw new Error(`Expected ${expected}, found ${candidate.status}`);
    const updated: HfaCandidate = { ...candidate, status: next, reviewerId: actorId, statusReason: reason, rolloutPercent };
    await this.store.saveCandidate(updated);
    await this.audit(actorId, `candidate_${next}`, candidateId, { previous: expected, reason, rolloutPercent });
    return updated;
  }

  private async audit(actorId: string, action: string, entityId: string, metadata: Record<string, unknown>): Promise<void> {
    const entry: AuditEntry = { auditId: randomUUID(), actorId, action, entityId, createdAt: this.clock().toISOString(), metadata };
    await this.store.appendAudit(entry);
  }
}
