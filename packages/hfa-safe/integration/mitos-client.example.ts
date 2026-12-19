/** Browser wiring for the existing Mitos client. Server-side exposures are recommended. */
import {
  DEFAULT_MITOS_PROFILE,
  MITOS_STORAGE_KEYS,
  MitosBrowserTelemetry,
  parseMitosProfile,
  type MitosProfile,
  type StartTaskRequest,
  type StartTaskResponse,
  type MitosUserFeedback,
} from "@mitosteam/hfa-safe/browser";

export function readMitosProfile(): MitosProfile {
  try {
    return parseMitosProfile(JSON.parse(localStorage.getItem(MITOS_STORAGE_KEYS.profile) ?? "null"));
  } catch {
    return { ...DEFAULT_MITOS_PROFILE };
  }
}

export const mitosTelemetry = new MitosBrowserTelemetry({ getProfile: readMitosProfile });

export interface MitosExposureHandle {
  exposureId: string;
  sessionId: string;
}

/** The server wrapper records the exposure; the browser only retains its random identifiers. */
export async function startMitosTask(input: Omit<StartTaskRequest, "profile">): Promise<{
  result: StartTaskResponse;
  exposure: MitosExposureHandle;
}> {
  const response = await fetch("/api/start-task", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...input, profile: readMitosProfile() }),
  });
  if (!response.ok) throw new Error(`Mitos start-task failed (${response.status})`);
  const exposureId = response.headers.get("x-mitos-exposure-id");
  const sessionId = response.headers.get("x-mitos-session-id");
  if (!exposureId || !sessionId) throw new Error("Mitos exposure identifiers are missing");
  return { result: await response.json() as StartTaskResponse, exposure: { exposureId, sessionId } };
}

export async function completeMitosStep(exposure: MitosExposureHandle): Promise<void> {
  await mitosTelemetry.taskStepCompleted(exposure.exposureId, exposure.sessionId, crypto.randomUUID());
}

export async function skipMitosStep(exposure: MitosExposureHandle): Promise<void> {
  await mitosTelemetry.taskStepSkipped(exposure.exposureId, exposure.sessionId, crypto.randomUUID());
}

export async function requestFurtherBreakdown(exposure: MitosExposureHandle): Promise<void> {
  // A burden signal, not an automatic failure label.
  await mitosTelemetry.taskBreakdownRequested(exposure.exposureId, exposure.sessionId, crypto.randomUUID());
}

export async function completeStudySession(exposure: MitosExposureHandle): Promise<void> {
  await mitosTelemetry.studyCompleted(exposure.exposureId, exposure.sessionId, crypto.randomUUID());
}

export async function markStudyCardAction(exposure: MitosExposureHandle, mode: "simpler" | "example"): Promise<void> {
  await mitosTelemetry.studyCardAction(exposure.exposureId, exposure.sessionId, crypto.randomUUID(), mode);
}

export async function markPriorityOutcome(exposure: MitosExposureHandle, completed: boolean): Promise<void> {
  await mitosTelemetry.priorityOutcome(exposure.exposureId, exposure.sessionId, crypto.randomUUID(), completed);
}

export async function markBuddyHelpfulness(exposure: MitosExposureHandle, helpful: boolean): Promise<void> {
  await mitosTelemetry.buddyFeedback(exposure.exposureId, exposure.sessionId, crypto.randomUUID(), helpful);
}

export async function markFrictionReport(exposure: MitosExposureHandle, userVerified = false): Promise<void> {
  await mitosTelemetry.frictionReported(exposure.exposureId, exposure.sessionId, crypto.randomUUID());
  if (userVerified) {
    await mitosTelemetry.frictionUserVerified(exposure.exposureId, exposure.sessionId, crypto.randomUUID());
  }
}

/** Call after the existing todo toggle; todo text remains only in mitos_todos_v1. */
export async function markTodoOutcome(sessionId: string, completed: boolean): Promise<void> {
  await mitosTelemetry.todoOutcome(sessionId, crypto.randomUUID(), completed);
}

/** Call after the existing feedback save; the note is never converted into a binary outcome. */
export async function submitExistingMitosFeedback(feedback: MitosUserFeedback): Promise<void> {
  await mitosTelemetry.submitFeedback(feedback);
}
