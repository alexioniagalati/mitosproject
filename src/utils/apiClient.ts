import type {
  AccessibilityProfile,
  ActiveRecallEvaluation,
  AdaptiveCard,
  AdaptiveCardsResponse,
  BuddyMode,
  EnergyLevel,
  FrictionReport,
  InspectedColor,
  MemoryPromptAnswer,
  MemoryPromptsResponse,
  MitosMode,
  PrioritizeResponse,
  StudyQuizResponse,
  StudySolverResponse,
  TaskPlanResponse,
  TaskStep,
  WeeklyScheduleResponse,
} from '../types/accessibility';
import { PROFILE_STORAGE_KEY } from '../hooks/useAccessibilityProfile';
import type { MitosFeature } from '@mitosteam/hfa-safe/browser';
import {
  getHfaAuthHeaders,
  recordFeatureExposureHandle,
  syncHfaConsent,
} from './hfaClient';

const LOCAL_ONLY_ERROR =
  'Η λειτουργία «Μόνο τοπικά» είναι ενεργή στις ρυθμίσεις Απορρήτου. Απενεργοποίησέ την για να χρησιμοποιήσεις αιτήματα AI στο cloud.';

export const AI_CACHE_STORAGE_KEY = 'mitos_ai_cache_v1';
const CLIENT_CACHE_MAX_ENTRIES = 35;
const CLIENT_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const CLIENT_CACHE_MAX_CHARS = 850_000;

interface CachedEntry {
  key: string;
  ts: number;
  data: unknown;
}

const memoryCache = new Map<string, CachedEntry>();
const inFlightRequests = new Map<string, Promise<unknown>>();
let storageHydrated = false;

