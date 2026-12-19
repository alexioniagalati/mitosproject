import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import express, { type Express, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { Pool } from 'pg';
import {
  AesGcmTextCipher,
  HfaEngine,
  MemoryHfaStore,
  MitosHfaService,
  MitosStrategyAdapters,
  parseMitosProfile,
  type ExposureIds,
  type HfaIdentity,
  type HfaStore,
  type MitosAdaptiveField,
  type MitosBuddyMode,
  type MitosContext,
  type MitosExposureInput,
  type MitosFeature,
  type ReviewerIdentity,
  type TextCipher,
} from '@mitosteam/hfa-safe';
import { createMitosHfaRouter } from '@mitosteam/hfa-safe/express';
import { PostgresHfaStore } from '@mitosteam/hfa-safe/postgres';

export type HfaAdapterKind = keyof typeof MitosStrategyAdapters;

export interface DeployedMitosStrategy {
  strategyVersion: string;
  baselineStrategyId: string;
}

const ALLOWED_ADAPTIVE_FIELDS = new Set<MitosAdaptiveField>([
  'languageLevel',
  'includeExamples',
  'includeGlossary',
  'highlightKeyConcepts',
  'avoidDoubleNegatives',
  'literalLanguage',
]);

const VALID_BUDDY_MODES = new Set<MitosBuddyMode>([
  'general',
  'step_guide',
  'vision_nav',
  'color_assist',
  'captions',
]);

const DEPLOYED_MITOS_STRATEGIES: Record<HfaAdapterKind, DeployedMitosStrategy> = {
  startTask: {
    strategyVersion: 'mitos-server-2026-04',
    baselineStrategyId: 'task-guide:default',
  },
  breakDownStep: {
    strategyVersion: 'mitos-server-2026-04',
    baselineStrategyId: 'task-guide:breakdown-default',
  },
  adaptiveCards: {
    strategyVersion: 'mitos-server-2026-04',
    baselineStrategyId: 'study-help:default',
  },
  simplifyCard: {
    strategyVersion: 'mitos-server-2026-04',
    baselineStrategyId: 'study-help:simplify-default',
  },
  prioritize: {
    strategyVersion: 'mitos-server-2026-04',
    baselineStrategyId: 'time-planner:default',
  },
  buddyAnalyze: {
    strategyVersion: 'mitos-server-2026-04',
    baselineStrategyId: 'buddy:default',
  },
  frictionReport: {
    strategyVersion: 'mitos-server-2026-04',
    baselineStrategyId: 'accessibility-report:default',
  },
};

interface SessionConsentRecord {
  profileId: string;
  learningConsent: boolean;
  rawTextConsent: boolean;
  eligibleFields: MitosAdaptiveField[];
  createdAt: number;
  lastSeenAt: number;
}

const MAX_SESSIONS = 10_000;
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function constantTimeEquals(a: string, b: string): boolean {
  const hashA = createHash('sha256').update(a, 'utf8').digest();
  const hashB = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(hashA, hashB);
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+([^\s]+)$/i);
  return match?.[1] ?? null;
}

function sanitizeAdaptiveFields(raw: unknown): MitosAdaptiveField[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<MitosAdaptiveField>();
  for (const item of raw) {
    if (typeof item === 'string' && ALLOWED_ADAPTIVE_FIELDS.has(item as MitosAdaptiveField)) {
      unique.add(item as MitosAdaptiveField);
    }
  }
  return Array.from(unique);
}

function normalizeAvailableMinutes(raw: unknown): 15 | 45 | 120 | undefined {
  const value = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(value) || value <= 0) return undefined;
  if (value <= 25) return 15;
  if (value <= 75) return 45;
  return 120;
}

function normalizeBuddyMode(raw: unknown): MitosBuddyMode {
  if (typeof raw === 'string' && VALID_BUDDY_MODES.has(raw as MitosBuddyMode)) {
    return raw as MitosBuddyMode;
  }
  return 'general';
}

function normalizeEnergyLevel(raw: unknown): 'low' | 'medium' | 'high' {
  if (raw === 'low' || raw === 'medium' || raw === 'high') return raw;
  return 'medium';
}

