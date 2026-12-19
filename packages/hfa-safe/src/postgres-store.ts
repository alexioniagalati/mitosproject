import { Pool } from "pg";
import type {
  HfaCandidate,
  HfaEventRecord,
  HfaExposureRecord,
  MitosFeature,
  ReviewerIdentity,
} from "./contracts.js";
import type { AuditEntry, HfaStore, SafetyAlert } from "./store.js";

const json = (value: unknown) => JSON.stringify(value);

/** Parameterized PostgreSQL adapter; run migrations/001_mitos_hfa_safe.sql first. */
export class PostgresHfaStore implements HfaStore {
  constructor(private readonly pool: Pool) {}

  async insertExposure(value: HfaExposureRecord) {
    const result = await this.pool.query(
      `INSERT INTO mitos_hfa.exposure
       (exposure_id,profile_id,feature,strategy_id,strategy_version,baseline_strategy_id,session_id,occurred_at,received_at,context,learning_profile)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb) ON CONFLICT DO NOTHING`,
      [value.exposureId, value.profileId, value.feature, value.strategyId, value.strategyVersion, value.baselineStrategyId,
       value.sessionId, value.occurredAt, value.receivedAt, json(value.context), json(value.learningProfile)],
    );
    return result.rowCount === 1 ? "inserted" as const : "duplicate" as const;
  }

  async getExposure(exposureId: string): Promise<HfaExposureRecord | null> {
    const result = await this.pool.query("SELECT * FROM mitos_hfa.exposure WHERE exposure_id=$1", [exposureId]);
    const row = result.rows[0];
    return row ? this.exposureRow(row) : null;
  }

  async insertEvent(value: HfaEventRecord, encryptedText?: string) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(
        `INSERT INTO mitos_hfa.event
         (event_id,exposure_id,profile_id,feature,signal,strategy_id,strategy_version,baseline_strategy_id,session_id,
          occurred_at,received_at,context,context_key,outcome,burden,sentiment,reviewer_id,annotation)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15,$16,$17,$18::jsonb) ON CONFLICT DO NOTHING`,
        [value.eventId, value.exposureId ?? null, value.profileId, value.feature, value.signal, value.strategyId,
         value.strategyVersion, value.baselineStrategyId, value.sessionId, value.occurredAt, value.receivedAt,
         json(value.context), value.contextKey, value.outcome, value.burden, value.sentiment ?? null, value.reviewerId,
         value.annotation ? json(value.annotation) : null],
      );
      if (result.rowCount !== 1) { await client.query("ROLLBACK"); return "duplicate" as const; }
      if (encryptedText) {
        await client.query("INSERT INTO mitos_hfa.feedback_text(event_id,ciphertext) VALUES ($1,$2)", [value.eventId, encryptedText]);
      }
      await client.query("COMMIT");
      return "inserted" as const;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async listEvents(): Promise<HfaEventRecord[]> {
    const result = await this.pool.query("SELECT * FROM mitos_hfa.event");
    return result.rows.map((row) => this.eventRow(row));
  }
  async saveReviewer(value: ReviewerIdentity) {
    await this.pool.query(
      `INSERT INTO mitos_hfa.reviewer(reviewer_id,verified,reliability) VALUES ($1,$2,$3)
       ON CONFLICT(reviewer_id) DO UPDATE SET verified=EXCLUDED.verified,reliability=EXCLUDED.reliability`,
      [value.reviewerId, value.verified, value.reliability],
    );
  }
  async listReviewers() {
    const result = await this.pool.query("SELECT * FROM mitos_hfa.reviewer");
    return result.rows.map((row) => ({ reviewerId: row.reviewer_id, verified: row.verified, reliability: Number(row.reliability) }));
  }

