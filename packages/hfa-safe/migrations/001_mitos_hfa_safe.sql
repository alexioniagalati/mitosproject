BEGIN;
CREATE SCHEMA IF NOT EXISTS mitos_hfa;

CREATE TABLE IF NOT EXISTS mitos_hfa.exposure (
  exposure_id text PRIMARY KEY,
  profile_id text NOT NULL,
  feature text NOT NULL,
  strategy_id text NOT NULL,
  strategy_version text NOT NULL,
  baseline_strategy_id text NOT NULL,
  session_id text NOT NULL,
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL,
  context jsonb NOT NULL,
  learning_profile jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS mitos_hfa.reviewer (
  reviewer_id text PRIMARY KEY,
  verified boolean NOT NULL DEFAULT false,
  reliability double precision NOT NULL CHECK (reliability >= 0 AND reliability <= 1.5)
);

CREATE TABLE IF NOT EXISTS mitos_hfa.event (
  event_id text PRIMARY KEY,
  exposure_id text REFERENCES mitos_hfa.exposure(exposure_id),
  profile_id text NOT NULL,
  feature text NOT NULL,
  signal text NOT NULL,
  strategy_id text NOT NULL,
  strategy_version text NOT NULL,
  baseline_strategy_id text NOT NULL,
  session_id text NOT NULL,
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL,
  context jsonb NOT NULL,
  context_key text NOT NULL,
  outcome smallint CHECK (outcome IN (0, 1)),
  burden double precision,
  sentiment text CHECK (sentiment IN ('good', 'improve')),
  reviewer_id text REFERENCES mitos_hfa.reviewer(reviewer_id),
  annotation jsonb
);

-- Ciphertext only. Raw text is never written to event, exposure, logs or audit metadata.
CREATE TABLE IF NOT EXISTS mitos_hfa.feedback_text (
  event_id text PRIMARY KEY REFERENCES mitos_hfa.event(event_id) ON DELETE CASCADE,
  ciphertext text NOT NULL
);

CREATE TABLE IF NOT EXISTS mitos_hfa.candidate (
  candidate_id text PRIMARY KEY,
  created_at timestamptz NOT NULL,
  feature text NOT NULL,
  strategy_id text NOT NULL,
  baseline_strategy_id text NOT NULL,
  scope text NOT NULL CHECK (scope IN ('global', 'group', 'profile')),
  context_key text,
  profile_id text,
  adaptation jsonb NOT NULL,
  training jsonb NOT NULL,
  holdout jsonb NOT NULL,
  status text NOT NULL CHECK (status IN ('pending_review', 'rejected', 'approved', 'shadow', 'canary', 'active', 'rolled_back')),
  rollout_percent double precision NOT NULL CHECK (rollout_percent >= 0 AND rollout_percent <= 100),
  reviewer_id text,
  status_reason text NOT NULL
);

CREATE TABLE IF NOT EXISTS mitos_hfa.safety_alert (
  alert_id text PRIMARY KEY,
  event_id text NOT NULL REFERENCES mitos_hfa.event(event_id) ON DELETE CASCADE,
  strategy_id text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('high', 'critical')),
  reason text NOT NULL,
  created_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('open', 'resolved'))
);

CREATE TABLE IF NOT EXISTS mitos_hfa.paused_strategy (
  strategy_id text PRIMARY KEY,
  reason text NOT NULL,
  actor_id text NOT NULL,
  paused_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mitos_hfa.audit_log (
  audit_id text PRIMARY KEY,
  actor_id text NOT NULL,
  action text NOT NULL,
  entity_id text NOT NULL,
  created_at timestamptz NOT NULL,
  metadata jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS exposure_profile_time_idx ON mitos_hfa.exposure(profile_id, occurred_at);
CREATE INDEX IF NOT EXISTS event_learning_idx ON mitos_hfa.event(feature, strategy_id, context_key, occurred_at) WHERE outcome IS NOT NULL;
CREATE INDEX IF NOT EXISTS event_profile_time_idx ON mitos_hfa.event(profile_id, occurred_at);
CREATE INDEX IF NOT EXISTS event_exposure_idx ON mitos_hfa.event(exposure_id);
CREATE INDEX IF NOT EXISTS candidate_policy_idx ON mitos_hfa.candidate(feature, status, scope, context_key, profile_id);
CREATE INDEX IF NOT EXISTS safety_open_idx ON mitos_hfa.safety_alert(status, created_at);
COMMIT;