function fnv1aHash(str: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}`;
}

function fingerprintMedia(base64?: string, mimeType?: string): string {
  if (!base64) return '';
  const len = base64.length;
  const mid = Math.floor(len / 2);
  const sample = `${mimeType || ''}|${len}|${base64.slice(0, 96)}|${base64.slice(mid, mid + 96)}|${base64.slice(-96)}`;
  return fnv1aHash(sample);
}

function relevantProfileFingerprint(profile?: AccessibilityProfile): Record<string, unknown> | null {
  if (!profile) return null;
  return {
    d: profile.difficulties,
    sg: profile.stepGranularity,
    ll: profile.languageLevel,
    dn: profile.avoidDoubleNegatives,
    lit: profile.literalLanguage,
    ex: profile.includeExamples,
    gl: profile.includeGlossary,
    cb: profile.colorBlindSupport,
    er: profile.easyReading,
    uc: (profile.userContext || '').trim().toLowerCase(),
    sc: profile.surveyConsent ? profile.surveyAnswers : null,
  };
}

function normalizeCacheKey(url: string, keyPayload: unknown): string {
  return `${url}:${fnv1aHash(JSON.stringify(keyPayload))}`;
}

function hydrateMemoryCache(): void {
  if (storageHydrated || typeof window === 'undefined') return;
  storageHydrated = true;
  try {
    const raw = window.localStorage.getItem(AI_CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as CachedEntry[];
    if (!Array.isArray(parsed)) return;
    const now = Date.now();
    for (const entry of parsed) {
      if (entry && typeof entry.key === 'string' && now - entry.ts < CLIENT_CACHE_TTL_MS) {
        memoryCache.set(entry.key, entry);
      }
    }
  } catch {
    // ignore corrupt cache
  }
}

function persistMemoryCache(): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Array.from(memoryCache.values()).slice(-CLIENT_CACHE_MAX_ENTRIES);
    let serialized = JSON.stringify(entries);
    while (serialized.length > CLIENT_CACHE_MAX_CHARS && entries.length > 1) {
      entries.shift();
      serialized = JSON.stringify(entries);
    }
    window.localStorage.setItem(AI_CACHE_STORAGE_KEY, serialized);
  } catch {
    // ignore storage quota errors
  }
}

function getCachedValue<T>(cacheKey: string): T | null {
  hydrateMemoryCache();
  const entry = memoryCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() - entry.ts > CLIENT_CACHE_TTL_MS) {
    memoryCache.delete(cacheKey);
    return null;
  }
  // Refresh LRU recency
  memoryCache.delete(cacheKey);
  memoryCache.set(cacheKey, entry);
  return entry.data as T;
}

function setCachedValue(cacheKey: string, data: unknown): void {
  hydrateMemoryCache();
  if (memoryCache.has(cacheKey)) {
    memoryCache.delete(cacheKey);
  }
  while (memoryCache.size >= CLIENT_CACHE_MAX_ENTRIES) {
    const oldest = memoryCache.keys().next().value;
    if (!oldest) break;
    memoryCache.delete(oldest);
  }
  memoryCache.set(cacheKey, { key: cacheKey, ts: Date.now(), data });
  persistMemoryCache();
}

export function clearClientAiCache(): void {
  memoryCache.clear();
  inFlightRequests.clear();
  storageHydrated = true;
  try {
    window.localStorage.removeItem(AI_CACHE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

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
  options?: {
    explicitProfile?: AccessibilityProfile;
    signal?: AbortSignal;
    cacheKey?: string;
    dedupKey?: string;
    hfaFeature?: MitosFeature;
  }
): Promise<T> {
  if (isLocalOnlyModeActive(options?.explicitProfile)) {
    throw new Error(LOCAL_ONLY_ERROR);
  }

  const hfaLearningActive = Boolean(
    options?.hfaFeature &&
      options?.explicitProfile?.hfaLearningConsent === true &&
      !options?.explicitProfile?.localOnlyMode
  );

  // When explicit HFA learning consent is active, hit the server so reviewed adaptations
  // and genuine exposure IDs are recorded without faking handles from local cache.
  const cacheKey = hfaLearningActive ? undefined : options?.cacheKey;
  if (cacheKey) {
    const cached = getCachedValue<T>(cacheKey);
    if (cached !== null) {
      return cached;
    }
  }

  const inflightKey = cacheKey || options?.dedupKey;
  if (inflightKey && !options?.signal) {
    const existing = inFlightRequests.get(inflightKey);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const runFetch = (async (): Promise<T> => {
    if (hfaLearningActive && options?.explicitProfile) {
      await syncHfaConsent(options.explicitProfile);
    }

    const res = await fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options?.hfaFeature ? getHfaAuthHeaders() : {}),
      },
      body: JSON.stringify(payload),
      signal: options?.signal,
    });

    if (options?.hfaFeature && res.ok) {
      recordFeatureExposureHandle(
        options.hfaFeature,
        res.headers.get('x-mitos-exposure-id'),
        res.headers.get('x-mitos-session-id')
      );
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `Σφάλμα διακομιστή (${res.status})`);
    }
    if (cacheKey) {
      setCachedValue(cacheKey, data);
    }
    return data as T;
  })();

  if (inflightKey && !options?.signal) {
    inFlightRequests.set(inflightKey, runFetch);
    runFetch.finally(() => {
      if (inFlightRequests.get(inflightKey) === runFetch) {
        inFlightRequests.delete(inflightKey);
      }
    });
  }

  return runFetch;
}

export function startTaskApi(params: {
  description?: string;
  imageBase64?: string;
  imageMimeType?: string;
  energyLevel?: EnergyLevel;
  profile: AccessibilityProfile;
}): Promise<TaskPlanResponse> {
  const cacheKey = normalizeCacheKey('/api/start-task', {
    desc: (params.description || '').trim(),
    img: fingerprintMedia(params.imageBase64, params.imageMimeType),
    energy: params.energyLevel || 'medium',
    p: relevantProfileFingerprint(params.profile),
  });
  return postJson<TaskPlanResponse>('/api/start-task', params, {
    explicitProfile: params.profile,
    cacheKey,
    hfaFeature: 'task-guide',
  });
}

export function breakDownStepApi(params: {
  stepTitle: string;
  stepInstruction: string;
  context: string;
  profile: AccessibilityProfile;
}): Promise<{ microSteps: TaskStep[] }> {
  const cacheKey = normalizeCacheKey('/api/break-down-step', {
    t: params.stepTitle.trim(),
    i: params.stepInstruction.trim(),
    c: params.context.trim(),
    p: relevantProfileFingerprint(params.profile),
  });
  return postJson<{ microSteps: TaskStep[] }>('/api/break-down-step', params, {
    explicitProfile: params.profile,
    cacheKey,
    hfaFeature: 'task-guide',
  });
}

export function createAdaptiveCardsApi(params: {
  text?: string;
  fileBase64?: string;
  fileMimeType?: string;
  studyMode?: 'explain' | 'cards' | 'solve';
  profile: AccessibilityProfile;
}): Promise<AdaptiveCardsResponse> {
  const cacheKey = normalizeCacheKey('/api/adaptive-cards', {
    text: (params.text || '').trim(),
    file: fingerprintMedia(params.fileBase64, params.fileMimeType),
    mode: params.studyMode || 'cards',
    p: relevantProfileFingerprint(params.profile),
  });
  return postJson<AdaptiveCardsResponse>('/api/adaptive-cards', params, {
    explicitProfile: params.profile,
    cacheKey,
    hfaFeature: 'study-help',
  });
}

export function simplifyCardApi(params: {
  card: AdaptiveCard;
  mode: 'simpler' | 'example' | 'deeper';
  profile: AccessibilityProfile;
}): Promise<Omit<AdaptiveCard, 'id' | 'originalExcerpt'>> {
  const cacheKey = normalizeCacheKey('/api/simplify-card', {
    h: params.card.heading,
    b: params.card.body,
    o: params.card.originalExcerpt,
    m: params.mode,
    p: relevantProfileFingerprint(params.profile),
  });
  return postJson<Omit<AdaptiveCard, 'id' | 'originalExcerpt'>>('/api/simplify-card', params, {
    explicitProfile: params.profile,
    cacheKey,
    hfaFeature: 'study-help',
  });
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
  const cacheKey = normalizeCacheKey('/api/prioritize', {
    bd: params.brainDump.trim(),
    e: params.energyLevel,
    m: params.availableMinutes,
    cl: params.clarifications || [],
    co: params.completedTitles || [],
    sk: params.skippedTitles || [],
    p: relevantProfileFingerprint(params.profile),
  });
  return postJson<PrioritizeResponse>('/api/prioritize', params, {
    explicitProfile: params.profile,
    cacheKey,
    hfaFeature: 'time-planner',
  });
}

export function weeklyMemoryPromptsApi(params: {
  weeklyObligations: string;
  selectedDays: string[];
  energyLevel: EnergyLevel;
  previousQuestions?: string[];
  profile: AccessibilityProfile;
}): Promise<MemoryPromptsResponse> {
  const cacheKey = normalizeCacheKey('/api/weekly-schedule/memory-prompts', {
    ob: params.weeklyObligations.trim(),
    days: params.selectedDays,
    e: params.energyLevel,
    prev: params.previousQuestions || [],
    p: relevantProfileFingerprint(params.profile),
  });
  return postJson<MemoryPromptsResponse>('/api/weekly-schedule/memory-prompts', params, {
    explicitProfile: params.profile,
    cacheKey,
  });
}

export function generateWeeklyScheduleApi(params: {
  weeklyObligations: string;
  selectedDays: string[];
  energyLevel: EnergyLevel;
  memoryAnswers: MemoryPromptAnswer[];
  profile: AccessibilityProfile;
}): Promise<WeeklyScheduleResponse> {
  const cacheKey = normalizeCacheKey('/api/weekly-schedule/generate', {
    ob: params.weeklyObligations.trim(),
    days: params.selectedDays,
    e: params.energyLevel,
    ans: params.memoryAnswers,
    p: relevantProfileFingerprint(params.profile),
  });
  return postJson<WeeklyScheduleResponse>('/api/weekly-schedule/generate', params, {
    explicitProfile: params.profile,
    cacheKey,
  });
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
  // Trim chat history sent over the wire to the 4 most recent turns (max 280 chars each)
  const compactHistory = params.history.slice(-4).map((m) => ({
    role: m.role,
    text: m.text.slice(0, 280),
  }));
  const compactPayload = {
    ...params,
    history: compactHistory,
  };
  const dedupKey = normalizeCacheKey('/api/buddy/analyze', {
    msg: params.message.trim(),
    h: compactHistory,
    img: fingerprintMedia(params.screenBase64, params.screenMimeType),
    mode: params.mode,
    col: params.inspectedColor ? `${params.inspectedColor.hex}@${params.inspectedColor.xPercent}` : '',
  });
  return postJson('/api/buddy/analyze', compactPayload, {
    explicitProfile: params.profile,
    dedupKey,
    hfaFeature: 'buddy',
  });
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
  const cacheKey = normalizeCacheKey('/api/buddy/friction-report', {
    s: params.serviceName.trim(),
    u: params.pageUrl.trim(),
    b: params.barrierDescription.trim(),
    img: fingerprintMedia(params.screenBase64, params.screenMimeType),
    p: relevantProfileFingerprint(params.profile),
  });
  return postJson('/api/buddy/friction-report', params, {
    explicitProfile: params.profile,
    cacheKey,
    hfaFeature: 'accessibility-report',
  });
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
  return postJson('/api/speech/tts', { text }, { signal });
}

export function evaluateActiveRecallApi(params: {
  prompt: string;
  referenceAnswer: string;
  userAnswer: string;
  profile: AccessibilityProfile;
}): Promise<ActiveRecallEvaluation> {
  return postJson<ActiveRecallEvaluation>('/api/study/active-recall', params, {
    explicitProfile: params.profile,
  });
}

export function generateStudyQuizApi(params: {
  text?: string;
  fileBase64?: string;
  fileMimeType?: string;
  mode: MitosMode;
  profile: AccessibilityProfile;
}): Promise<StudyQuizResponse> {
  return postJson<StudyQuizResponse>('/api/study/quiz', params, {
    explicitProfile: params.profile,
  });
}

export function solveStudyProblemApi(params: {
  problemText?: string;
  fileBase64?: string;
  fileMimeType?: string;
  simplifyStepTitle?: string;
  simplifyStepText?: string;
  profile: AccessibilityProfile;
}): Promise<StudySolverResponse & { simplerExplanation?: string }> {
  return postJson<StudySolverResponse & { simplerExplanation?: string }>(
    '/api/study/solve',
    params,
    { explicitProfile: params.profile }
  );
}

