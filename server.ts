import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { setupMitosHfa } from './server/hfaIntegration.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface ProfileInput {
  difficulties?: string[];
  stepGranularity?: 'standard' | 'small' | 'micro';
  languageLevel?: 'standard' | 'clear' | 'very-simple';
  avoidDoubleNegatives?: boolean;
  literalLanguage?: boolean;
  highlightKeyConcepts?: boolean;
  includeExamples?: boolean;
  includeGlossary?: boolean;
  colorBlindSupport?: boolean;
  simplifiedInterface?: boolean;
  easyReading?: boolean;
  userContext?: string;
  surveyConsent?: boolean;
  surveyAnswers?: Record<string, string>;
}

function getGenAIClient(apiVersion?: 'v1' | 'v1beta'): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isModelNotFoundError(err: unknown): boolean {
  const e = err as { status?: number; message?: string };
  return e?.status === 404 || (typeof e?.message === 'string' && (e.message.includes('NOT_FOUND') || e.message.includes('404')));
}

function buildAdaptiveEngineDirectives(profile?: ProfileInput): string {
  const p = profile || {};
  const directives: string[] = [
    'Είσαι ο σύντροφος προσβασιμότητας «mitos.». Απάντα ΠΑΝΤΑ στα Ελληνικά, με ήρεμο, ισότιμο και πρακτικό τόνο. Ποτέ ιατρικές διαγνώσεις ή στερεότυπα.',
  ];

  if (Array.isArray(p.difficulties) && p.difficulties.length > 0) {
    const diffLabels: Record<string, string> = {
      vision: 'Όραση (σαφείς λεκτικές περιγραφές)',
      hearing: 'Ακοή (πλήρης γραπτή σαφήνεια)',
      motor: 'Κίνηση (ελάχιστα βήματα/κλικ)',
      focus: 'Εστίαση (μία ιδέα τη φορά)',
    };
    const activeLabels = p.difficulties.map((d) => diffLabels[d]).filter(Boolean);
    if (activeLabels.length > 0) {
      directives.push(`Υποστήριξη: ${activeLabels.join(' · ')}.`);
    }
  }

  if (p.languageLevel === 'very-simple' || p.easyReading) {
    directives.push('Πολύ σύντομες προτάσεις (≤13 λέξεις), απλό λεξιλόγιο, 1 ιδέα ανά πρόταση.');
  } else if (p.languageLevel === 'clear') {
    directives.push('Καθαρή, άμεση διατύπωση χωρίς περιφράσεις.');
  }

  if (p.avoidDoubleNegatives !== false) {
    directives.push('Χωρίς διπλές αρνήσεις.');
  }

  if (p.literalLanguage) {
    directives.push('Αυστηρά κυριολεκτική γλώσσα, χωρίς μεταφορές ή ιδιωματισμούς.');
  }

  if (p.stepGranularity === 'micro') {
    directives.push('Μικροσκοπικά βήματα (1-2 λεπτά, 1 κίνηση).');
  } else if (p.stepGranularity === 'small') {
    directives.push('Μικρά, σαφή βήματα (3-6 λεπτά).');
  }

  if (p.colorBlindSupport) {
    directives.push('Αχρωματοψία: συνδύαζε πάντα χρώμα με θέση, σχήμα ή κείμενο.');
  }

  if (p.includeExamples !== false) {
    directives.push('Δώσε σύντομο πρακτικό παράδειγμα όπου βοηθά.');
  }

  if (typeof p.userContext === 'string' && p.userContext.trim().length > 0) {
    directives.push(`Πλαίσιο χρήστη: «${p.userContext.trim().slice(0, 240)}». Προσάρμοσε παραδείγματα/υπενθυμίσεις.`);
  }

  if (p.surveyConsent && p.surveyAnswers && typeof p.surveyAnswers === 'object') {
    const entries = Object.entries(p.surveyAnswers)
      .filter(([, val]) => typeof val === 'string' && val.trim().length > 0)
      .map(([k, val]) => `${k}: ${val.trim().slice(0, 180)}`);
    if (entries.length > 0) {
      directives.push(`Προτιμήσεις:\n${entries.join('\n')}`);
    }
  }

  return directives.join('\n');
}

// Ephemeral RAM-only LRU cache for idempotent AI responses (30-min TTL, never persisted to disk)
const SERVER_AI_CACHE_LIMIT = 120;
const SERVER_AI_CACHE_TTL_MS = 30 * 60 * 1000;
const serverAiResponseCache = new Map<string, { ts: number; data: unknown }>();

function hashBase64Fingerprint(b64?: string, mime?: string): string {
  if (!b64) return '';
  const sample = `${mime || ''}|${b64.length}|${b64.slice(0, 256)}|${b64.slice(-256)}`;
  return crypto.createHash('sha256').update(sample).digest('hex').slice(0, 20);
}

function normalizeProfileForCache(p?: ProfileInput): Record<string, unknown> | null {
  if (!p) return null;
  return {
    d: p.difficulties || [],
    sg: p.stepGranularity || '',
    ll: p.languageLevel || '',
    dn: p.avoidDoubleNegatives !== false,
    lit: Boolean(p.literalLanguage),
    ex: p.includeExamples !== false,
    gl: p.includeGlossary !== false,
    cb: Boolean(p.colorBlindSupport),
    er: Boolean(p.easyReading),
    uc: (p.userContext || '').trim().toLowerCase(),
    sa: p.surveyConsent ? p.surveyAnswers || null : null,
  };
}

function buildServerCacheKey(route: string, keyPayload: unknown): string {
  const hash = crypto.createHash('sha256').update(JSON.stringify(keyPayload)).digest('hex').slice(0, 28);
  return `${route}:${hash}`;
}

function getServerCached<T>(key: string): T | null {
  const entry = serverAiResponseCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > SERVER_AI_CACHE_TTL_MS) {
    serverAiResponseCache.delete(key);
    return null;
  }
  serverAiResponseCache.delete(key);
  serverAiResponseCache.set(key, entry);
  return entry.data as T;
}

function setServerCached(key: string, data: unknown): void {
  if (serverAiResponseCache.has(key)) {
    serverAiResponseCache.delete(key);
  }
  while (serverAiResponseCache.size >= SERVER_AI_CACHE_LIMIT) {
    const oldest = serverAiResponseCache.keys().next().value;
    if (!oldest) break;
    serverAiResponseCache.delete(oldest);
  }
  serverAiResponseCache.set(key, { ts: Date.now(), data });
}

const MODEL_FALLBACK_CHAIN = [
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
] as const;

function isQuotaOrRateLimitError(err: unknown): boolean {
  const e = err as { status?: number; message?: string };
  return (
    e?.status === 429 ||
    (typeof e?.message === 'string' &&
      (e.message.includes('RESOURCE_EXHAUSTED') || e.message.includes('429')))
  );
}

function supportsThinkingLevel(model: string): boolean {
  return model.startsWith('gemini-3') || model.startsWith('gemini-4');
}

const DEFAULT_DAILY_AI_CALL_LIMIT = 2000;

function getDailyAiCallLimit(): number {
  const parsed = Number(process.env.DAILY_AI_CALL_LIMIT);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.floor(parsed);
  }
  return DEFAULT_DAILY_AI_CALL_LIMIT;
}

function getCurrentUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

let dailyAiUsageDate = getCurrentUtcDateKey();
let dailyAiCallCount = 0;

function consumeDailyGeminiQuota(): void {
  const todayUtc = getCurrentUtcDateKey();
  if (todayUtc !== dailyAiUsageDate) {
    dailyAiUsageDate = todayUtc;
    dailyAiCallCount = 0;
  }
  const limit = getDailyAiCallLimit();
  if (dailyAiCallCount >= limit) {
    throw new Error('DAILY_AI_LIMIT_REACHED');
  }
  dailyAiCallCount += 1;
}

function logGeminiUsage(
  endpoint: string,
  model: string,
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  }
): void {
  const promptTokenCount = usageMetadata?.promptTokenCount ?? 0;
  const candidatesTokenCount = usageMetadata?.candidatesTokenCount ?? 0;
  const totalTokenCount = usageMetadata?.totalTokenCount ?? promptTokenCount + candidatesTokenCount;
  console.log(
    `[Gemini Usage] endpoint=${endpoint} model=${model} promptTokenCount=${promptTokenCount} candidatesTokenCount=${candidatesTokenCount} totalTokenCount=${totalTokenCount} dailyCalls=${dailyAiCallCount}/${getDailyAiCallLimit()}`
  );
}

async function generateContentWithFallback(params: {
  endpoint: string;
  contents: Parameters<GoogleGenAI['models']['generateContent']>[0]['contents'];
  config?: Record<string, unknown>;
  models?: readonly string[];
}) {
  const ai = getGenAIClient();
  const chain = params.models ?? MODEL_FALLBACK_CHAIN;
  let lastError: unknown;

  for (let i = 0; i < chain.length; i++) {
    const model = chain[i];
    const config = params.config ? { ...params.config } : undefined;
    if (config && !supportsThinkingLevel(model) && 'thinkingConfig' in config) {
      delete config.thinkingConfig;
    }

    consumeDailyGeminiQuota();
    try {
      const response = await ai.models.generateContent({
        model,
        contents: params.contents,
        ...(config ? { config } : {}),
      });
      logGeminiUsage(params.endpoint, model, response.usageMetadata);
      return response;
    } catch (err) {
      lastError = err;
      const shouldFallback =
        (isQuotaOrRateLimitError(err) || isModelNotFoundError(err)) && i < chain.length - 1;
      if (!shouldFallback) {
        throw err;
      }
      console.warn(
        `[Gemini Fallback] ${model} failed (${(err as { status?: number })?.status ?? 'error'}), trying ${chain[i + 1]}`
      );
    }
  }

  throw lastError;
}

function handleApiError(res: Response, err: unknown) {
  const errorObj = err as { message?: string; status?: number };
  const msg = errorObj?.message || 'Άγνωστο σφάλμα επικοινωνίας με την υπηρεσία AI.';
  if (msg === 'DAILY_AI_LIMIT_REACHED') {
    return res.status(503).json({
      error:
        'Η υπηρεσία AI έφτασε προσωρινά το ημερήσιο όριο ασφαλείας. Δοκίμασε ξανά αύριο ή χρησιμοποίησε τις τοπικές λειτουργίες του Μίτου.',
    });
  }
  if (msg === 'MISSING_API_KEY') {
    return res.status(500).json({
      error: 'Δεν βρέθηκε ρυθμισμένο κλειδί Gemini API στο περιβάλλον του server. Έλεγξε τις ρυθμίσεις Secrets.',
    });
  }
  if (errorObj?.status === 403 || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return res.status(403).json({
      error: 'Το κλειδί Gemini API δεν είναι έγκυρο ή δεν έχει δικαιώματα πρόσβασης. Έλεγξε το πάνελ Settings > Secrets.',
    });
  }
  if (errorObj?.status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
    return res.status(429).json({
      error: 'Υπάρχει προσωρινό όριο αιτημάτων στην υπηρεσία AI. Περίμενε λίγα δευτερόλεπτα και δοκίμασε ξανά.',
    });
  }
  console.error('[API Error]', err);
  return res.status(500).json({
    error: `Προέκυψε σφάλμα κατά την επεξεργασία: ${msg}`,
  });
}

