import type {
  AccessibilityProfile,
  AdaptiveCard,
  AdaptiveCardsResponse,
  BuddyMode,
  EnergyLevel,
  FrictionReport,
  InspectedColor,
  PrioritizeResponse,
  TaskPlanResponse,
  TaskStep,
} from '../types/accessibility';
import { PROFILE_STORAGE_KEY } from '../hooks/useAccessibilityProfile';

const LOCAL_ONLY_ERROR =
  'Η λειτουργία «Μόνο τοπικά» είναι ενεργή στις ρυθμίσεις Απορρήτου. Απενεργοποίησέ την για να χρησιμοποιήσεις αιτήματα AI στο cloud.';

function isLocalOnlyModeActive(explicitProfile?: AccessibilityProfile): boolean {
  if (explicitProfile) {
    return Boolean(explicitProfile.localOnlyMode);
  }
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<AccessibilityProfile>;
    return Boolean(parsed.localOnlyMode);
  } catch {
    return false;
  }
}

async function postJson<T>(
  url: string,
  payload: unknown,
  explicitProfile?: AccessibilityProfile,
  signal?: AbortSignal
): Promise<T> {
  if (isLocalOnlyModeActive(explicitProfile)) {
    throw new Error(LOCAL_ONLY_ERROR);
  }
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Σφάλμα διακομιστή (${res.status})`);
  }
  return data as T;
}

export function startTaskApi(params: {
  description?: string;
  imageBase64?: string;
  imageMimeType?: string;
  energyLevel?: EnergyLevel;
  profile: AccessibilityProfile;
}): Promise<TaskPlanResponse> {
  return postJson<TaskPlanResponse>('/api/start-task', params, params.profile);
}

export function breakDownStepApi(params: {
  stepTitle: string;
  stepInstruction: string;
  context: string;
  profile: AccessibilityProfile;
}): Promise<{ microSteps: TaskStep[] }> {
  return postJson<{ microSteps: TaskStep[] }>('/api/break-down-step', params, params.profile);
}

export function createAdaptiveCardsApi(params: {
  text?: string;
  fileBase64?: string;
  fileMimeType?: string;
  studyMode?: 'explain' | 'cards' | 'solve';
  profile: AccessibilityProfile;
}): Promise<AdaptiveCardsResponse> {
  return postJson<AdaptiveCardsResponse>('/api/adaptive-cards', params, params.profile);
}

export function simplifyCardApi(params: {
  card: AdaptiveCard;
  mode: 'simpler' | 'example' | 'deeper';
  profile: AccessibilityProfile;
}): Promise<Omit<AdaptiveCard, 'id' | 'originalExcerpt'>> {
  return postJson<Omit<AdaptiveCard, 'id' | 'originalExcerpt'>>(
    '/api/simplify-card',
    params,
    params.profile
  );
}

export function prioritizeBrainDumpApi(params: {
  brainDump: string;
  energyLevel: EnergyLevel;
  availableMinutes: number;
  clarifications?: Array<{ question: string; answer: string }>;
  completedTitles?: string[];
  skippedTitles?: string[];
  profile: AccessibilityProfile;
}): Promise<PrioritizeResponse> {
  return postJson<PrioritizeResponse>('/api/prioritize', params, params.profile);
}

export function buddyAnalyzeApi(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  screenBase64?: string;
  screenMimeType?: string;
  mode: BuddyMode;
  inspectedColor?: InspectedColor | null;
  appContext?: string;
  profile: AccessibilityProfile;
}): Promise<{
  reply: string;
  nextSingleAction?: string;
  screenElements?: Array<{ label: string; purpose: string; locationHint: string }>;
  colorGuidance?: {
    identifiedColor: string;
    meaningInContext: string;
    alternativePalette: string[];
  };
}> {
  return postJson('/api/buddy/analyze', params, params.profile);
}

export function createFrictionReportApi(params: {
  serviceName: string;
  pageUrl: string;
  barrierDescription: string;
  screenBase64?: string;
  screenMimeType?: string;
  profile: AccessibilityProfile;
}): Promise<
  Omit<FrictionReport, 'id' | 'createdAt' | 'serviceName' | 'pageUrl' | 'verifiedByUser'>
> {
  return postJson('/api/buddy/friction-report', params, params.profile);
}

export function transcribeAudioApi(
  audioBase64: string,
  mimeType: string
): Promise<{ transcript: string }> {
  return postJson('/api/speech/transcribe', { audioBase64, mimeType });
}

export function synthesizeSpeechApi(
  text: string,
  signal?: AbortSignal
): Promise<{ audioBase64: string; mimeType: string }> {
  return postJson('/api/speech/tts', { text }, undefined, signal);
}
