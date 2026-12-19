import type { MitosSignal } from "./contracts.js";

export interface OutcomeSemantics {
  outcome: 0 | 1 | null;
  burden: number | null;
  requiresExposure: boolean;
}

const outcomes: Record<MitosSignal, OutcomeSemantics> = {
  task_step_completed: { outcome: 1, burden: null, requiresExposure: true },
  task_step_skipped: { outcome: 0, burden: 0.5, requiresExposure: true },
  task_breakdown_requested: { outcome: null, burden: 0.35, requiresExposure: true },
  study_session_completed: { outcome: 1, burden: null, requiresExposure: true },
  study_card_simpler_requested: { outcome: null, burden: 0.3, requiresExposure: true },
  study_card_example_requested: { outcome: null, burden: null, requiresExposure: true },
  priority_completed: { outcome: 1, burden: null, requiresExposure: true },
  priority_skipped: { outcome: 0, burden: 0.4, requiresExposure: true },
  todo_completed: { outcome: 1, burden: null, requiresExposure: false },
  todo_reopened: { outcome: 0, burden: null, requiresExposure: false },
  buddy_helpful: { outcome: 1, burden: null, requiresExposure: true },
  buddy_not_helpful: { outcome: 0, burden: 0.25, requiresExposure: true },
  feedback_submitted: { outcome: null, burden: null, requiresExposure: false },
  friction_reported: { outcome: null, burden: 0.5, requiresExposure: true },
  friction_user_verified: { outcome: null, burden: null, requiresExposure: true },
};

export function mitosOutcomeSemantics(signal: MitosSignal): OutcomeSemantics {
  return outcomes[signal];
}