function normalizeStudyMode(raw: unknown): 'explain' | 'cards' | 'solve' {
  if (raw === 'explain' || raw === 'cards' || raw === 'solve') return raw;
  return 'cards';
}

function buildTextCipher(): TextCipher | undefined {
  const keyBase64 = process.env.HFA_TEXT_KEY_BASE64?.trim();
  if (!keyBase64) return undefined;
  try {
    return new AesGcmTextCipher(keyBase64);
  } catch (err) {
    console.warn('[HFA-Safe] Ignoring invalid HFA_TEXT_KEY_BASE64 (expected 32-byte base64 key):', err instanceof Error ? err.message : err);
    return undefined;
  }
}

export interface MitosHfaRuntime {
  store: HfaStore;
  storeKind: 'postgres' | 'memory';
  service: MitosHfaService;
  engine: HfaEngine;
  middleware: Record<HfaAdapterKind, RequestHandler>;
}

export function setupMitosHfa(app: Express): MitosHfaRuntime {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  let store: HfaStore;
  let storeKind: 'postgres' | 'memory';

  if (databaseUrl) {
    const pool = new Pool({ connectionString: databaseUrl });
    store = new PostgresHfaStore(pool);
    storeKind = 'postgres';
  } else {
    store = new MemoryHfaStore();
    storeKind = 'memory';
  }

  const textCipher = buildTextCipher();
  const service = new MitosHfaService(store, {
    ...(textCipher ? { textCipher } : {}),
  });
  const engine = new HfaEngine(store);

  // Server-authoritative pseudonymous session store (keyed by sha256(Bearer token))
  const sessions = new Map<string, SessionConsentRecord>();

  const pruneSessions = () => {
    const now = Date.now();
    for (const [tokenHash, record] of sessions.entries()) {
      if (now - record.lastSeenAt > SESSION_TTL_MS) {
        sessions.delete(tokenHash);
      }
    }
    if (sessions.size >= MAX_SESSIONS) {
      const oldestKey = sessions.keys().next().value;
      if (oldestKey) sessions.delete(oldestKey);
    }
  };

  const getSessionRecord = (req: Request): SessionConsentRecord | null => {
    const token = extractBearerToken(req);
    if (!token || token.length < 16 || token.length > 256) return null;
    const record = sessions.get(sha256Hex(token));
    if (!record) return null;
    if (Date.now() - record.lastSeenAt > SESSION_TTL_MS) {
      sessions.delete(sha256Hex(token));
      return null;
    }
    record.lastSeenAt = Date.now();
    return record;
  };

  const resolveIdentity = async (req: Request): Promise<HfaIdentity> => {
    const session = getSessionRecord(req);
    if (!session) {
      return {
        profileId: 'mitos_unauthenticated',
        learningConsent: false,
        rawTextConsent: false,
        eligibleFields: [],
      };
    }

    const requestLocalOnly = req.body?.profile?.localOnlyMode === true;
    const learningConsent = requestLocalOnly ? false : session.learningConsent;
    const rawTextConsent = learningConsent && session.rawTextConsent;

    return {
      profileId: session.profileId,
      learningConsent,
      rawTextConsent,
      eligibleFields: learningConsent ? [...session.eligibleFields] : [],
    };
  };

  const isAuthorizedOperator = (req: Request): boolean => {
    const configuredSecret = process.env.HFA_OPERATOR_TOKEN?.trim();
    if (!configuredSecret) return false;
    const provided =
      (typeof req.headers['x-hfa-operator-token'] === 'string'
        ? req.headers['x-hfa-operator-token'].trim()
        : null) ?? extractBearerToken(req);
    if (!provided) return false;
    return constantTimeEquals(provided, configuredSecret);
  };

  const requireOperator: RequestHandler = (req, res, next) => {
    if (!process.env.HFA_OPERATOR_TOKEN?.trim()) {
      res.status(403).json({
        error: 'HFA operator endpoints are disabled until HFA_OPERATOR_TOKEN is configured.',
      });
      return;
    }
    if (!isAuthorizedOperator(req)) {
      res.status(403).json({ error: 'Operator authorization required.' });
      return;
    }
    next();
  };

  const operatorId = (req: Request): string => {
    const raw = req.headers['x-hfa-operator-id'];
    if (typeof raw === 'string') {
      const cleaned = raw.trim().replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 64);
      if (cleaned) return cleaned;
    }
    return 'operator';
  };

  const resolveReviewer = async (req: Request): Promise<ReviewerIdentity | null> => {
    if (!isAuthorizedOperator(req)) return null;
    const rawReviewerId = req.headers['x-hfa-reviewer-id'];
    if (typeof rawReviewerId !== 'string' || !rawReviewerId.trim()) return null;
    const reviewerId = rawReviewerId.trim();
    const reviewers = await store.listReviewers();
    const found = reviewers.find((item) => item.reviewerId === reviewerId && item.verified);
    return found ?? null;
  };

  const instrument = (
    kind: HfaAdapterKind,
    feature: MitosFeature,
    contextFor: (body: Record<string, unknown>) => MitosContext,
    exposureFor: (body: Record<string, unknown>, ids: ExposureIds) => MitosExposureInput
  ): RequestHandler => {
    return async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        const identity = await resolveIdentity(req);
        const requestedProfile = parseMitosProfile(body.profile);
        const context = contextFor(body);
        const adaptation = await service.resolveAdaptation(requestedProfile, feature, identity, context);
        const servedHfaProfile = { ...requestedProfile, ...adaptation };
        const deployed = DEPLOYED_MITOS_STRATEGIES[kind];

        const ids: ExposureIds = {
          exposureId: randomUUID(),
          sessionId: randomUUID(),
          occurredAt: new Date().toISOString(),
          servedProfile: servedHfaProfile,
          strategyVersion: deployed.strategyVersion,
          baselineStrategyId: deployed.baselineStrategyId,
        };

        // Only allowlisted generation settings/context enter HFA; raw user text/media/surveys never enter.
        const recordResult = await service.recordExposure(exposureFor(body, ids), identity);
        if (recordResult.status === 'recorded') {
          res.setHeader('x-mitos-exposure-id', ids.exposureId);
          res.setHeader('x-mitos-session-id', ids.sessionId);
        }

        // Preserve all original Mitos profile fields while applying only reviewed active adaptation keys
        if (Object.keys(adaptation).length > 0 && body.profile && typeof body.profile === 'object') {
          req.body = {
            ...body,
            profile: {
              ...(body.profile as Record<string, unknown>),
              ...adaptation,
            },
          };
        }

        next();
      } catch (err) {
        // Never break core accessibility AI flows if telemetry encounters an unexpected error
        console.error(`[HFA-Safe] Middleware fallback on ${kind}:`, err instanceof Error ? err.message : err);
        next();
      }
    };
  };

  const middleware: Record<HfaAdapterKind, RequestHandler> = {
    startTask: instrument(
      'startTask',
      'task-guide',
      (body) => ({ energyLevel: normalizeEnergyLevel(body.energyLevel) }),
      (body, ids) =>
        MitosStrategyAdapters.startTask(
          {
            description: typeof body.description === 'string' ? body.description : undefined,
            imageBase64: typeof body.imageBase64 === 'string' ? body.imageBase64 : undefined,
            imageMimeType: typeof body.imageMimeType === 'string' ? body.imageMimeType : undefined,
            energyLevel: normalizeEnergyLevel(body.energyLevel),
            profile: parseMitosProfile(body.profile),
          },
          ids
        )
    ),
    breakDownStep: instrument(
      'breakDownStep',
      'task-guide',
      () => ({}),
      (body, ids) =>
        MitosStrategyAdapters.breakDownStep(
          {
            stepTitle: typeof body.stepTitle === 'string' ? body.stepTitle : '',
            stepInstruction: typeof body.stepInstruction === 'string' ? body.stepInstruction : '',
            context: typeof body.context === 'string' ? body.context : undefined,
            profile: parseMitosProfile(body.profile),
          },
          ids
        )
    ),
    adaptiveCards: instrument(
      'adaptiveCards',
      'study-help',
      (body) => ({ studyMode: normalizeStudyMode(body.studyMode) }),
      (body, ids) =>
        MitosStrategyAdapters.adaptiveCards(
          {
            text: typeof body.text === 'string' ? body.text : undefined,
            fileBase64: typeof body.fileBase64 === 'string' ? body.fileBase64 : undefined,
            fileMimeType: typeof body.fileMimeType === 'string' ? body.fileMimeType : undefined,
            studyMode: normalizeStudyMode(body.studyMode),
            profile: parseMitosProfile(body.profile),
          },
          ids
        )
    ),
    simplifyCard: instrument(
      'simplifyCard',
      'study-help',
      () => ({}),
      (body, ids) => {
        const rawCard = (body.card && typeof body.card === 'object' ? body.card : {}) as {
          heading?: string;
          body?: string;
        };
        const safeMode: 'simpler' | 'example' = body.mode === 'example' ? 'example' : 'simpler';
        return MitosStrategyAdapters.simplifyCard(
          {
            card: {
              heading: typeof rawCard.heading === 'string' ? rawCard.heading : '',
              body: typeof rawCard.body === 'string' ? rawCard.body : '',
            },
            mode: safeMode,
            profile: parseMitosProfile(body.profile),
          },
          ids
        );
      }
    ),
    prioritize: instrument(
      'prioritize',
      'time-planner',
      (body) => ({
        energyLevel: normalizeEnergyLevel(body.energyLevel),
        ...(normalizeAvailableMinutes(body.availableMinutes)
          ? { availableMinutes: normalizeAvailableMinutes(body.availableMinutes) }
          : {}),
      }),
      (body, ids) =>
        MitosStrategyAdapters.prioritize(
          {
            brainDump: typeof body.brainDump === 'string' ? body.brainDump : '',
            energyLevel: normalizeEnergyLevel(body.energyLevel),
            availableMinutes: normalizeAvailableMinutes(body.availableMinutes) ?? 45,
            completedTitles: Array.isArray(body.completedTitles)
              ? body.completedTitles.filter((item): item is string => typeof item === 'string')
              : [],
            skippedTitles: Array.isArray(body.skippedTitles)
              ? body.skippedTitles.filter((item): item is string => typeof item === 'string')
              : [],
            profile: parseMitosProfile(body.profile),
          },
          ids
        )
    ),
    buddyAnalyze: instrument(
      'buddyAnalyze',
      'buddy',
      (body) => ({ buddyMode: normalizeBuddyMode(body.mode) }),
      (body, ids) =>
        MitosStrategyAdapters.buddyAnalyze(
          {
            message: typeof body.message === 'string' ? body.message : '',
            history: Array.isArray(body.history)
              ? body.history.filter(
                  (m): m is { role: string; text: string } =>
                    Boolean(m && typeof m === 'object' && typeof (m as { role?: unknown }).role === 'string')
                )
              : [],
            screenBase64: typeof body.screenBase64 === 'string' ? body.screenBase64 : undefined,
            screenMimeType: typeof body.screenMimeType === 'string' ? body.screenMimeType : undefined,
            mode: normalizeBuddyMode(body.mode),
            inspectedColor: body.inspectedColor,
            appContext: typeof body.appContext === 'string' ? body.appContext : undefined,
            profile: parseMitosProfile(body.profile),
          },
          ids
        )
    ),
    frictionReport: instrument(
      'frictionReport',
      'accessibility-report',
      () => ({}),
      (body, ids) =>
        MitosStrategyAdapters.frictionReport(
          {
            serviceName: typeof body.serviceName === 'string' ? body.serviceName : '',
            pageUrl: typeof body.pageUrl === 'string' ? body.pageUrl : '',
            barrierDescription: typeof body.barrierDescription === 'string' ? body.barrierDescription : '',
            screenBase64: typeof body.screenBase64 === 'string' ? body.screenBase64 : undefined,
            screenMimeType: typeof body.screenMimeType === 'string' ? body.screenMimeType : undefined,
            profile: parseMitosProfile(body.profile),
          },
          ids
        )
    ),
  };

  const hfaMount = express.Router();
  hfaMount.use(express.json({ limit: '64kb' }));

  // Establish a server-generated pseudonymous session (held in client JS memory, never localStorage)
  hfaMount.post('/session', (_req: Request, res: Response) => {
    pruneSessions();
    const token = randomBytes(32).toString('base64url');
    const now = Date.now();
    const record: SessionConsentRecord = {
      profileId: `mitos_p_${randomUUID()}`,
      learningConsent: false,
      rawTextConsent: false,
      eligibleFields: [],
      createdAt: now,
      lastSeenAt: now,
    };
    sessions.set(sha256Hex(token), record);
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({
      token,
      consent: {
        learningConsent: record.learningConsent,
        rawTextConsent: record.rawTextConsent,
        eligibleFields: record.eligibleFields,
      },
      rawTextCipherConfigured: Boolean(textCipher),
    });
  });

  // Read current server-side consent state
  hfaMount.get('/consent', (req: Request, res: Response) => {
    const record = getSessionRecord(req);
    res.setHeader('Cache-Control', 'no-store');
    if (!record) {
      res.json({
        active: false,
        learningConsent: false,
        rawTextConsent: false,
        eligibleFields: [],
        rawTextCipherConfigured: Boolean(textCipher),
      });
      return;
    }
    res.json({
      active: true,
      learningConsent: record.learningConsent,
      rawTextConsent: record.rawTextConsent,
      eligibleFields: [...record.eligibleFields],
      rawTextCipherConfigured: Boolean(textCipher),
    });
  });

  // Update server-side consent preferences for the authenticated pseudonymous session
  hfaMount.put('/consent', (req: Request, res: Response) => {
    const record = getSessionRecord(req);
    if (!record) {
      res.status(401).json({ error: 'Valid HFA session token required.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const learningConsent = body.learningConsent === true;
    const rawTextConsent = learningConsent && body.rawTextConsent === true;
    const eligibleFields = learningConsent ? sanitizeAdaptiveFields(body.eligibleFields) : [];

    record.learningConsent = learningConsent;
    record.rawTextConsent = rawTextConsent;
    record.eligibleFields = eligibleFields;
    record.lastSeenAt = Date.now();

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      active: true,
      learningConsent: record.learningConsent,
      rawTextConsent: record.rawTextConsent,
      eligibleFields: [...record.eligibleFields],
      rawTextCipherConfigured: Boolean(textCipher),
    });
  });

  // Operator-only verified reviewer registration (supports human review & safety resume)
  hfaMount.post('/reviewers', requireOperator, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const reviewerId = typeof body.reviewerId === 'string' ? body.reviewerId.trim() : '';
      const verified = body.verified === true;
      const reliability = typeof body.reliability === 'number' ? body.reliability : 0.85;
      if (!reviewerId || reviewerId.length > 100) {
        res.status(400).json({ error: 'Valid reviewerId is required.' });
        return;
      }
      if (!Number.isFinite(reliability) || reliability < 0 || reliability > 1) {
        res.status(400).json({ error: 'reliability must be between 0 and 1.' });
        return;
      }
      await store.saveReviewer({ reviewerId, verified, reliability });
      res.status(201).json({ reviewer: { reviewerId, verified, reliability } });
    } catch (err) {
      next(err);
    }
  });

  // Operator-only status overview
  hfaMount.get('/governance/status', requireOperator, async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const reviewers = await store.listReviewers();
      const events = await store.listEvents();
      res.json({
        storeKind,
        rawTextCipherConfigured: Boolean(textCipher),
        verifiedReviewerCount: reviewers.filter((r) => r.verified).length,
        recordedEventsCount: events.length,
        automaticActivation: false,
      });
    } catch (err) {
      next(err);
    }
  });

  // Mount the official @mitosteam/hfa-safe Express router
  hfaMount.use(
    createMitosHfaRouter({
      service,
      engine,
      resolveIdentity,
      resolveReviewer,
      requireOperator,
      operatorId,
    })
  );

  // Scoped JSON error handler so stack traces are never exposed
  hfaMount.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'HFA request failed.';
    const status =
      /Invalid|required|must be|cannot|not found|unknown|expected/i.test(message) ? 400 : 500;
    res.status(status).json({ error: status === 500 ? 'Internal HFA processing error.' : message });
  });

  app.use('/api/hfa/v1', hfaMount);

  console.log(
    `[HFA-Safe] Mounted at /api/hfa/v1 (store=${storeKind}, rawTextCipher=${textCipher ? 'enabled' : 'disabled'}, operatorAuth=${process.env.HFA_OPERATOR_TOKEN?.trim() ? 'configured' : 'fail-closed'})`
  );

  return { store, storeKind, service, engine, middleware };
}
