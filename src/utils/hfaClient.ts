import {
  DEFAULT_MITOS_PROFILE,
  MITOS_STORAGE_KEYS,
  MitosBrowserTelemetry,
  parseMitosProfile,
  type MitosFeature,
  type MitosProfile,
  type MitosUserFeedback,
} from '@mitosteam/hfa-safe/browser';
import type { AccessibilityProfile } from '../types/accessibility';
import { SESSION_PROFILE_STORAGE_KEY } from '../hooks/useAccessibilityProfile';

export interface MitosExposureHandle {
  exposureId: string;
  sessionId: string;
}

// Held strictly in JS memory (never localStorage or sessionStorage)
let hfaSessionToken: string | null = null;
let sessionPromise: Promise<string | null> | null = null;
let lastSyncedConsentSignature: string | null = null;
let todoSessionId: string | null = null;

const exposureHandles = new Map<MitosFeature, MitosExposureHandle>();

function createEventId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `evt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function readRawStoredProfile(): Partial<AccessibilityProfile> | null {
  if (typeof window === 'undefined') return null;
  try {
    const fromSession = window.sessionStorage.getItem(SESSION_PROFILE_STORAGE_KEY);
    if (fromSession) return JSON.parse(fromSession) as Partial<AccessibilityProfile>;
    const fromLocal = window.localStorage.getItem(MITOS_STORAGE_KEYS.profile);
    if (fromLocal) return JSON.parse(fromLocal) as Partial<AccessibilityProfile>;
  } catch {
    // ignore storage errors
  }
  return null;
}

export function readMitosHfaProfile(): MitosProfile {
  const raw = readRawStoredProfile();
  if (!raw) return { ...DEFAULT_MITOS_PROFILE };
  return parseMitosProfile(raw);
}

export function getHfaAuthHeaders(): Record<string, string> {
  if (!hfaSessionToken) return {};
  return { Authorization: `Bearer ${hfaSessionToken}` };
}

export function hasActiveHfaSession(): boolean {
  return Boolean(hfaSessionToken);
}

export function recordFeatureExposureHandle(
  feature: MitosFeature,
  exposureId: string | null,
  sessionId: string | null
): void {
  if (!exposureId || !sessionId) return;
  exposureHandles.set(feature, { exposureId, sessionId });
}

export function getFeatureExposureHandle(feature: MitosFeature): MitosExposureHandle | null {
  return exposureHandles.get(feature) ?? null;
}

export async function ensureHfaSession(): Promise<string | null> {
  if (hfaSessionToken) return hfaSessionToken;
  if (sessionPromise) return sessionPromise;

  sessionPromise = (async () => {
    try {
      const res = await fetch('/api/hfa/v1/session', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { token?: string };
      if (typeof data.token === 'string' && data.token.length >= 16) {
        hfaSessionToken = data.token;
        return hfaSessionToken;
      }
      return null;
    } catch {
      return null;
    } finally {
      sessionPromise = null;
    }
  })();

  return sessionPromise;
}

export async function syncHfaConsent(profile: AccessibilityProfile): Promise<void> {
  const effectiveLearning = profile.hfaLearningConsent === true && !profile.localOnlyMode;
  const effectiveRawText = effectiveLearning && profile.hfaRawTextConsent === true;
  const effectiveFields = effectiveLearning ? [...profile.hfaEligibleFields] : [];

  // Never open a network session when user has not opted in or is in local-only mode
  if (!effectiveLearning && !hfaSessionToken) {
    lastSyncedConsentSignature = null;
    return;
  }

  const signature = JSON.stringify({
    l: effectiveLearning,
    r: effectiveRawText,
    f: [...effectiveFields].sort(),
  });
  if (hfaSessionToken && lastSyncedConsentSignature === signature) {
    return;
  }

  const token = effectiveLearning ? await ensureHfaSession() : hfaSessionToken;
  if (!token) return;

  try {
    const res = await fetch('/api/hfa/v1/consent', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        learningConsent: effectiveLearning,
        rawTextConsent: effectiveRawText,
        eligibleFields: effectiveFields,
      }),
    });
    if (res.ok) {
      lastSyncedConsentSignature = signature;
    }
  } catch {
    // Non-blocking: never disrupt the user's accessibility flow
  }
}

export async function eraseHfaProfile(): Promise<{ erasedOnServer: boolean }> {
  exposureHandles.clear();
  todoSessionId = null;

  if (!hfaSessionToken) {
    return { erasedOnServer: false };
  }

  try {
    const res = await fetch('/api/hfa/v1/profile/erase', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${hfaSessionToken}`,
      },
      body: JSON.stringify({}),
    });
    lastSyncedConsentSignature = null;
    return { erasedOnServer: res.ok };
  } catch {
    return { erasedOnServer: false };
  }
}

