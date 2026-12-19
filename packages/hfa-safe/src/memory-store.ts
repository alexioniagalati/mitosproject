import type {
  HfaCandidate,
  HfaEventRecord,
  HfaExposureRecord,
  MitosFeature,
  ReviewerIdentity,
} from "./contracts.js";
import type { AuditEntry, HfaStore, SafetyAlert } from "./store.js";

const copy = <T>(value: T): T => structuredClone(value);

/** Deterministic test/development store. Production integration uses PostgresHfaStore. */
export class MemoryHfaStore implements HfaStore {
  private exposures = new Map<string, HfaExposureRecord>();
  private events = new Map<string, HfaEventRecord>();
  private encryptedTexts = new Map<string, string>();
  private reviewers = new Map<string, ReviewerIdentity>();
  private candidates = new Map<string, HfaCandidate>();
  private alerts = new Map<string, SafetyAlert>();
  private paused = new Map<string, string>();
  private audits: AuditEntry[] = [];

  async insertExposure(exposure: HfaExposureRecord) {
    if (this.exposures.has(exposure.exposureId)) return "duplicate" as const;
    this.exposures.set(exposure.exposureId, copy(exposure));
    return "inserted" as const;
  }
  async getExposure(exposureId: string) {
    const value = this.exposures.get(exposureId);
    return value ? copy(value) : null;
  }
  async insertEvent(event: HfaEventRecord, encryptedText?: string) {
    if (this.events.has(event.eventId)) return "duplicate" as const;
    const stored = copy(event);
    delete stored.note;
    this.events.set(event.eventId, stored);
    if (encryptedText) this.encryptedTexts.set(event.eventId, encryptedText);
    return "inserted" as const;
  }
  async listEvents() { return copy([...this.events.values()]); }
  async saveReviewer(reviewer: ReviewerIdentity) { this.reviewers.set(reviewer.reviewerId, copy(reviewer)); }
  async listReviewers() { return copy([...this.reviewers.values()]); }
  async saveCandidate(candidate: HfaCandidate) { this.candidates.set(candidate.candidateId, copy(candidate)); }
  async getCandidate(candidateId: string) {
    const value = this.candidates.get(candidateId);
    return value ? copy(value) : null;
  }
  async listActiveCandidates(feature: MitosFeature, contextKey: string, profileId: string) {
    return copy([...this.candidates.values()].filter((candidate) =>
      candidate.status === "active" &&
      candidate.feature === feature &&
      !this.paused.has(candidate.strategyId) &&
      (candidate.scope === "global" ||
        (candidate.scope === "group" && candidate.contextKey === contextKey) ||
        (candidate.scope === "profile" && candidate.profileId === profileId)),
    ));
  }
  async insertSafetyAlert(alert: SafetyAlert) { this.alerts.set(alert.alertId, copy(alert)); }
  async pauseStrategy(strategyId: string, reason: string) { this.paused.set(strategyId, reason); }
  async isStrategyPaused(strategyId: string) { return this.paused.has(strategyId); }
  async resumeStrategy(strategyId: string) {
    this.paused.delete(strategyId);
    for (const [alertId, alert] of this.alerts) {
      if (alert.strategyId === strategyId && alert.status === "open") {
        this.alerts.set(alertId, { ...alert, status: "resolved" });
      }
    }
  }
  async deleteProfile(profileId: string) {
    const eventIds = new Set(
      [...this.events.values()].filter((event) => event.profileId === profileId).map((event) => event.eventId),
    );
    for (const eventId of eventIds) {
      this.events.delete(eventId);
      this.encryptedTexts.delete(eventId);
    }
    for (const [alertId, alert] of this.alerts) {
      if (eventIds.has(alert.eventId)) this.alerts.delete(alertId);
    }
    for (const [exposureId, exposure] of this.exposures) {
      if (exposure.profileId === profileId) this.exposures.delete(exposureId);
    }
    for (const [candidateId, candidate] of this.candidates) {
      if (candidate.scope === "profile" && candidate.profileId === profileId) this.candidates.delete(candidateId);
    }
  }
  async appendAudit(entry: AuditEntry) { this.audits.push(copy(entry)); }

  listSafetyAlerts() { return copy([...this.alerts.values()]); }
  listAuditEntries() { return copy(this.audits); }
  hasEncryptedText(eventId: string) { return this.encryptedTexts.has(eventId); }
}