function safeParseJson<T>(raw: string | undefined, fallbackError: string): T {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    throw new Error(fallbackError);
  }
  const cleaned = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

const GEMINI_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const GEMINI_DOCUMENT_MIMES = new Set([...GEMINI_IMAGE_MIMES, 'application/pdf']);

function validateGeminiInlineMedia(
  base64: string | undefined,
  mimeType: string | undefined,
  allowPdf: boolean
): { ok: true; mimeType: string } | { ok: false; error: string } {
  if (!base64) return { ok: true, mimeType: 'image/jpeg' };
  const cleanB64 = base64.trim();
  if (cleanB64.length < 16) {
    return {
      ok: false,
      error: 'Το αρχείο που στάλθηκε είναι κενό ή κατεστραμμένο. Δοκίμασε ξανά με έγκυρη εικόνα.',
    };
  }
  const normalizedMime = (mimeType || 'image/jpeg').trim().toLowerCase();
  if (normalizedMime === 'image/svg+xml') {
    return {
      ok: false,
      error:
        'Τα διανυσματικά αρχεία .svg δεν υποστηρίζονται απευθείας από το AI. Μετέτρεψέ τα σε PNG/JPG ή ανέβασέ τα στην ενότητα «Δικά μου σύμβολα (SVG)» στην Εξατομίκευση.',
    };
  }
  const allowlist = allowPdf ? GEMINI_DOCUMENT_MIMES : GEMINI_IMAGE_MIMES;
  if (!allowlist.has(normalizedMime)) {
    return {
      ok: false,
      error: allowPdf
        ? 'Μη υποστηριζόμενος τύπος αρχείου. Επιτρέπονται εικόνες (PNG, JPG, WEBP) ή PDF.'
        : 'Μη υποστηριζόμενη μορφή εικόνας. Επιτρέπονται PNG, JPG ή WEBP.',
    };
  }
  return { ok: true, mimeType: normalizedMime };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    const bodyErr = err as { type?: string; status?: number };
    if (bodyErr?.type === 'entity.too.large' || bodyErr?.status === 413) {
      return res.status(413).json({
        error: 'Το αρχείο ή το μήνυμα είναι πολύ μεγάλο (μέγιστο όριο 8MB). Δοκίμασε μικρότερη εικόνα ή έγγραφο.',
      });
    }
    return next(err);
  });

  const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

  const hasMediaPayload = (req: Request): boolean => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') return false;
    return Boolean(
      (typeof body.imageBase64 === 'string' && body.imageBase64.length > 0) ||
        (typeof body.fileBase64 === 'string' && body.fileBase64.length > 0) ||
        (typeof body.screenBase64 === 'string' && body.screenBase64.length > 0) ||
        (typeof body.audioBase64 === 'string' && body.audioBase64.length > 0)
    );
  };

  const standardAiLimiter = rateLimit({
    windowMs: RATE_LIMIT_WINDOW_MS,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    statusCode: 429,
    message: {
      error: 'Έχεις κάνει πολλά αιτήματα σε σύντομο διάστημα. Περίμενε λίγα λεπτά και δοκίμασε ξανά.',
    },
  });

  const mediaAiLimiter = rateLimit({
    windowMs: RATE_LIMIT_WINDOW_MS,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    statusCode: 429,
    skip: (req: Request) =>
      !req.originalUrl.startsWith('/api/speech/transcribe') && !hasMediaPayload(req),
    message: {
      error:
        'Έχεις στείλει πολλά αρχεία (εικόνες, PDF ή ήχο) σε σύντομο διάστημα. Περίμενε λίγα λεπτά και δοκίμασε ξανά.',
    },
  });

  app.use(
    [
      '/api/start-task',
      '/api/break-down-step',
      '/api/adaptive-cards',
      '/api/simplify-card',
      '/api/study',
      '/api/prioritize',
      '/api/weekly-schedule',
      '/api/buddy',
      '/api/speech',
    ],
    standardAiLimiter
  );

  app.use(
    [
      '/api/start-task',
      '/api/adaptive-cards',
      '/api/study/quiz',
      '/api/study/solve',
      '/api/buddy/analyze',
      '/api/buddy/friction-report',
      '/api/speech/transcribe',
    ],
    mediaAiLimiter
  );

  const hfa = setupMitosHfa(app);

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      privacyMode: 'local-first-ephemeral',
      hfaSafe: {
        store: hfa.storeKind,
        automaticActivation: false,
      },
    });
  });

  // ---------------------------------------------------------------------------
  // MODE 1: "Δεν ξέρω από πού να ξεκινήσω" (Multimodal Task Decomposition)
  // ---------------------------------------------------------------------------
  app.post('/api/start-task', hfa.middleware.startTask, async (req: Request, res: Response) => {
    try {
      const { description, imageBase64, imageMimeType, energyLevel, profile } = req.body as {
        description?: string;
        imageBase64?: string;
        imageMimeType?: string;
        energyLevel?: 'low' | 'medium' | 'high';
        profile?: ProfileInput;
      };

      if (!description?.trim() && !imageBase64) {
        return res.status(400).json({
          error: 'Χρειάζεται είτε μια φωτογραφία είτε μια σύντομη περιγραφή για να ξεκινήσουμε.',
        });
      }

      const cacheKey = buildServerCacheKey('start-task', {
        d: (description || '').trim(),
        img: hashBase64Fingerprint(imageBase64, imageMimeType),
        e: energyLevel || 'medium',
        p: normalizeProfileForCache(profile),
      });
      const cached = getServerCached(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (imageBase64) {
        const mediaCheck = validateGeminiInlineMedia(imageBase64, imageMimeType, false);
        if (!mediaCheck.ok) {
          return res.status(400).json({ error: mediaCheck.error });
        }
        parts.push({
          inlineData: {
            mimeType: mediaCheck.mimeType,
            data: imageBase64,
          },
        });
      }

      const energyNote =
        energyLevel === 'low'
          ? 'Επίπεδο ενέργειας χρήστη: ΧΑΜΗΛΗ — κάνε τα βήματα εξαιρετικά μικρά (1-2 λεπτά το καθένα) και πολύ ήπια.'
          : energyLevel === 'high'
          ? 'Επίπεδο ενέργειας χρήστη: ΚΑΛΗ — τα βήματα μπορούν να είναι λίγο πιο ουσιαστικά (4-8 λεπτά), αλλά πάντα ξεκάθαρα.'
          : 'Επίπεδο ενέργειας χρήστη: ΜΕΤΡΙΑ — ισορροπημένα, ήρεμα βήματα 2-5 λεπτών.';

      parts.push({
        text: `Ανάλυσε την κατάσταση που μοιράστηκε ο χρήστης${
          description?.trim() ? ` (Περιγραφή χρήστη: «${description.trim()}»)` : ''
        }.
${energyNote}
1. Αναγνώρισε συγκεκριμένα αντικείμενα ή στοιχεία από την εικόνα/περιγραφή.
2. Διάσπασε τον στόχο σε 4 έως 7 διαδοχικά, πρακτικά, διαχειρίσιμα βήματα.
3. Το πρώτο βήμα πρέπει να είναι εξαιρετικά εύκολο να ξεκινήσει (μηδενική τριβή) για να ξεπεραστεί η δυσκολία εκκίνησης.
4. ΑΠΑΡΑΙΤΗΤΟΣ ΚΑΝΟΝΑΣ ΔΙΑΤΥΠΩΣΗΣ: Κάθε τίτλος (title) και κάθε οδηγία (instruction) ΠΡΕΠΕΙ να είναι άμεση εντολή σε προστακτική (β' ενικό), ΠΟΤΕ ουσιαστικό. Για παράδειγμα, γράψε «Πήγαινε στον πάγκο», «Μάζεψε τα χαρτιά», «Άνοιξε το τετράδιο» — ΠΟΤΕ «Μεταφορά στον πάγκο», «Μάζεμα χαρτιών», «Άνοιγμα τετραδίου».
5. Μην προκαλείς άγχος. Επίστρεψε αυστηρά έγκυρο JSON βάσει του schema.`,
      });

      const response = await generateContentWithFallback({
        endpoint: '/api/start-task',
        contents: { parts },
        config: {
          systemInstruction: buildAdaptiveEngineDirectives(profile),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 2048,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedContext: {
                type: Type.STRING,
                description: 'Σύντομη, ήρεμη περιγραφή του τι βλέπεις ή κατάλαβες (1 πρόταση).',
              },
              reassurance: {
                type: Type.STRING,
                description: 'Μία σύντομη, ισότιμη φράση ενθάρρυνσης (χωρίς υπερβολές).',
              },
              steps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: {
                      type: Type.STRING,
                      description:
                        'Σύντομη άμεση εντολή σε προστακτική β\' ενικού (3-7 λέξεις), ΠΟΤΕ ουσιαστικό (π.χ. «Πήγαινε στον πάγκο», όχι «Μεταφορά στον πάγκο»).',
                    },
                    instruction: {
                      type: Type.STRING,
                      description:
                        'Απλή, ξεκάθαρη οδηγία σε προστακτική β\' ενικού για μία μόνο ενέργεια (π.χ. «Πιάσε την κούπα και άφησέ την στον νεροχύτη.»).',
                    },
                    estimatedMinutes: { type: Type.INTEGER },
                    objectFocus: {
                      type: Type.STRING,
                      description: 'Συγκεκριμένο αντικείμενο ή σημείο στο οποίο εστιάζει το βήμα.',
                    },
                    tip: {
                      type: Type.STRING,
                      description: 'Προαιρετική μικρή συμβουλή διευκόλυνσης.',
                    },
                  },
                  required: ['id', 'title', 'instruction', 'estimatedMinutes'],
                },
              },
            },
            required: ['detectedContext', 'reassurance', 'steps'],
          },
        },
      });

      const parsed = safeParseJson(response.text, 'Κενή απάντηση από την ανάλυση εργασίας.');
      setServerCached(cacheKey, parsed);
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Adaptive Task Granularity: break a single hard step into micro-steps
  app.post('/api/break-down-step', hfa.middleware.breakDownStep, async (req: Request, res: Response) => {
    try {
      const { stepTitle, stepInstruction, context, profile } = req.body as {
        stepTitle?: string;
        stepInstruction?: string;
        context?: string;
        profile?: ProfileInput;
      };

      if (!stepTitle && !stepInstruction) {
        return res.status(400).json({ error: 'Λείπει το βήμα προς διάσπαση.' });
      }

      const cacheKey = buildServerCacheKey('break-down-step', {
        t: (stepTitle || '').trim(),
        i: (stepInstruction || '').trim(),
        c: (context || '').trim(),
        p: normalizeProfileForCache(profile),
      });
      const cached = getServerCached(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      const response = await generateContentWithFallback({
        endpoint: '/api/break-down-step',
        contents: `Ο χρήστης δυσκολεύεται με το εξής βήμα:
Τίτλος: «${stepTitle || ''}»
Οδηγία: «${stepInstruction || ''}»
Γενικό πλαίσιο: «${context || ''}»

Εφάρμοσε Adaptive Task Granularity: διάσπασε ΑΥΤΟ το ένα βήμα σε 3 πολύ μικρά, σχεδόν αβίαστα μικρο-βήματα (30 δευτερόλεπτα έως 2 λεπτά το καθένα). Κάθε μικρο-βήμα πρέπει να είναι μία εντελώς απλή, συγκεκριμένη κίνηση.
ΑΠΑΡΑΙΤΗΤΟΣ ΚΑΝΟΝΑΣ ΔΙΑΤΥΠΩΣΗΣ: Κάθε τίτλος (title) και κάθε οδηγία (instruction) ΠΡΕΠΕΙ να είναι άμεση εντολή σε προστακτική (β' ενικό), ΠΟΤΕ ουσιαστικό (π.χ. «Πήγαινε στον πάγκο», «Πιάσε το στυλό», ΠΟΤΕ «Μεταφορά στον πάγκο» ή «Συγκέντρωση αντικειμένων»).`,
        config: {
          systemInstruction: buildAdaptiveEngineDirectives({ ...profile, stepGranularity: 'micro' }),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 2048,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              microSteps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: {
                      type: Type.STRING,
                      description: 'Σύντομη άμεση εντολή σε προστακτική β\' ενικού, ΠΟΤΕ ουσιαστικό.',
                    },
                    instruction: {
                      type: Type.STRING,
                      description: 'Ξεκάθαρη εντολή σε προστακτική β\' ενικού για μία μόνο κίνηση.',
                    },
                    estimatedMinutes: { type: Type.INTEGER },
                    objectFocus: { type: Type.STRING },
                  },
                  required: ['id', 'title', 'instruction', 'estimatedMinutes'],
                },
              },
            },
            required: ['microSteps'],
          },
        },
      });

      const parsed = safeParseJson(response.text, 'Κενή απάντηση κατά τη διάσπαση βήματος.');
      setServerCached(cacheKey, parsed);
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // MODE 2: "Δεν μπορώ να το διαβάσω" (Adaptive Information Cards)
  // ---------------------------------------------------------------------------
  app.post('/api/adaptive-cards', hfa.middleware.adaptiveCards, async (req: Request, res: Response) => {
    try {
      const { text, fileBase64, fileMimeType, studyMode, profile } = req.body as {
        text?: string;
        fileBase64?: string;
        fileMimeType?: string;
        studyMode?: 'explain' | 'cards' | 'solve';
        profile?: ProfileInput;
      };

      if (!text?.trim() && !fileBase64) {
        return res.status(400).json({
          error: 'Πρόσθεσε κείμενο, φωτογραφία σημειώσεων ή έγγραφο PDF για να δημιουργηθούν οι κάρτες.',
        });
      }

      const trimmedText = (text || '').trim();
      const needsOcrExtraction = Boolean(fileBase64);

      const cacheKey = buildServerCacheKey('adaptive-cards', {
        t: trimmedText,
        f: hashBase64Fingerprint(fileBase64, fileMimeType),
        m: studyMode || 'cards',
        p: normalizeProfileForCache(profile),
      });
      const cached = getServerCached(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (fileBase64) {
        const mediaCheck = validateGeminiInlineMedia(fileBase64, fileMimeType, true);
        if (!mediaCheck.ok) {
          return res.status(400).json({ error: mediaCheck.error });
        }
        parts.push({
          inlineData: {
            mimeType: mediaCheck.mimeType,
            data: fileBase64,
          },
        });
      }

      const studyModeDirective =
        studyMode === 'explain'
          ? 'Λειτουργία: ΕΞΗΓΗΣΗ & ΑΠΛΟΠΟΙΗΣΗ — απλή καθημερινή κατανόηση με άμεσα παραδείγματα.'
          : studyMode === 'solve'
          ? 'Λειτουργία: ΕΠΙΛΥΣΗ ΒΗΜΑ-ΒΗΜΑ — καθαρά διαδοχικά βήματα επίλυσης (1 βήμα/κάρτα) με αιτιολόγηση.'
          : 'Λειτουργία: ΚΑΡΤΕΣ ΑΝΑΓΝΩΣΗΣ — 1 βασική έννοια, 2-3 bullets και όροι ανά κάρτα.';

      parts.push({
        text: `Μετάτρεψε το υλικό σε 3-7 διαδοχικές κάρτες (1 έννοια ανά κάρτα).
${studyModeDirective}
Κανόνες:
- Διατήρησε πλήρη ακρίβεια νοήματος.
- Σε κάθε κάρτα δώσε σύντομο originalExcerpt από το πρωτότυπο.${needsOcrExtraction ? '\n- Εξήγαγε το πλήρες κείμενο στο originalExtractedText.' : ''}
- Έως 2-3 σύντομα bulletPoints ανά κάρτα.
- ${profile?.includeExamples !== false ? 'Πρόσθεσε 1 σύντομο πρακτικό παράδειγμα όπου ταιριάζει.' : 'Χωρίς περιττά παραδείγματα.'}
- ${profile?.includeGlossary !== false ? 'Εξήγησε 1-2 δυσνόητους όρους ανά κάρτα στο glossary.' : 'Glossary μόνο αν είναι απολύτως αναγκαίο.'}
${trimmedText ? `\nΚείμενο:\n${trimmedText}` : '\nΔιάβασε με ακρίβεια το συνημμένο αρχείο/εικόνα.'}`,
      });

      const responseProperties: Record<string, unknown> = {
        documentTitle: { type: Type.STRING },
        summaryLine: { type: Type.STRING, description: 'Περίληψη 1 πρότασης.' },
        cards: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              heading: { type: Type.STRING },
              body: { type: Type.STRING },
              bulletPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              keyConcepts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              example: { type: Type.STRING },
              glossary: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    term: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['term', 'explanation'],
                },
              },
              originalExcerpt: { type: Type.STRING },
            },
            required: ['id', 'heading', 'body', 'keyConcepts', 'glossary', 'originalExcerpt'],
          },
        },
      };

      const requiredFields = ['documentTitle', 'summaryLine', 'cards'];
      if (needsOcrExtraction) {
        responseProperties.originalExtractedText = {
          type: Type.STRING,
          description: 'Εξαγόμενο κείμενο OCR από εικόνα/PDF.',
        };
        requiredFields.push('originalExtractedText');
      }

      const response = await generateContentWithFallback({
        endpoint: '/api/adaptive-cards',
        contents: { parts },
        config: {
          systemInstruction: buildAdaptiveEngineDirectives(profile),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: needsOcrExtraction ? 3072 : 2048,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: responseProperties,
            required: requiredFields,
          },
        },
      });

      const parsed = safeParseJson<Record<string, unknown>>(
        response.text,
        'Κενή απάντηση από τη δημιουργία καρτών.'
      );
      if (!needsOcrExtraction && !parsed.originalExtractedText) {
        parsed.originalExtractedText = trimmedText;
      }
      setServerCached(cacheKey, parsed);
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Simplify / Re-explain a specific card on demand
  app.post('/api/simplify-card', hfa.middleware.simplifyCard, async (req: Request, res: Response) => {
    try {
      const { card, mode, profile } = req.body as {
        card?: { heading: string; body: string; originalExcerpt: string };
        mode?: 'simpler' | 'example' | 'deeper';
        profile?: ProfileInput;
      };

      if (!card) {
        return res.status(400).json({ error: 'Λείπουν τα δεδομένα της κάρτας.' });
      }

      const cacheKey = buildServerCacheKey('simplify-card', {
        h: card.heading,
        b: card.body,
        o: card.originalExcerpt,
        m: mode || 'simpler',
        p: normalizeProfileForCache(profile),
      });
      const cached = getServerCached(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      const modePrompt =
        mode === 'example'
          ? 'Δώσε ένα ΕΝΤΕΛΩΣ ΔΙΑΦΟΡΕΤΙΚΟ, πολύ απτό και καθημερινό παράδειγμα που βοηθά να γίνει αμέσως κατανοητή η έννοια, διατηρώντας το ακριβές νόημα.'
          : mode === 'deeper'
          ? 'Εξήγησε την έννοια λίγο πιο αναλυτικά βήμα-βήμα, συνδέοντας τα κομμάτια της με σαφήνεια χωρίς να αλλοιώσεις το πρωτότυπο νόημα.'
          : 'Ξαναγράψε την κάρτα με ΑΚΟΜΗ ΠΙΟ ΑΠΛΗ, σύντομη και κυριολεκτική διατύπωση (πολύ μικρές προτάσεις, απλές λέξεις, χωρίς διπλές αρνήσεις), διατηρώντας το ακριβές νόημα του πρωτοτύπου.';

      const response = await generateContentWithFallback({
        endpoint: '/api/simplify-card',
        contents: `Τρέχουσα κάρτα:
Τίτλος: ${card.heading}
Κείμενο: ${card.body}
Πρωτότυπο απόσπασμα: ${card.originalExcerpt}

Αίτημα χρήστη: ${modePrompt}`,
        config: {
          systemInstruction: buildAdaptiveEngineDirectives({
            ...profile,
            languageLevel: mode === 'simpler' ? 'very-simple' : profile?.languageLevel,
          }),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 2048,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              heading: { type: Type.STRING },
              body: { type: Type.STRING },
              bulletPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
              keyConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
              example: { type: Type.STRING },
              glossary: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    term: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['term', 'explanation'],
                },
              },
            },
            required: ['heading', 'body', 'keyConcepts', 'glossary'],
          },
        },
      });

      const parsed = safeParseJson(response.text, 'Κενή απάντηση κατά την προσαρμογή κάρτας.');
      setServerCached(cacheKey, parsed);
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // STUDY ENHANCEMENTS (Batch 4): Active Recall, Mode-Adapted Quizzes, Step Solver
  // ---------------------------------------------------------------------------
  app.post('/api/study/active-recall', async (req: Request, res: Response) => {
    try {
      const { prompt, referenceAnswer, userAnswer, profile } = req.body as {
        prompt?: string;
        referenceAnswer?: string;
        userAnswer?: string;
        profile?: ProfileInput;
      };

      if (!referenceAnswer?.trim() || !userAnswer?.trim()) {
        return res.status(400).json({
          error: 'Χρειάζεται τόσο η αναφορά του μαθήματος όσο και η δική σου απάντηση.',
        });
      }

      const response = await generateContentWithFallback({
        endpoint: '/api/study/active-recall',
        contents: `Αξιολόγησε την ενεργή ανάκληση του χρήστη με ήπιο, ενθαρρυντικό τρόπο.
Ερώτηση / Έννοια: ${(prompt || '').trim()}
Σωστό περιεχόμενο αναφοράς: ${referenceAnswer.trim()}
Απάντηση χρήστη με δικά του λόγια: ${userAnswer.trim()}

Επίστρεψε JSON με:
- recalledCorrectly: λίστα σημείων που θυμήθηκε σωστά
- missedPoints: λίστα σημείων που ξέχασε ή χρειάζονται συμπλήρωση
- encouragingFeedback: 1-2 ζεστές, καθαρές προτάσεις ενθάρρυνσης
- modelSummary: σύντομη, ξεκάθαρη σύνοψη της ιδανικής απάντησης`,
        config: {
          systemInstruction: buildAdaptiveEngineDirectives(profile),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 2048,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recalledCorrectly: { type: Type.ARRAY, items: { type: Type.STRING } },
              missedPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
              encouragingFeedback: { type: Type.STRING },
              modelSummary: { type: Type.STRING },
            },
            required: ['recalledCorrectly', 'missedPoints', 'encouragingFeedback', 'modelSummary'],
          },
        },
      });

      const parsed = safeParseJson(response.text, 'Αδυναμία αξιολόγησης ενεργής ανάκλησης.');
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/study/quiz', async (req: Request, res: Response) => {
    try {
      const { text, fileBase64, fileMimeType, mode, profile } = req.body as {
        text?: string;
        fileBase64?: string;
        fileMimeType?: string;
        mode?: string;
        profile?: ProfileInput;
      };

      if (!text?.trim() && !fileBase64) {
        return res.status(400).json({
          error: 'Δώσε κείμενο σημειώσεων ή ανέβασε αρχείο PDF/φωτογραφία για το τεστάκι.',
        });
      }

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (fileBase64) {
        const mediaCheck = validateGeminiInlineMedia(fileBase64, fileMimeType, true);
        if (!mediaCheck.ok) {
          return res.status(400).json({ error: mediaCheck.error });
        }
        parts.push({ inlineData: { mimeType: mediaCheck.mimeType, data: fileBase64 } });
      }

      const levelDirective =
        mode === 'kids_elementary'
          ? 'Επίπεδο Δημοτικού: 4 απλές, φιλικές ερωτήσεις τύπου visual_kids με 3 επιλογές και σύντομο symbolHint (1 ελληνική λέξη για εικονίδιο).'
          : mode === 'kids_highschool'
          ? 'Επίπεδο Γυμνασίου-Λυκείου: 4-5 ερωτήσεις μεικτών τύπων: multiple_choice (4 επιλογές), matching (3 ζεύγη στο matchingPairs) και short_answer.'
          : 'Επίπεδο Πανεπιστημίου: 4-5 απαιτητικές ερωτήσεις multiple_choice και short_answer βασισμένες στις σημειώσεις/θέματα, με ΥΠΟΧΡΕΩΤΙΚΗ αναλυτική επεξήγηση (explanation) για κάθε σωστή απάντηση.';

      parts.push({
        text: `Δημιούργησε ένα τεστάκι εξάσκησης στα Ελληνικά από το παρακάτω υλικό.
${levelDirective}
Σε ΚΑΘΕ ερώτηση βάλε υποχρεωτικά καθαρή επεξήγηση (explanation).
${text?.trim() ? `\nΥλικό:\n${text.trim()}` : '\nΧρησιμοποίησε το συνημμένο αρχείο.'}`,
      });

      const response = await generateContentWithFallback({
        endpoint: '/api/study/quiz',
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction: buildAdaptiveEngineDirectives(profile),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 2048,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    type: {
                      type: Type.STRING,
                      enum: ['multiple_choice', 'matching', 'short_answer', 'visual_kids'],
                    },
                    prompt: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctAnswer: { type: Type.STRING },
                    matchingPairs: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          left: { type: Type.STRING },
                          right: { type: Type.STRING },
                        },
                        required: ['left', 'right'],
                      },
                    },
                    explanation: { type: Type.STRING },
                    symbolHint: { type: Type.STRING },
                  },
                  required: ['id', 'type', 'prompt', 'correctAnswer', 'explanation'],
                },
              },
            },
            required: ['title', 'questions'],
          },
        },
      });

      const parsed = safeParseJson(response.text, 'Αδυναμία δημιουργίας τεστ.');
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/study/solve', async (req: Request, res: Response) => {
    try {
      const { problemText, fileBase64, fileMimeType, simplifyStepTitle, simplifyStepText, profile } =
        req.body as {
          problemText?: string;
          fileBase64?: string;
          fileMimeType?: string;
          simplifyStepTitle?: string;
          simplifyStepText?: string;
          profile?: ProfileInput;
        };

      // Mode B: Simplify a single step when user clicks «Δεν το κατάλαβα»
      if (simplifyStepText?.trim()) {
        const response = await generateContentWithFallback({
          endpoint: '/api/study/solve',
          contents: `Ο μαθητής πάτησε «Δεν το κατάλαβα» για το εξής βήμα επίλυσης:
Βήμα: ${simplifyStepTitle || ''}
Εξήγηση: ${simplifyStepText}

Εξήγησε ΤΟ ΙΔΙΟ βήμα με ΠΟΛΥ πιο απλά καθημερινά λόγια, 2-3 σύντομες προτάσεις και ένα μικρό αριθμητικό ή απτό παράδειγμα.`,
          config: {
            systemInstruction: buildAdaptiveEngineDirectives({
              ...profile,
              languageLevel: 'very-simple',
            }),
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            maxOutputTokens: 2048,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                simplerExplanation: { type: Type.STRING },
              },
              required: ['simplerExplanation'],
            },
          },
        });
        const parsed = safeParseJson(response.text, 'Αδυναμία απλοποίησης βήματος.');
        return res.json(parsed);
      }

      if (!problemText?.trim() && !fileBase64) {
        return res.status(400).json({
          error: 'Γράψε την άσκηση ή ανέβασε φωτογραφία της άσκησης για επίλυση βήμα-βήμα.',
        });
      }

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (fileBase64) {
        const mediaCheck = validateGeminiInlineMedia(fileBase64, fileMimeType, true);
        if (!mediaCheck.ok) {
          return res.status(400).json({ error: mediaCheck.error });
        }
        parts.push({ inlineData: { mimeType: mediaCheck.mimeType, data: fileBase64 } });
      }

      parts.push({
        text: `Λύσε την άσκηση καθαρά ΒΗΜΑ-ΒΗΜΑ στα Ελληνικά, ώστε ο χρήστης να βλέπει μόνο 1 βήμα κάθε φορά.
Για κάθε βήμα δώσε: stepNumber, title, explanation (καθαρή εξήγηση), simplerExplanation (ακόμη πιο απλή εξήγηση με καθημερινά λόγια) και προαιρετικά formulaOrKey.
${problemText?.trim() ? `\nΆσκηση:\n${problemText.trim()}` : '\nΔιάβασε την άσκηση από τη φωτογραφία.'}`,
      });

      const response = await generateContentWithFallback({
        endpoint: '/api/study/solve',
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction: buildAdaptiveEngineDirectives(profile),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 2048,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              problemSummary: { type: Type.STRING },
              steps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stepNumber: { type: Type.INTEGER },
                    title: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    simplerExplanation: { type: Type.STRING },
                    formulaOrKey: { type: Type.STRING },
                  },
                  required: ['stepNumber', 'title', 'explanation', 'simplerExplanation'],
                },
              },
              finalAnswer: { type: Type.STRING },
            },
            required: ['problemSummary', 'steps', 'finalAnswer'],
          },
        },
      });

      const parsed = safeParseJson(response.text, 'Αδυναμία επίλυσης της άσκησης.');
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // MODE 3: "Έχω χαθεί" (Cognitive Offloading & Single-Priority Planner)
  // ---------------------------------------------------------------------------
  app.post('/api/prioritize', hfa.middleware.prioritize, async (req: Request, res: Response) => {
    try {
      const { brainDump, energyLevel, availableMinutes, clarifications, completedTitles, skippedTitles, profile } =
        req.body as {
          brainDump?: string;
          energyLevel?: 'low' | 'medium' | 'high';
          availableMinutes?: number;
          clarifications?: Array<{ question: string; answer: string }>;
          completedTitles?: string[];
          skippedTitles?: string[];
          profile?: ProfileInput;
        };

      if (!brainDump?.trim()) {
        return res.status(400).json({
          error: 'Γράψε ή πες ελεύθερα όσα έχεις στο μυαλό σου για να τα οργανώσουμε μαζί.',
        });
      }

      const cacheKey = buildServerCacheKey('prioritize', {
        bd: brainDump.trim(),
        e: energyLevel || 'medium',
        m: availableMinutes || 30,
        cl: clarifications || [],
        co: completedTitles || [],
        sk: skippedTitles || [],
        p: normalizeProfileForCache(profile),
      });
      const cached = getServerCached(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      const energyMap = {
        low: 'Χαμηλή ενέργεια / κόπωση (προτίμησε πολύ μικρή, χαμηλής τριβής ενέργεια ή άμεσο επείγον σε μικρό βήμα)',
        medium: 'Μέτρια ενέργεια',
        high: 'Καλή ενέργεια (μπορεί να αναλάβει και πιο απαιτητική εργασία)',
      };

      const extraContext: string[] = [];
      if (clarifications?.length) {
        extraContext.push(
          'Διευκρινίσεις χρήστη:\n' + clarifications.map((c) => `- ${c.question} → ${c.answer}`).join('\n')
        );
      }
      if (completedTitles?.length) {
        extraContext.push(`Ήδη ολοκληρώθηκαν (ΜΗΝ τα προτείνεις ξανά): ${completedTitles.join(', ')}`);
      }
      if (skippedTitles?.length) {
        extraContext.push(`Ο χρήστης ζήτησε εναλλακτική για αυτά προς το παρόν: ${skippedTitles.join(', ')}`);
      }

      const response = await generateContentWithFallback({
        endpoint: '/api/prioritize',
        contents: `Καταγραφή σκέψεων και εκκρεμοτήτων χρήστη (χωρίς ταξινόμηση):
«${brainDump.trim()}»

Τρέχουσα κατάσταση χρήστη:
- Ενέργεια: ${energyMap[energyLevel || 'medium']}
- Διαθέσιμος χρόνος τώρα: ${availableMinutes || 30} λεπτά
${extraContext.join('\n')}

Οδηγίες:
1. Εντόπισε όλες τις εκκρεμότητες, προθεσμίες, εξαρτήσεις, επείγον και απαιτούμενη προσπάθεια.
2. Διάλεξε ΜΙΑ ΜΟΝΟ καταλληλότερη επόμενη προτεραιότητα (topPriority) που ταιριάζει στον χρόνο και την ενέργεια του χρήστη ΤΩΡΑ.
3. Τοποθέτησε τις υπόλοιπες οργανωμένα στο queuedItems (το UI θα τις κρατά κρυμμένες για να μην προκαλέσει υπερφόρτωση).
4. Μην κάνεις ερωτήσεις διευκρίνισης· επίστρεψε πάντα κενό array [] στο clarifyingQuestions.`,
        config: {
          systemInstruction: buildAdaptiveEngineDirectives(profile),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 2048,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              acknowledgement: {
                type: Type.STRING,
                description: 'Μία ήρεμη, σύντομη πρόταση αποφόρτισης που επιβεβαιώνει ότι όλα μπήκαν σε τάξη.',
              },
              clarifyingQuestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    question: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: ['id', 'question', 'options'],
                },
              },
              topPriority: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  title: { type: Type.STRING },
                  whyNow: { type: Type.STRING, description: 'Γιατί προτείνεται αυτό τώρα (1-2 σύντομες προτάσεις).' },
                  firstAction: { type: Type.STRING, description: 'Η ακριβής πρώτη μικρή κίνηση 2 λεπτών.' },
                  estimatedMinutes: { type: Type.INTEGER },
                  effort: { type: Type.STRING, enum: ['χαμηλή', 'μέτρια', 'υψηλή'] },
                  urgency: { type: Type.STRING, enum: ['άμεσο', 'σύντομα', 'όταν μπορείς'] },
                  deadlineNote: { type: Type.STRING },
                  dependencies: { type: Type.STRING },
                },
                required: ['id', 'title', 'whyNow', 'firstAction', 'estimatedMinutes', 'effort', 'urgency'],
              },
              queuedItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: { type: Type.STRING },
                    whyNow: { type: Type.STRING },
                    firstAction: { type: Type.STRING },
                    estimatedMinutes: { type: Type.INTEGER },
                    effort: { type: Type.STRING, enum: ['χαμηλή', 'μέτρια', 'υψηλή'] },
                    urgency: { type: Type.STRING, enum: ['άμεσο', 'σύντομα', 'όταν μπορείς'] },
                    deadlineNote: { type: Type.STRING },
                    dependencies: { type: Type.STRING },
                  },
                  required: ['id', 'title', 'whyNow', 'firstAction', 'estimatedMinutes', 'effort', 'urgency'],
                },
              },
            },
            required: ['acknowledgement', 'clarifyingQuestions', 'topPriority', 'queuedItems'],
          },
        },
      });

      const parsed = safeParseJson(response.text, 'Κενή απάντηση από την προτεραιοποίηση.');
      setServerCached(cacheKey, parsed);
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // MODE 3B: Weekly Schedule — Proactive AI Memory Prompts (Executive Function Support)
  // ---------------------------------------------------------------------------
  app.post('/api/weekly-schedule/memory-prompts', async (req: Request, res: Response) => {
    try {
      const { weeklyObligations, selectedDays, energyLevel, previousQuestions, profile } =
        req.body as {
          weeklyObligations?: string;
          selectedDays?: string[];
          energyLevel?: 'low' | 'medium' | 'high';
          previousQuestions?: string[];
          profile?: ProfileInput;
        };

      const daysList =
        Array.isArray(selectedDays) && selectedDays.length > 0
          ? selectedDays.join(', ')
          : 'Δευτέρα, Τρίτη, Τετάρτη, Πέμπτη, Παρασκευή, Σάββατο, Κυριακή';

      const userRole = (profile?.userContext || '').trim();
      const obligationsText = (weeklyObligations || '').trim();

      const cacheKey = buildServerCacheKey('weekly-memory-prompts', {
        ob: obligationsText,
        days: daysList,
        e: energyLevel || 'medium',
        prev: previousQuestions || [],
        p: normalizeProfileForCache(profile),
      });
      const cached = getServerCached(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      const prevBlock =
        Array.isArray(previousQuestions) && previousQuestions.length > 0
          ? `\nΕρωτήσεις που έχουν ήδη γίνει (ΜΗΝ τις επαναλάβεις, πρότεινε διαφορετικά πράγματα):\n- ${previousQuestions.join('\n- ')}`
          : '';

      const response = await generateContentWithFallback({
        endpoint: '/api/weekly-schedule/memory-prompts',
        contents: `Ο χρήστης ετοιμάζει το εβδομαδιαίο του πρόγραμμα για τις ημέρες: ${daysList}.
Επίπεδο ενέργειας: ${energyLevel || 'medium'}.
Προφίλ / Ιδιότητα / Σπουδές χρήστη: ${userRole ? `«${userRole}»` : 'Δεν δηλώθηκε συγκεκριμένη ιδιότητα ακόμα'}.
Όσα έχει ήδη γράψει ο χρήστης ότι έχει αυτή την εβδομάδα:
${obligationsText ? `«${obligationsText}»` : '(Δεν έχει γράψει ακόμα τίποτα — ίσως δυσκολεύεται να θυμηθεί από πού να ξεκινήσει.)'}
${prevBlock}

Ρόλος σου:
Άτομα με επιτελικές δυσκολίες ή χαμηλό attention span συχνά ξεχνούν σημαντικές επαναλαμβανόμενες ή «αυτονόητες» υποχρεώσεις όταν τους ζητείται να φτιάξουν εβδομαδιαίο πρόγραμμα.
Κάνε ΑΥΤΟΒΟΥΛΩΣ 4 σύντομες, φιλικές, σχετικά γενικές αλλά προσαρμοσμένες στο προφίλ του χρήστη ερωτήσεις υπενθύμισης («μήπως σου διέφυγε...;») ώστε να κινητοποιήσεις τη μνήμη του ΧΩΡΙΣ άγχος ή κριτική.

Κανόνες:
1. Αν το προφίλ αναφέρει συγκεκριμένες σπουδές/έτος/δουλειά (π.χ. «Φοιτητής στο Χημικό, 1ο έτος»), κάνε 2–3 πολύ ρεαλιστικές ερωτήσεις για τυπικά μαθήματα, εργαστήρια, ασκήσεις ή προθεσμίες αυτού του προφίλ (π.χ. «Μήπως χρειάζεται να διαβάσεις Μαθηματικά 1 ή Γενική Χημεία;», «Υπάρχει κάποιο υποχρεωτικό εργαστήριο ή αναφορά αυτή την εβδομάδα;», «Μήπως έχεις κάποια παράδοση/ανακοίνωση στο e-class;») + 1–2 γενικές ερωτήσεις καθημερινότητας (π.χ. ψώνια/φαγητό, λογαριασμοί/ραντεβού, ξεκούραση).
2. Αν δεν έχει δηλωθεί συγκεκριμένο προφίλ, κάνε 4 έξυπνες, γενικές ερωτήσεις που πιάνουν τα βασικά σημεία που συχνά ξεχνάμε (διάβασμα/δουλειά/προθεσμίες, εκκρεμή email ή τηλέφωνα, ψώνια/σπίτι/ραντεβού, φροντίδα εαυτού/ξεκούραση).
3. ΜΗΝ ρωτήσεις για πράγματα που ο χρήστης έχει ΗΔΗ γράψει ρητά στις υποχρεώσεις του.
4. Κάθε ερώτηση να είναι σύντομη (1 πρόταση), ήπια και ενθαρρυντική, με έτοιμο σύντομο τίτλο εργασίας (suggestedTaskTitle) ώστε αν πατήσει «Ναι» να μπει κατευθείαν στο πρόγραμμα.`,
        config: {
          systemInstruction: buildAdaptiveEngineDirectives(profile),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 2048,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              greeting: {
                type: Type.STRING,
                description:
                  'Μία ζεστή, ήρεμη εισαγωγική πρόταση (π.χ. «Πριν φτιάξουμε το πρόγραμμα, ας δούμε μήπως σου διέφυγε κάτι σημαντικό.»).',
              },
              detectedProfileSummary: {
                type: Type.STRING,
                description:
                  'Σύντομη ετικέτα 3-6 λέξεων για το προφίλ βάσει του οποίου έγιναν οι ερωτήσεις (π.χ. «Φοιτητής Χημικού · 1ο έτος» ή «Καθημερινή οργάνωση»).',
              },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    category: {
                      type: Type.STRING,
                      description: 'Σύντομη κατηγορία 1-2 λέξεων (π.χ. «Μάθημα», «Εργαστήριο», «Προθεσμία», «Καθημερινότητα»).',
                    },
                    question: {
                      type: Type.STRING,
                      description: 'Σύντομη, φιλική ερώτηση υπενθύμισης προς τον χρήστη.',
                    },
                    whySuggested: {
                      type: Type.STRING,
                      description: 'Πολύ σύντομος λόγος 1 πρότασης (π.χ. «Συχνό μάθημα 1ου έτους Χημικού»).',
                    },
                    suggestedTaskTitle: {
                      type: Type.STRING,
                      description: 'Σύντομος τίτλος υποχρέωσης αν ο χρήστης πει «Ναι» (π.χ. «Διάβασμα Μαθηματικά 1»).',
                    },
                    suggestedDay: {
                      type: Type.STRING,
                      description: 'Προτεινόμενη ημέρα από τις επιλεγμένες ημέρες της εβδομάδας.',
                    },
                    estimatedMinutes: { type: Type.INTEGER },
                  },
                  required: [
                    'id',
                    'category',
                    'question',
                    'whySuggested',
                    'suggestedTaskTitle',
                    'estimatedMinutes',
                  ],
                },
              },
            },
            required: ['greeting', 'detectedProfileSummary', 'questions'],
          },
        },
      });

      const parsed = safeParseJson(response.text, 'Κενή απάντηση από τις ερωτήσεις υπενθύμισης.');
      setServerCached(cacheKey, parsed);
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // MODE 3C: Weekly Schedule — Day-by-Day Schedule Generation
  // ---------------------------------------------------------------------------
  app.post('/api/weekly-schedule/generate', async (req: Request, res: Response) => {
    try {
      const { weeklyObligations, selectedDays, energyLevel, memoryAnswers, profile } =
        req.body as {
          weeklyObligations?: string;
          selectedDays?: string[];
          energyLevel?: 'low' | 'medium' | 'high';
          memoryAnswers?: Array<{
            questionId: string;
            question: string;
            suggestedTaskTitle: string;
            answer: 'yes' | 'no' | 'already_done';
            extraNote?: string;
          }>;
          profile?: ProfileInput;
        };

      const daysArr =
        Array.isArray(selectedDays) && selectedDays.length > 0
          ? selectedDays
          : ['Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο', 'Κυριακή'];

      const confirmedMemoryItems = (memoryAnswers || []).filter((a) => a.answer === 'yes');
      const excludedMemoryItems = (memoryAnswers || []).filter((a) => a.answer !== 'yes');

      const obligationsText = (weeklyObligations || '').trim();
      if (!obligationsText && confirmedMemoryItems.length === 0) {
        return res.status(400).json({
          error: 'Γράψε τουλάχιστον μία υποχρέωση ή επίλεξε «Ναι» σε κάποια υπενθύμιση για να φτιάξουμε το πρόγραμμα.',
        });
      }

      const cacheKey = buildServerCacheKey('weekly-generate', {
        ob: obligationsText,
        days: daysArr,
        e: energyLevel || 'medium',
        ans: memoryAnswers || [],
        p: normalizeProfileForCache(profile),
      });
      const cached = getServerCached(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      const confirmedBlock =
        confirmedMemoryItems.length > 0
          ? `\nΕπιπλέον υποχρεώσεις που ΘΥΜΗΘΗΚΕ ο χρήστης από τις ερωτήσεις AI (ΠΡΕΠΕΙ να μπουν στο πρόγραμμα με fromMemoryCheck: true):\n${confirmedMemoryItems
              .map(
                (a) =>
                  `- ${a.suggestedTaskTitle}${a.extraNote?.trim() ? ` (σημείωση χρήστη: ${a.extraNote.trim()})` : ''}`
              )
              .join('\n')}`
          : '';

      const excludedBlock =
        excludedMemoryItems.length > 0
          ? `\nΜΗΝ συμπεριλάβεις αυτά (ο χρήστης είπε Όχι ή ότι τα έχει ήδη κάνει):\n${excludedMemoryItems
              .map((a) => `- ${a.suggestedTaskTitle} (${a.answer === 'already_done' ? 'ήδη έγινε' : 'δεν χρειάζεται'})`)
              .join('\n')}`
          : '';

      const response = await generateContentWithFallback({
        endpoint: '/api/weekly-schedule/generate',
        contents: `Φτιάξε ένα ήρεμο, ρεαλιστικό εβδομαδιαίο πρόγραμμα για τις ημέρες: ${daysArr.join(', ')}.
Επίπεδο ενέργειας χρήστη: ${energyLevel || 'medium'}.
Προφίλ χρήστη: ${(profile?.userContext || '').trim() || 'Γενικό προφίλ'}.

Υποχρεώσεις που έγραψε ο χρήστης:
${obligationsText ? `«${obligationsText}»` : '(Κανένα αρχικό κείμενο — χρησιμοποίησε τις υποχρεώσεις από τον έλεγχο μνήμης.)'}
${confirmedBlock}
${excludedBlock}

Κανόνες εξαγωγής προγράμματος (φιλικό για επιτελικές δυσκολίες):
1. Μοίρασε τις υποχρεώσεις ισορροπημένα στις επιλεγμένες ημέρες (${daysArr.join(', ')}) χωρίς υπερφόρτωση (ιδανικά 1 έως 3 μικρές, καθαρές ενέργειες ανά ημέρα, σεβόμενος τυχόν συγκεκριμένες ημέρες/προθεσμίες που ανέφερε ο χρήστης).
2. Για κάθε ενέργεια, το firstAction ΠΡΕΠΕΙ να είναι σύντομη ΕΝΤΟΛΗ σε προστακτική β' ενικού (π.χ. «Άνοιξε τις σημειώσεις Μαθηματικά 1 και λύσε την 1η άσκηση», «Στείλε το email στη γραμματεία»).
3. Σημείωσε fromMemoryCheck: true ΜΟΝΟ για τις ενέργειες που προήλθαν από τις επιβεβαιωμένες ερωτήσεις υπενθύμισης του AI.
4. Συμπεριέλαβε μόνο ημέρες που ανήκουν στις επιλεγμένες ημέρες, με τη σωστή σειρά της εβδομάδας.`,
        config: {
          systemInstruction: buildAdaptiveEngineDirectives(profile),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 4096,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overview: {
                type: Type.STRING,
                description: 'Σύντομη, καθησυχαστική σύνοψη 1-2 προτάσεων για το εβδομαδιαίο πρόγραμμα.',
              },
              gentleTip: {
                type: Type.STRING,
                description: 'Μία πρακτική συμβουλή χαμηλής πίεσης για να τηρήσει το πρόγραμμα χωρίς άγχος.',
              },
              days: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    day: { type: Type.STRING },
                    focusNote: {
                      type: Type.STRING,
                      description: 'Σύντομη φράση 3-7 λέξεων για τον ρυθμό της ημέρας.',
                    },
                    items: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          title: { type: Type.STRING },
                          timeSlot: {
                            type: Type.STRING,
                            enum: ['Πρωί', 'Μεσημέρι', 'Απόγευμα', 'Βράδυ'],
                          },
                          firstAction: {
                            type: Type.STRING,
                            description: 'Συγκεκριμένη πρώτη κίνηση 2 λεπτών σε προστακτική.',
                          },
                          estimatedMinutes: { type: Type.INTEGER },
                          category: { type: Type.STRING },
                          fromMemoryCheck: { type: Type.BOOLEAN },
                        },
                        required: [
                          'id',
                          'title',
                          'timeSlot',
                          'firstAction',
                          'estimatedMinutes',
                          'category',
                        ],
                      },
                    },
                  },
                  required: ['day', 'focusNote', 'items'],
                },
              },
            },
            required: ['overview', 'gentleTip', 'days'],
          },
        },
      });

      const parsed = safeParseJson(response.text, 'Κενή απάντηση κατά την εξαγωγή προγράμματος.');
      setServerCached(cacheKey, parsed);
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // MODE 4: "Χρειάζομαι τον Buddy" (Contextual AI Desktop Buddy)
  // ---------------------------------------------------------------------------
  app.post('/api/buddy/analyze', hfa.middleware.buddyAnalyze, async (req: Request, res: Response) => {
    try {
      const {
        message,
        history,
        screenBase64,
        screenMimeType,
        mode,
        inspectedColor,
        appContext,
        profile,
      } = req.body as {
        message?: string;
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
        screenBase64?: string;
        screenMimeType?: string;
        mode?: string;
        inspectedColor?: {
          hex: string;
          greekName: string;
          xPercent: number;
          yPercent: number;
        };
        appContext?: string;
        profile?: ProfileInput;
      };

      if (!message?.trim() && !screenBase64) {
        return res.status(400).json({ error: 'Γράψε μια ερώτηση ή μοιράσου μια εικόνα οθόνης με τον Buddy.' });
      }

      const modeInstructions: Record<string, string> = {
        general: 'Απάντησε ήρεμα, πρακτικά και συνοπτικά ως ψηφιακός σύντροφος προσβασιμότητας.',
        step_guide:
          'Ο χρήστης χρειάζεται καθοδήγηση σε μια πολύπλοκη ψηφιακή διαδικασία. Δείξε ΑΠΟΚΛΕΙΣΤΙΚΑ την ΕΠΟΜΕΝΗ ΜΙΑ απαιτούμενη ενέργεια στο πεδίο nextSingleAction, εξηγώντας πού ακριβώς να κάνει κλικ (με θέση και κείμενο, όχι μόνο χρώμα).',
        vision_nav:
          'Περίγραψε καθαρά τη φωτογραφία ή την οθόνη για άτομο με προβλήματα όρασης ή γνωστικής υπερφόρτωσης: τι αντικείμενα/χώρος/στοιχεία φαίνονται, διάβασε καθαρά τυχόν κείμενα/πινακίδες/ετικέτες (OCR), κατέγραψε τα πιο σημαντικά σημεία στο screenElements και δώσε ένα ξεκάθαρο επόμενο βήμα αν χρειάζεται.',
        color_assist:
          'Εστίασε στην υποστήριξη αχρωματοψίας: εξήγησε τι πληροφορία μεταδίδεται μέσω χρώματος στην οθόνη (π.χ. κόκκινο=κλειστό, πράσινο=ανοιχτό), ανέλυσε το επιλεγμένο χρώμα αν δόθηκε και πρότεινε σαφή λεκτική αντιστοίχιση + ασφαλή εναλλακτική παλέτα.',
      };

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (screenBase64) {
        const mediaCheck = validateGeminiInlineMedia(screenBase64, screenMimeType, false);
        if (!mediaCheck.ok) {
          return res.status(400).json({ error: mediaCheck.error });
        }
        parts.push({
          inlineData: {
            mimeType: mediaCheck.mimeType,
            data: screenBase64,
          },
        });
      }

      const historyText = (history || [])
        .slice(-4)
        .map((m) => `${m.role === 'user' ? 'Χρήστης' : 'Buddy'}: ${(m.text || '').slice(0, 280)}`)
        .join('\n');

      const colorContext = inspectedColor
        ? `\nΟ χρήστης έδειξε με τον κέρσορα το σημείο (${inspectedColor.xPercent}%, ${inspectedColor.yPercent}%) της οθόνης, με ανιχνευμένο χρώμα: ${inspectedColor.greekName} (${inspectedColor.hex}).`
        : '';

      parts.push({
        text: `Λειτουργία Buddy: ${mode || 'general'}
Ειδική οδηγία λειτουργίας: ${modeInstructions[mode || 'general'] || modeInstructions.general}
${appContext ? `Πλαίσιο εφαρμογής: ${appContext}` : ''}
${colorContext}
${historyText ? `\nΠρόσφατη συνομιλία:\n${historyText}` : ''}

Αίτημα χρήστη: «${message?.trim() || 'Ανάλυσε την οθόνη και πες μου τι βλέπεις και ποιο είναι το επόμενο βήμα.'}»`,
      });

      const response = await generateContentWithFallback({
        endpoint: '/api/buddy/analyze',
        contents: { parts },
        config: {
          systemInstruction: buildAdaptiveEngineDirectives(profile),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 2048,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Κύρια απάντηση του Buddy, σαφής και προσαρμοσμένη στο προφίλ.',
              },
              nextSingleAction: {
                type: Type.STRING,
                description: 'Η μία και μοναδική επόμενη ενέργεια (αν υπάρχει συγκεκριμένη διαδικασία).',
              },
              screenElements: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    purpose: { type: Type.STRING },
                    locationHint: { type: Type.STRING },
                  },
                  required: ['label', 'purpose', 'locationHint'],
                },
              },
              colorGuidance: {
                type: Type.OBJECT,
                properties: {
                  identifiedColor: { type: Type.STRING },
                  meaningInContext: { type: Type.STRING },
                  alternativePalette: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['identifiedColor', 'meaningInContext', 'alternativePalette'],
              },
            },
            required: ['reply'],
          },
        },
      });

      const parsed = safeParseJson(response.text, 'Κενή απάντηση από τον Buddy.');
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Accessibility Friction Reporting
  app.post('/api/buddy/friction-report', hfa.middleware.frictionReport, async (req: Request, res: Response) => {
    try {
      const { serviceName, pageUrl, barrierDescription, screenBase64, screenMimeType, profile } = req.body as {
        serviceName?: string;
        pageUrl?: string;
        barrierDescription?: string;
        screenBase64?: string;
        screenMimeType?: string;
        profile?: ProfileInput;
      };

      if (!barrierDescription?.trim()) {
        return res.status(400).json({
          error: 'Περίγραψε σύντομα το εμπόδιο προσβασιμότητας που συνάντησες.',
        });
      }

      const cacheKey = buildServerCacheKey('friction-report', {
        s: (serviceName || '').trim(),
        u: (pageUrl || '').trim(),
        b: barrierDescription.trim(),
        img: hashBase64Fingerprint(screenBase64, screenMimeType),
        p: normalizeProfileForCache(profile),
      });
      const cached = getServerCached(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (screenBase64) {
        const mediaCheck = validateGeminiInlineMedia(screenBase64, screenMimeType, false);
        if (!mediaCheck.ok) {
          return res.status(400).json({ error: mediaCheck.error });
        }
        parts.push({
          inlineData: {
            mimeType: mediaCheck.mimeType,
            data: screenBase64,
          },
        });
      }

      parts.push({
        text: `Σύνταξε μια επαγγελματική, δομημένη Αναφορά Εμποδίου Προσβασιμότητας (Accessibility Friction Report) προς developers/οργανισμούς, με σεβασμό στην ιδιωτικότητα (χωρίς προσωπικά δεδομένα/ονόματα/ΑΜ του χρήστη).
Υπηρεσία/Ιστοσελίδα: ${serviceName || 'Ψηφιακή υπηρεσία'}
URL: ${pageUrl || 'Δεν δηλώθηκε'}
Περιγραφή εμποδίου από τον χρήστη: «${barrierDescription.trim()}»

Αντιστοίχισε με σχετικά κριτήρια WCAG 2.2 (π.χ. 1.4.1 Use of Color, 1.4.3 Contrast, 2.4.7 Focus Visible, 3.1.5 Reading Level), περιέγραψε την επίδραση στον χρήστη, δώσε καθαρά βήματα αναπαραγωγής και προτεινόμενη τεχνική διόρθωση.`,
      });

      const response = await generateContentWithFallback({
        endpoint: '/api/buddy/friction-report',
        contents: { parts },
        config: {
          systemInstruction: buildAdaptiveEngineDirectives(profile),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 2048,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              severity: { type: Type.STRING, enum: ['Υψηλή', 'Μεσαία', 'Χαμηλή'] },
              wcagCriteria: { type: Type.ARRAY, items: { type: Type.STRING } },
              userImpact: { type: Type.STRING },
              stepsToReproduce: { type: Type.ARRAY, items: { type: Type.STRING } },
              suggestedFix: { type: Type.STRING },
              privacyNote: { type: Type.STRING },
            },
            required: [
              'title',
              'severity',
              'wcagCriteria',
              'userImpact',
              'stepsToReproduce',
              'suggestedFix',
              'privacyNote',
            ],
          },
        },
      });

      const parsed = safeParseJson(response.text, 'Αδυναμία σύνταξης αναφοράς εμποδίου.');
      setServerCached(cacheKey, parsed);
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // SPEECH: Audio Transcription (gemini-3.5-transcribe via v1beta, fallback gemini-4-hydrogen)
  // ---------------------------------------------------------------------------
  app.post('/api/speech/transcribe', async (req: Request, res: Response) => {
    try {
      const { audioBase64, mimeType } = req.body as { audioBase64?: string; mimeType?: string };
      if (!audioBase64) {
        return res.status(400).json({ error: 'Δεν ελήφθη ηχητικό αρχείο.' });
      }

      const contents = {
        parts: [
          {
            inlineData: {
              mimeType: mimeType || 'audio/webm',
              data: audioBase64,
            },
          },
          {
            text: 'Απομαγνητοφώνησε με ακρίβεια αυτό το ηχητικό μήνυμα στη γλώσσα που μιλά ο ομιλητής (συνήθως Ελληνικά). Επίστρεψε μόνο το καθαρό κείμενο χωρίς επιπλέον σχόλια.',
          },
        ],
      };

      let response;
      try {
        consumeDailyGeminiQuota();
        const aiBeta = getGenAIClient('v1beta');
        response = await aiBeta.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents,
        });
        logGeminiUsage('/api/speech/transcribe', 'gemini-3.5-transcribe', response.usageMetadata);
      } catch (err) {
        if (!isModelNotFoundError(err) && !isQuotaOrRateLimitError(err)) {
          throw err;
        }
        response = await generateContentWithFallback({
          endpoint: '/api/speech/transcribe',
          contents,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
      }

      res.json({ transcript: (response.text || '').trim() });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // SPEECH: Always-Greek Ultra-Fast TTS (/api/speech/greek-tts + Gemini TTS)
  // ---------------------------------------------------------------------------
  const SERVER_TTS_CACHE_LIMIT = 200;
  const SERVER_TTS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

  interface TtsCacheEntry<T> {
    ts: number;
    value: T;
  }

  const serverTtsPcmCache = new Map<string, TtsCacheEntry<Buffer>>();
  const serverGreekMp3Cache = new Map<string, TtsCacheEntry<Buffer>>();
  const serverTtsUnaryCache = new Map<string, TtsCacheEntry<{ audioBase64: string; mimeType: string }>>();

  const normalizeGreekTtsText = (raw?: string): string =>
    (raw || '')
      .replace(/\bmitos\.?/gi, 'Μίτος')
      .replace(/\bvoice[- ]?over\b/gi, 'φωνητική ανάγνωση')
      .replace(/\bbuddy\b/gi, 'Μπάντι')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800);

  const hashTtsTextKey = (normalizedText: string): string =>
    crypto.createHash('sha256').update(normalizedText.toLowerCase()).digest('hex');

  const getTtsLruCached = <T>(map: Map<string, TtsCacheEntry<T>>, key: string): T | null => {
    const entry = map.get(key);
    if (!entry) return null;
    if (Date.now() - entry.ts > SERVER_TTS_CACHE_TTL_MS) {
      map.delete(key);
      return null;
    }
    map.delete(key);
    map.set(key, entry);
    return entry.value;
  };

  const setTtsLruCached = <T>(map: Map<string, TtsCacheEntry<T>>, key: string, value: T): void => {
    if (Buffer.isBuffer(value) && value.length === 0) return;
    if (map.has(key)) {
      map.delete(key);
    }
    while (map.size >= SERVER_TTS_CACHE_LIMIT) {
      const oldest = map.keys().next().value;
      if (!oldest) break;
      map.delete(oldest);
    }
    map.set(key, { ts: Date.now(), value });
  };

  const splitTextForGreekMp3 = (text: string, maxLen = 175): string[] => {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    if (clean.length <= maxLen) return [clean];

    const sentences = clean.split(/(?<=[.!?;·])\s+/);
    const chunks: string[] = [];
    let current = '';

    const pushChunk = (piece: string) => {
      const t = piece.trim();
      if (t) chunks.push(t);
    };

    for (const sentence of sentences) {
      if (sentence.length <= maxLen) {
        if (!current) {
          current = sentence;
        } else if (current.length + 1 + sentence.length <= maxLen) {
          current = `${current} ${sentence}`;
        } else {
          pushChunk(current);
          current = sentence;
        }
      } else {
        if (current) {
          pushChunk(current);
          current = '';
        }
        const words = sentence.split(/\s+/);
        let buf = '';
        for (const w of words) {
          if (!buf) {
            buf = w.slice(0, maxLen);
          } else if (buf.length + 1 + w.length <= maxLen) {
            buf = `${buf} ${w}`;
          } else {
            pushChunk(buf);
            buf = w.slice(0, maxLen);
          }
        }
        if (buf) pushChunk(buf);
      }
    }
    if (current) pushChunk(current);
    return chunks;
  };

  const fetchSingleGreekMp3 = async (chunk: string): Promise<Buffer> => {
    const chunkKey = hashTtsTextKey(chunk);
    const cached = getTtsLruCached(serverGreekMp3Cache, chunkKey);
    if (cached) return cached;

    const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=el&client=tw-ob&q=${encodeURIComponent(chunk)}`;
    const response = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Referer: 'https://translate.google.com/',
        Accept: 'audio/mpeg, audio/*;q=0.9, */*;q=0.8',
      },
    });
    if (!response.ok) {
      throw new Error(`Greek TTS HTTP ${response.status}`);
    }
    const buf = Buffer.from(await response.arrayBuffer());
    if (buf.length < 64) {
      throw new Error('Empty Greek TTS audio buffer');
    }
    setTtsLruCached(serverGreekMp3Cache, chunkKey, buf);
    return buf;
  };

  const synthesizeNativeGreekMp3 = async (cleanText: string): Promise<Buffer> => {
    const fullKey = hashTtsTextKey(cleanText);
    const cachedFull = getTtsLruCached(serverGreekMp3Cache, fullKey);
    if (cachedFull) return cachedFull;

    const chunks = splitTextForGreekMp3(cleanText, 175);
    const buffers: Buffer[] = [];
    for (const chunk of chunks) {
      buffers.push(await fetchSingleGreekMp3(chunk));
    }
    const merged = Buffer.concat(buffers);
    if (chunks.length > 1) {
      setTtsLruCached(serverGreekMp3Cache, fullKey, merged);
    }
    return merged;
  };

  // Primary ultra-fast always-Greek MP3 TTS endpoint (~150ms cold, <2ms cached, zero 429s)
  app.post('/api/speech/greek-tts', async (req: Request, res: Response) => {
    try {
      const { text } = req.body as { text?: string };
      const cleanText = normalizeGreekTtsText(text);
      if (!cleanText) {
        return res.status(400).json({ error: 'Δεν υπάρχει κείμενο για φωνητική ανάγνωση.' });
      }

      const mp3Buffer = await synthesizeNativeGreekMp3(cleanText);
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(mp3Buffer);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  const buildGreekTtsRequest = (cleanText: string) => ({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: cleanText,
            speechMetadata: {
              style:
                'Native Modern Greek (el-GR) speaker. Always speak strictly in natural Modern Greek with authentic Greek pronunciation. Calm, clear, crisp, natural accessibility narrator at a brisk, clear pace.',
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  // Streaming PCM endpoint (24kHz mono 16-bit LE)
  app.post('/api/speech/tts-stream', async (req: Request, res: Response) => {
    try {
      const { text } = req.body as { text?: string };
      const cleanText = normalizeGreekTtsText(text);
      if (!cleanText) {
        return res.status(400).json({ error: 'Δεν υπάρχει κείμενο για φωνητική ανάγνωση.' });
      }

      const cacheKey = hashTtsTextKey(cleanText);
      const cached = getTtsLruCached(serverTtsPcmCache, cacheKey);
      if (cached) {
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('X-Audio-Sample-Rate', '24000');
        res.setHeader('Cache-Control', 'no-store');
        res.end(cached);
        return;
      }

      const ttsRequest = buildGreekTtsRequest(cleanText);
      let responseStream;
      try {
        consumeDailyGeminiQuota();
        const aiBeta = getGenAIClient('v1beta');
        responseStream = await aiBeta.models.generateContentStream(ttsRequest);
      } catch (err) {
        if (!isModelNotFoundError(err)) {
          throw err;
        }
        consumeDailyGeminiQuota();
        const ai = getGenAIClient();
        responseStream = await ai.models.generateContentStream(ttsRequest);
      }

      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('X-Audio-Sample-Rate', '24000');
      res.setHeader('Cache-Control', 'no-store');
      res.flushHeaders?.();

      const collected: Buffer[] = [];
      let isFirstChunk = true;
      let clientClosed = false;
      let lastUsageMetadata:
        | { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number }
        | undefined;
      req.on('close', () => {
        clientClosed = true;
      });

      for await (const chunk of responseStream) {
        if (chunk.usageMetadata) {
          lastUsageMetadata = chunk.usageMetadata;
        }
        if (clientClosed) break;
        const data = chunk.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!data) continue;
        let pcmBuf = Buffer.from(data, 'base64');
        if (
          isFirstChunk &&
          pcmBuf.length > 44 &&
          pcmBuf.subarray(0, 4).toString('ascii') === 'RIFF'
        ) {
          pcmBuf = pcmBuf.subarray(44);
        }
        isFirstChunk = false;
        if (pcmBuf.length > 0) {
          collected.push(pcmBuf);
          res.write(pcmBuf);
        }
      }

      logGeminiUsage('/api/speech/tts-stream', ttsRequest.model, lastUsageMetadata);

      if (!clientClosed) {
        res.end();
      }
      if (collected.length > 0 && !clientClosed) {
        setTtsLruCached(serverTtsPcmCache, cacheKey, Buffer.concat(collected));
      }
    } catch (err) {
      if (!res.headersSent) {
        handleApiError(res, err);
      } else {
        res.end();
      }
    }
  });

  // Unary JSON audio endpoint prioritizing zero-credit Greek MP3 synthesis
  app.post('/api/speech/tts', async (req: Request, res: Response) => {
    try {
      const { text } = req.body as { text?: string };
      const cleanText = normalizeGreekTtsText(text);
      if (!cleanText) {
        return res.status(400).json({ error: 'Δεν υπάρχει κείμενο για φωνητική ανάγνωση.' });
      }

      const cacheKey = hashTtsTextKey(cleanText);
      const cachedAudio = getTtsLruCached(serverTtsUnaryCache, cacheKey);
      if (cachedAudio) {
        res.json(cachedAudio);
        return;
      }

      try {
        const mp3Buffer = await synthesizeNativeGreekMp3(cleanText);
        const payload = {
          audioBase64: mp3Buffer.toString('base64'),
          mimeType: 'audio/mpeg',
        };
        setTtsLruCached(serverTtsUnaryCache, cacheKey, payload);
        res.json(payload);
        return;
      } catch {
        // Fallback to Gemini TTS only if native Greek MP3 synthesis fails
      }

      const ttsRequest = buildGreekTtsRequest(cleanText);
      let response;
      try {
        consumeDailyGeminiQuota();
        const aiBeta = getGenAIClient('v1beta');
        response = await aiBeta.models.generateContent(ttsRequest);
      } catch (err) {
        if (!isModelNotFoundError(err)) {
          throw err;
        }
        consumeDailyGeminiQuota();
        const ai = getGenAIClient();
        response = await ai.models.generateContent(ttsRequest);
      }

      logGeminiUsage('/api/speech/tts', ttsRequest.model, response.usageMetadata);

      const audioBase64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!audioBase64) {
        throw new Error('Δεν επιστράφηκε ήχος από την υπηρεσία φωνητικής ανάγνωσης.');
      }
      const payload = { audioBase64, mimeType: 'audio/wav' };
      setTtsLruCached(serverTtsUnaryCache, cacheKey, payload);
      res.json(payload);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // AAC SYMBOLS PROXY & CACHE (Zero AI Tokens: ARASAAC Greek API + Mulberry SVG)
  // ---------------------------------------------------------------------------
  const AAC_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  const AAC_CACHE_LIMIT = 300;
  const aacSearchCache = new Map<
    string,
    { ts: number; data: { id: number | null; keyword: string; imageUrl: string | null } }
  >();
  const aacBinaryCache = new Map<string, { ts: number; contentType: string; data: Buffer }>();
  const mulberryRawSvgCache = new Map<string, { ts: number; svg: string }>();

  // Strict allowlist of verified Mulberry Symbols SVG files (CC BY-SA) — prevents SSRF & path traversal
  const MULBERRY_SVG_ALLOWLIST: Record<string, string> = {
    start: 'begin_start.svg',
    steps: 'step_by_step.svg',
    read: 'read_book_,_to.svg',
    study: 'study_,_to.svg',
    break: 'break_time_1.svg',
    water: 'water.svg',
    drink: 'drink_,_to.svg',
    clock: 'clock.svg',
    timer: 'timer_2.svg',
    calendar: 'calendar.svg',
    list: 'worksheet.svg',
    notebook: 'notebook.svg',
    write: 'write_,_to.svg',
    pen: 'pen_and_paper.svg',
    desk: 'desk.svg',
    tidy: 'tidy_up_,_to.svg',
    clean_room: 'clean_room.svg',
    dishes: 'clean_dishes.svg',
    wash_hands: 'wash_hands_,_to.svg',
    laundry: 'wash_clothes_,_to.svg',
    trash: 'bin_bag.svg',
    computer: 'computer_1.svg',
    laptop: 'laptop.svg',
    folder: 'computer_folder.svg',
    file: 'file.svg',
    email: 'email.svg',
    email_send: 'email_send_,_to.svg',
    phone: 'mobile_phone.svg',
    call: 'telephone_handset.svg',
    shop: 'shop.svg',
    food: 'food.svg',
    cook: 'cook_,_to.svg',
    eat: 'eat_,_to.svg',
    coffee: 'coffee.svg',
    tea: 'tea.svg',
    rest: 'rest_,_to.svg',
    relax: 'relax_,_to.svg',
    sleep: 'bed_time.svg',
    walk: 'walk_,_to.svg',
    music: 'music.svg',
    headphones: 'headphones.svg',
    quiet: 'quiet.svg',
    help: 'help_,_to.svg',
    think: 'think_,_to.svg',
    finish: 'finish.svg',
    correct: 'correct.svg',
    home: 'house.svg',
    door: 'door.svg',
    keys: 'key_1.svg',
    school: 'school.svg',
    maths: 'maths.svg',
    science: 'science.svg',
    lab: 'test_tube.svg',
    exam: 'test.svg',
    work: 'work_,_to.svg',
    money: 'money.svg',
    doctor: 'doctor_1a.svg',
    medicine: 'medicine.svg',
    shower: 'shower.svg',
    clothes: 'clothes_neat.svg',
    bus: 'bus.svg',
    car: 'car.svg',
    open: 'open_,_to.svg',
    close: 'close_,_to.svg',
    paper: 'paper.svg',
    card: 'card.svg',
  };

  function setAacMapLru<V>(map: Map<string, V>, key: string, val: V) {
    if (map.has(key)) map.delete(key);
    while (map.size >= AAC_CACHE_LIMIT) {
      const oldest = map.keys().next().value;
      if (!oldest) break;
      map.delete(oldest);
    }
    map.set(key, val);
  }

  function sanitizeAndThemeMulberrySvg(rawSvg: string, theme: string): string {
    // Defensively strip any active content if upstream ever changed
    const safeSvg = rawSvg
      .replace(/<\?xml[\s\S]*?\?>/gi, '')
      .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

    let styleBlock = '';
    if (theme === 'calm') {
      // Low-Stimulation mode: soft desaturated sage-charcoal outlines and gentle muted fills
      styleBlock =
        '<style>svg{filter:saturate(0.32) contrast(0.92);} [stroke="#000"],[stroke="#000000"],[stroke="black"]{stroke:#2e3d34!important;} [fill="#000"],[fill="#000000"],[fill="black"]{fill:#2e3d34!important;}</style>';
    } else if (theme === 'dark') {
      // Dark theme: clean luminous outlines with balanced contrast on dark purple-slate surfaces
      styleBlock =
        '<style>[stroke="#000"],[stroke="#000000"],[stroke="black"]{stroke:#f0eaf8!important;} [fill="#000"],[fill="#000000"],[fill="black"]{fill:#f0eaf8!important;} [fill="#fff"],[fill="#ffffff"],[fill="white"],[fill="#FFF"],[fill="#FFFFFF"]{fill:#241c30!important;}</style>';
    } else if (theme === 'high-contrast') {
      // High-Contrast WCAG AAA mode: crisp high-visibility yellow/white monochrome vector lines on black
      styleBlock =
        '<style>*{vector-effect:non-scaling-stroke;} [stroke]:not([stroke="none"]){stroke:#ffe600!important;stroke-width:28!important;} [fill]:not([fill="none"]){fill:#000000!important;stroke:#ffe600!important;} [fill="#000"],[fill="#000000"],[fill="black"]{fill:#ffe600!important;}</style>';
    } else {
      // Light theme: harmonize black lines with mitos deep plum brand ink
      styleBlock =
        '<style>[stroke="#000"],[stroke="#000000"],[stroke="black"]{stroke:#2d1a3e!important;}</style>';
    }

    return safeSvg.replace(/(<svg\b[^>]*>)/i, `$1${styleBlock}`);
  }

  // Search ARASAAC open Greek pictogram API (CC BY-NC-SA)
  app.get('/api/aac/arasaac/search', async (req: Request, res: Response) => {
    try {
      const rawQ = typeof req.query.q === 'string' ? req.query.q : '';
      const cleaned = rawQ
        .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 60);

      if (!cleaned) {
        return res.status(400).json({ error: 'Απαιτείται λέξη-κλειδί για αναζήτηση συμβόλου.' });
      }

      const cacheKey = cleaned.toLowerCase();
      const cached = aacSearchCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < AAC_CACHE_TTL_MS) {
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.json(cached.data);
      }

      const encoded = encodeURIComponent(cleaned);
      const endpoints = [
        `https://api.arasaac.org/v1/pictograms/el/bestsearch/${encoded}`,
        `https://api.arasaac.org/v1/pictograms/el/search/${encoded}`,
      ];

      let matchedId: number | null = null;
      let matchedKeyword = cleaned;

      for (const endpoint of endpoints) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        try {
          const upstream = await fetch(endpoint, {
            signal: controller.signal,
            headers: { Accept: 'application/json', 'User-Agent': 'mitos-accessibility-app' },
          });
          if (upstream.ok) {
            const payload = (await upstream.json()) as Array<{
              _id?: number;
              keywords?: Array<{ keyword?: string }>;
            }>;
            if (Array.isArray(payload) && payload.length > 0 && typeof payload[0]._id === 'number') {
              matchedId = payload[0]._id;
              const kw = payload[0].keywords?.[0]?.keyword?.trim();
              if (kw) matchedKeyword = kw;
              break;
            }
          }
        } catch {
          // try fallback endpoint or return graceful miss
        } finally {
          clearTimeout(timeout);
        }
      }

      const result = {
        id: matchedId,
        keyword: matchedKeyword,
        imageUrl: matchedId ? `/api/aac/arasaac/image/${matchedId}` : null,
      };
      setAacMapLru(aacSearchCache, cacheKey, { ts: Date.now(), data: result });
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json(result);
    } catch {
      res.status(502).json({ id: null, keyword: '', imageUrl: null });
    }
  });

  // Proxy ARASAAC static PNG image by strictly numeric pictogram ID
  app.get('/api/aac/arasaac/image/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id || '');
      if (!/^\d{1,8}$/.test(id)) {
        return res.status(400).send('Invalid pictogram ID');
      }

      const cacheKey = `arasaac:${id}`;
      const cached = aacBinaryCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < AAC_CACHE_TTL_MS) {
        res.setHeader('Content-Type', cached.contentType);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.send(cached.data);
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      try {
        const upstream = await fetch(`https://static.arasaac.org/pictograms/${id}/${id}_300.png`, {
          signal: controller.signal,
          headers: { 'User-Agent': 'mitos-accessibility-app' },
        });
        if (!upstream.ok) {
          return res.status(404).send('Pictogram not found');
        }
        const buf = Buffer.from(await upstream.arrayBuffer());
        setAacMapLru(aacBinaryCache, cacheKey, {
          ts: Date.now(),
          contentType: 'image/png',
          data: buf,
        });
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(buf);
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      res.status(502).send('Pictogram fetch failed');
    }
  });

  // Serve strictly allowlisted Mulberry SVG symbols (CC BY-SA) with CSS theme adaptation
  app.get('/api/aac/mulberry/:slug', async (req: Request, res: Response) => {
    try {
      const slug = String(req.params.slug || '').toLowerCase();
      const filename = Object.prototype.hasOwnProperty.call(MULBERRY_SVG_ALLOWLIST, slug)
        ? MULBERRY_SVG_ALLOWLIST[slug]
        : undefined;
      if (!filename) {
        return res.status(404).send('Unknown Mulberry symbol');
      }

      const rawTheme = typeof req.query.theme === 'string' ? req.query.theme : 'light';
      const theme =
        rawTheme === 'calm' || rawTheme === 'dark' || rawTheme === 'high-contrast'
          ? rawTheme
          : 'light';

      let rawSvg: string | null = null;
      const cached = mulberryRawSvgCache.get(slug);
      if (cached && Date.now() - cached.ts < AAC_CACHE_TTL_MS) {
        rawSvg = cached.svg;
      } else {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 6000);
        try {
          const encodedFile = encodeURIComponent(filename);
          const upstream = await fetch(
            `https://cdn.jsdelivr.net/gh/mulberrysymbols/mulberry-symbols@master/EN/${encodedFile}`,
            {
              signal: controller.signal,
              headers: { 'User-Agent': 'mitos-accessibility-app' },
            }
          );
          if (!upstream.ok) {
            return res.status(404).send('Mulberry symbol not found');
          }
          const text = await upstream.text();
          if (!text.includes('<svg')) {
            return res.status(502).send('Invalid SVG payload');
          }
          rawSvg = text;
          setAacMapLru(mulberryRawSvgCache, slug, { ts: Date.now(), svg: text });
        } finally {
          clearTimeout(timeout);
        }
      }

      const themedSvg = sanitizeAndThemeMulberrySvg(rawSvg, theme);
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'unsafe-inline'; sandbox"
      );
      res.send(themedSvg);
    } catch {
      res.status(502).send('Mulberry SVG fetch failed');
    }
  });

  // ---------------------------------------------------------------------------
  // Vite Middleware (Dev) or Static Assets (Prod)
  // ---------------------------------------------------------------------------
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