const authorizedFetch: typeof globalThis.fetch = (input, init) => {
  const headers = new Headers(init?.headers ?? {});
  if (hfaSessionToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${hfaSessionToken}`);
  }
  return globalThis.fetch(input, {
    ...init,
    headers,
    credentials: 'same-origin',
  });
};

const telemetry = new MitosBrowserTelemetry({
  getProfile: readMitosHfaProfile,
  fetchImpl: authorizedFetch,
  basePath: '/api/hfa/v1',
});

function canSendSignals(): boolean {
  const profile = readMitosHfaProfile();
  return profile.hfaLearningConsent === true && !profile.localOnlyMode;
}

async function runSafeTelemetry(action: () => Promise<void>): Promise<void> {
  if (!canSendSignals()) return;
  try {
    await action();
  } catch {
    // Telemetry is strictly best-effort and must never disturb user workflows
  }
}

export function notifyTaskStepCompleted(): void {
  const handle = getFeatureExposureHandle('task-guide');
  if (!handle) return;
  void runSafeTelemetry(() =>
    telemetry.taskStepCompleted(handle.exposureId, handle.sessionId, createEventId())
  );
}

export function notifyTaskStepSkipped(): void {
  const handle = getFeatureExposureHandle('task-guide');
  if (!handle) return;
  void runSafeTelemetry(() =>
    telemetry.taskStepSkipped(handle.exposureId, handle.sessionId, createEventId())
  );
}

export function notifyTaskBreakdownRequested(): void {
  const handle = getFeatureExposureHandle('task-guide');
  if (!handle) return;
  void runSafeTelemetry(() =>
    telemetry.taskBreakdownRequested(handle.exposureId, handle.sessionId, createEventId())
  );
}

export function notifyStudyCompleted(): void {
  const handle = getFeatureExposureHandle('study-help');
  if (!handle) return;
  void runSafeTelemetry(() =>
    telemetry.studyCompleted(handle.exposureId, handle.sessionId, createEventId())
  );
}

export function notifyStudyCardAction(mode: 'simpler' | 'example'): void {
  const handle = getFeatureExposureHandle('study-help');
  if (!handle) return;
  void runSafeTelemetry(() =>
    telemetry.studyCardAction(handle.exposureId, handle.sessionId, createEventId(), mode)
  );
}

export function notifyPriorityOutcome(completed: boolean): void {
  const handle = getFeatureExposureHandle('time-planner');
  if (!handle) return;
  void runSafeTelemetry(() =>
    telemetry.priorityOutcome(handle.exposureId, handle.sessionId, createEventId(), completed)
  );
}

export function notifyTodoOutcome(completed: boolean): void {
  void runSafeTelemetry(async () => {
    const raw = readRawStoredProfile();
    if (raw) await syncHfaConsent(raw as AccessibilityProfile);
    if (!todoSessionId) todoSessionId = createEventId();
    await telemetry.todoOutcome(todoSessionId, createEventId(), completed);
  });
}

export function notifyBuddyHelpful(helpful: boolean): void {
  const handle = getFeatureExposureHandle('buddy');
  if (!handle) return;
  void runSafeTelemetry(() =>
    telemetry.buddyFeedback(handle.exposureId, handle.sessionId, createEventId(), helpful)
  );
}

export function notifyFrictionReported(): void {
  const handle = getFeatureExposureHandle('accessibility-report');
  if (!handle) return;
  void runSafeTelemetry(() =>
    telemetry.frictionReported(handle.exposureId, handle.sessionId, createEventId())
  );
}

export function notifyFrictionUserVerified(): void {
  const handle = getFeatureExposureHandle('accessibility-report');
  if (!handle) return;
  void runSafeTelemetry(() =>
    telemetry.frictionUserVerified(handle.exposureId, handle.sessionId, createEventId())
  );
}

export function notifyGeneralFeedback(feedback: MitosUserFeedback): void {
  void runSafeTelemetry(async () => {
    const raw = readRawStoredProfile();
    if (raw) await syncHfaConsent(raw as AccessibilityProfile);
    await telemetry.submitFeedback(feedback);
  });
}
