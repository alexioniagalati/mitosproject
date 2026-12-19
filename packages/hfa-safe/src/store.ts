import type {
  HfaCandidate,
  HfaEventRecord,
  HfaExposureRecord,
  MitosFeature,
  ReviewerIdentity,
} from "./contracts.js";

export interface SafetyAlert {
  alertId: string;
  eventId: string;
  strategyId: string;
  severity: "high" | "critical";
  reason: string;
  createdAt: string;
  status: "open" | "resolved";
}

export interface AuditEntry {
  auditId: string;
  actorId: string;
  action: string;
  entityId: string;
  createdAt: string;
  metadata: Record<string, unknown>;
}

export interface HfaStore {
  insertExposure(exposure: HfaExposureRecord): Promise<"inserted" | "duplicate">;
  getExposure(exposureId: string): Promise<HfaExposureRecord | null>;
  insertEvent(event: HfaEventRecord, encryptedText?: string): Promise<"inserted" | "duplicate">;
  listEvents(): Promise<HfaEventRecord[]>;
  saveReviewer(reviewer: ReviewerIdentity): Promise<void>;
  listReviewers(): Promise<ReviewerIdentity[]>;
  saveCandidate(candidate: HfaCandidate): Promise<void>;
  getCandidate(candidateId: string): Promise<HfaCandidate | null>;
  listActiveCandidates(feature: MitosFeature, contextKey: string, profileId: string): Promise<HfaCandidate[]>;
  insertSafetyAlert(alert: SafetyAlert): Promise<void>;
  pauseStrategy(strategyId: string, reason: string, actorId: string): Promise<void>;
  isStrategyPaused(strategyId: string): Promise<boolean>;
  resumeStrategy(strategyId: string): Promise<void>;
  deleteProfile(profileId: string): Promise<void>;
  appendAudit(entry: AuditEntry): Promise<void>;
}