  async saveCandidate(value: HfaCandidate) {
    await this.pool.query(
      `INSERT INTO mitos_hfa.candidate
       (candidate_id,created_at,feature,strategy_id,baseline_strategy_id,scope,context_key,profile_id,adaptation,training,holdout,status,rollout_percent,reviewer_id,status_reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11::jsonb,$12,$13,$14,$15)
       ON CONFLICT(candidate_id) DO UPDATE SET status=EXCLUDED.status,rollout_percent=EXCLUDED.rollout_percent,
       reviewer_id=EXCLUDED.reviewer_id,status_reason=EXCLUDED.status_reason`,
      [value.candidateId, value.createdAt, value.feature, value.strategyId, value.baselineStrategyId, value.scope,
       value.contextKey, value.profileId, json(value.adaptation), json(value.training), json(value.holdout), value.status,
       value.rolloutPercent, value.reviewerId, value.statusReason],
    );
  }
  async getCandidate(candidateId: string) {
    const result = await this.pool.query("SELECT * FROM mitos_hfa.candidate WHERE candidate_id=$1", [candidateId]);
    return result.rows[0] ? this.candidateRow(result.rows[0]) : null;
  }
  async listActiveCandidates(feature: MitosFeature, contextKey: string, profileId: string) {
    const result = await this.pool.query(
      `SELECT c.* FROM mitos_hfa.candidate c WHERE c.status='active' AND c.feature=$1
       AND (c.scope='global' OR (c.scope='group' AND c.context_key=$2) OR (c.scope='profile' AND c.profile_id=$3))
       AND NOT EXISTS (SELECT 1 FROM mitos_hfa.paused_strategy p WHERE p.strategy_id=c.strategy_id)`,
      [feature, contextKey, profileId],
    );
    return result.rows.map((row) => this.candidateRow(row));
  }
  async insertSafetyAlert(value: SafetyAlert) {
    await this.pool.query(
      `INSERT INTO mitos_hfa.safety_alert(alert_id,event_id,strategy_id,severity,reason,created_at,status)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [value.alertId, value.eventId, value.strategyId, value.severity, value.reason, value.createdAt, value.status],
    );
  }
  async pauseStrategy(strategyId: string, reason: string, actorId: string) {
    await this.pool.query(
      `INSERT INTO mitos_hfa.paused_strategy(strategy_id,reason,actor_id) VALUES ($1,$2,$3)
       ON CONFLICT(strategy_id) DO UPDATE SET reason=EXCLUDED.reason,actor_id=EXCLUDED.actor_id,paused_at=now()`,
      [strategyId, reason, actorId],
    );
  }
  async isStrategyPaused(strategyId: string) {
    const result = await this.pool.query("SELECT 1 FROM mitos_hfa.paused_strategy WHERE strategy_id=$1", [strategyId]);
    return result.rowCount === 1;
  }
  async resumeStrategy(strategyId: string) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM mitos_hfa.paused_strategy WHERE strategy_id=$1", [strategyId]);
      await client.query(
        "UPDATE mitos_hfa.safety_alert SET status='resolved' WHERE strategy_id=$1 AND status='open'",
        [strategyId],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  async deleteProfile(profileId: string) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "DELETE FROM mitos_hfa.safety_alert WHERE event_id IN (SELECT event_id FROM mitos_hfa.event WHERE profile_id=$1)",
        [profileId],
      );
      // feedback_text is removed by its ON DELETE CASCADE relationship to event.
      await client.query("DELETE FROM mitos_hfa.event WHERE profile_id=$1", [profileId]);
      await client.query("DELETE FROM mitos_hfa.exposure WHERE profile_id=$1", [profileId]);
      await client.query("DELETE FROM mitos_hfa.candidate WHERE scope='profile' AND profile_id=$1", [profileId]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  async appendAudit(value: AuditEntry) {
    await this.pool.query(
      `INSERT INTO mitos_hfa.audit_log(audit_id,actor_id,action,entity_id,created_at,metadata) VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
      [value.auditId, value.actorId, value.action, value.entityId, value.createdAt, json(value.metadata)],
    );
  }

  private exposureRow(row: Record<string, any>): HfaExposureRecord {
    return {
      exposureId: row.exposure_id, profileId: row.profile_id, feature: row.feature, strategyId: row.strategy_id,
      strategyVersion: row.strategy_version, baselineStrategyId: row.baseline_strategy_id, sessionId: row.session_id,
      occurredAt: new Date(row.occurred_at).toISOString(), receivedAt: new Date(row.received_at).toISOString(),
      context: row.context, learningProfile: row.learning_profile,
    };
  }
  private eventRow(row: Record<string, any>): HfaEventRecord {
    return {
      eventId: row.event_id, ...(row.exposure_id ? { exposureId: row.exposure_id } : {}), profileId: row.profile_id,
      feature: row.feature, signal: row.signal, strategyId: row.strategy_id, strategyVersion: row.strategy_version,
      baselineStrategyId: row.baseline_strategy_id, sessionId: row.session_id,
      occurredAt: new Date(row.occurred_at).toISOString(), receivedAt: new Date(row.received_at).toISOString(),
      context: row.context, contextKey: row.context_key, outcome: row.outcome, burden: row.burden === null ? null : Number(row.burden),
      ...(row.sentiment ? { sentiment: row.sentiment } : {}), reviewerId: row.reviewer_id, annotation: row.annotation,
    };
  }
  private candidateRow(row: Record<string, any>): HfaCandidate {
    return {
      candidateId: row.candidate_id, createdAt: new Date(row.created_at).toISOString(), feature: row.feature,
      strategyId: row.strategy_id, baselineStrategyId: row.baseline_strategy_id, scope: row.scope,
      contextKey: row.context_key, profileId: row.profile_id, adaptation: row.adaptation, training: row.training,
      holdout: row.holdout, status: row.status, rolloutPercent: Number(row.rollout_percent),
      reviewerId: row.reviewer_id, statusReason: row.status_reason,
    };
  }
}
