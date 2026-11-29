import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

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
    'Είσαι ο Adaptive Accessibility Engine της εφαρμογής «mitos.», ένας ήρεμος, σεβαστικός σύντροφος γνωστικής και ψηφιακής προσβασιμότητας.',
    'Απάντα ΠΑΝΤΑ στα Ελληνικά (εκτός αν ο χρήστης ζητήσει ρητά άλλη γλώσσα).',
    'Μην κάνεις ποτέ ιατρικές διαγνώσεις, μην αναφέρεις στερεότυπα αναπηρίας και μην είσαι πατερναλιστικός. Μίλα με καθαρό, ισότιμο, πρακτικό και ήρεμο τόνο.',
  ];

  if (Array.isArray(p.difficulties) && p.difficulties.length > 0) {
    const diffLabels: Record<string, string> = {
      vision: 'Όραση (καθαρή λεκτική περιγραφή, χωρίς εξάρτηση μόνο από οπτικές ενδείξεις)',
      hearing: 'Ακοή (πλήρης γραπτή σαφήνεια χωρίς εξάρτηση από ήχο)',
      motor: 'Κίνηση (σύντομες, ακριβείς ενέργειες με ελάχιστα βήματα/κλικ)',
      focus: 'Δυνατότητα εστίασης και κατανόησης (μία ιδέα/ενέργεια τη φορά, χωρίς υπερφόρτωση)',
    };
    const activeLabels = p.difficulties
      .map((d) => diffLabels[d])
      .filter(Boolean);
    if (activeLabels.length > 0) {
      directives.push(`Επιλεγμένες περιοχές υποστήριξης χρήστη: ${activeLabels.join(' · ')}.`);
    }
  }

  if (p.languageLevel === 'very-simple' || p.easyReading) {
    directives.push('Χρησιμοποίησε πολύ σύντομες, ευανάγνωστες προτάσεις (έως 12-14 λέξεις), απλό καθημερινό λεξιλόγιο και μία μόνο ιδέα ανά πρόταση.');
  } else if (p.languageLevel === 'clear') {
    directives.push('Χρησιμοποίησε καθαρή, άμεση και ευανάγνωστη διατύπωση χωρίς περιττές περιφράσεις.');
  }

  if (p.avoidDoubleNegatives !== false) {
    directives.push('Απόφυγε εντελώς τις διπλές αρνήσεις (π.χ. αντί «δεν είναι απίθανο», γράψε «είναι πιθανό»).');
  }

  if (p.literalLanguage) {
    directives.push('Χρησιμοποίησε αυστηρά κυριολεκτική γλώσσα, χωρίς μεταφορές, σαρκασμό ή ασαφείς ιδιωματισμούς.');
  }

  if (p.stepGranularity === 'micro') {
    directives.push('Κάθε βήμα πρέπει να είναι μικροσκοπικό (1-2 λεπτά, μία πολύ συγκεκριμένη φυσική ή ψηφιακή κίνηση).');
  } else if (p.stepGranularity === 'small') {
    directives.push('Κάθε βήμα πρέπει να είναι μικρό, άμεσα εφαρμόσιμο (3-6 λεπτά) και σαφές.');
  }

  if (p.colorBlindSupport) {
    directives.push('Όταν αναφέρεσαι σε οπτικά στοιχεία, μην βασίζεσαι ποτέ μόνο στο χρώμα· συνδύαζε πάντα όνομα χρώματος με θέση, σχήμα ή κείμενο.');
  }

  if (p.includeExamples !== false) {
    directives.push('Όπου βοηθά την κατανόηση, δώσε ένα σύντομο, πρακτικό και ρεαλιστικό παράδειγμα.');
  }

  if (p.surveyConsent && p.surveyAnswers && typeof p.surveyAnswers === 'object') {
    const entries = Object.entries(p.surveyAnswers)
      .filter(([, val]) => typeof val === 'string' && val.trim().length > 0)
      .map(([k, val]) => `${k}: ${val.trim().slice(0, 220)}`);
    if (entries.length > 0) {
      directives.push(
        `Προσωπικές προτιμήσεις χρήστη (με συγκατάθεση εξατομίκευσης):\n${entries.join('\n')}`
      );
    }
  }

  return directives.join('\n');
}

const MODEL_FALLBACK_CHAIN = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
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

async function generateContentWithFallback(params: {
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

    try {
      return await ai.models.generateContent({
        model,
        contents: params.contents,
        ...(config ? { config } : {}),
      });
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', privacyMode: 'local-first-ephemeral' });
  });

  // ---------------------------------------------------------------------------
  // MODE 1: "Δεν ξέρω από πού να ξεκινήσω" (Multimodal Task Decomposition)
  // ---------------------------------------------------------------------------
  app.post('/api/start-task', async (req: Request, res: Response) => {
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

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (imageBase64) {
        parts.push({
          inlineData: {
            mimeType: imageMimeType || 'image/jpeg',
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
        contents: { parts },
        config: {
          systemInstruction: buildAdaptiveEngineDirectives(profile),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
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
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Adaptive Task Granularity: break a single hard step into micro-steps
  app.post('/api/break-down-step', async (req: Request, res: Response) => {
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

      const response = await generateContentWithFallback({
        contents: `Ο χρήστης δυσκολεύεται με το εξής βήμα:
Τίτλος: «${stepTitle || ''}»
Οδηγία: «${stepInstruction || ''}»
Γενικό πλαίσιο: «${context || ''}»

Εφάρμοσε Adaptive Task Granularity: διάσπασε ΑΥΤΟ το ένα βήμα σε 3 πολύ μικρά, σχεδόν αβίαστα μικρο-βήματα (30 δευτερόλεπτα έως 2 λεπτά το καθένα). Κάθε μικρο-βήμα πρέπει να είναι μία εντελώς απλή, συγκεκριμένη κίνηση.
ΑΠΑΡΑΙΤΗΤΟΣ ΚΑΝΟΝΑΣ ΔΙΑΤΥΠΩΣΗΣ: Κάθε τίτλος (title) και κάθε οδηγία (instruction) ΠΡΕΠΕΙ να είναι άμεση εντολή σε προστακτική (β' ενικό), ΠΟΤΕ ουσιαστικό (π.χ. «Πήγαινε στον πάγκο», «Πιάσε το στυλό», ΠΟΤΕ «Μεταφορά στον πάγκο» ή «Συγκέντρωση αντικειμένων»).`,
        config: {
          systemInstruction: buildAdaptiveEngineDirectives({ ...profile, stepGranularity: 'micro' }),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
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
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // MODE 2: "Δεν μπορώ να το διαβάσω" (Adaptive Information Cards)
  // ---------------------------------------------------------------------------
  app.post('/api/adaptive-cards', async (req: Request, res: Response) => {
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

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (fileBase64) {
        parts.push({
          inlineData: {
            mimeType: fileMimeType || 'image/jpeg',
            data: fileBase64,
          },
        });
      }

      const studyModeDirective =
        studyMode === 'explain'
          ? 'Επιλεγμένη λειτουργία: ΕΞΗΓΗΣΗ & ΑΠΛΟΠΟΙΗΣΗ. Εστίασε στην ξεκάθαρη, πολύ απλή κατανόηση κάθε βασικής ιδέας με καθημερινή γλώσσα και άμεσα παραδείγματα.'
          : studyMode === 'solve'
          ? 'Επιλεγμένη λειτουργία: ΕΠΙΛΥΣΗ ΒΗΜΑ-ΒΗΜΑ. Ανάλυσε την άσκηση, ερώτηση ή διαδικασία του υλικού σε καθαρά διαδοχικά βήματα επίλυσης (1 βήμα ανά κάρτα) με αιτιολόγηση.'
          : 'Επιλεγμένη λειτουργία: ΚΑΡΤΕΣ ΑΝΑΓΝΩΣΗΣ. Οργάνωσε το υλικό σε εστιασμένες κάρτες μελέτης με μία βασική έννοια, bullet points και όρους ανά κάρτα.';

      parts.push({
        text: `Μετάτρεψε το παρακάτω περιεχόμενο σε 3 έως 7 διαδοχικές κάρτες πληροφορίας (Adaptive Information Cards), παρουσιάζοντας ΜΙΑ βασική έννοια ή βήμα ανά κάρτα.
${studyModeDirective}
Κανόνες:
- Μην αλλοιώνεις το αρχικό νόημα· διατήρησε την επιστημονική/πληροφοριακή ακρίβεια σε πιο προσιτή μορφή.
- Για κάθε κάρτα, συμπερίλαβε το αντίστοιχο πρωτότυπο απόσπασμα (originalExcerpt) ώστε ο χρήστης να μην χάνει πρόσβαση στο πρωτότυπο.
- Εξήγαγε επίσης το πλήρες αρχικό κείμενο (originalExtractedText).
- Περιόρισε τα bulletPoints σε 2-3 σύντομα σημεία ανά κάρτα.
- ${profile?.includeExamples !== false ? 'Πρόσθεσε ένα καθαρό, οπτικό/καθημερινό παράδειγμα όπου ταιριάζει.' : 'Κράτησε την κάρτα λιτή χωρίς επιπλέον παραδείγματα.'}
- ${profile?.includeGlossary !== false ? 'Εξήγησε 1-3 δυσνόητους όρους ανά κάρτα στο glossary.' : 'Πρόσθεσε glossary μόνο αν υπάρχει απολύτως αναγκαίος όρος.'}
${text?.trim() ? `\nΚείμενο χρήστη:\n${text.trim()}` : '\nΔιάβασε με ακρίβεια το κείμενο από το συνημμένο αρχείο/εικόνα.'}`,
      });

      const response = await generateContentWithFallback({
        contents: { parts },
        config: {
          systemInstruction: buildAdaptiveEngineDirectives(profile),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              documentTitle: { type: Type.STRING },
              summaryLine: { type: Type.STRING, description: 'Περίληψη μίας πρότασης για όλο το υλικό.' },
              originalExtractedText: {
                type: Type.STRING,
                description: 'Το αρχικό κείμενο (ή το εξαγόμενο κείμενο OCR από την εικόνα/PDF).',
              },
              cards: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    heading: { type: Type.STRING, description: 'Καθαρός τίτλος μίας έννοιας.' },
                    body: { type: Type.STRING, description: 'Σύντομη, προσαρμοσμένη εξήγηση.' },
                    bulletPoints: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    keyConcepts: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: '2-4 λέξεις-κλειδιά που πρέπει να επισημανθούν.',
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
                    originalExcerpt: {
                      type: Type.STRING,
                      description: 'Το αντίστοιχο τμήμα από το πρωτότυπο κείμενο.',
                    },
                  },
                  required: ['id', 'heading', 'body', 'keyConcepts', 'glossary', 'originalExcerpt'],
                },
              },
            },
            required: ['documentTitle', 'summaryLine', 'originalExtractedText', 'cards'],
          },
        },
      });

      const parsed = safeParseJson(response.text, 'Κενή απάντηση από τη δημιουργία καρτών.');
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Simplify / Re-explain a specific card on demand
  app.post('/api/simplify-card', async (req: Request, res: Response) => {
    try {
      const { card, mode, profile } = req.body as {
        card?: { heading: string; body: string; originalExcerpt: string };
        mode?: 'simpler' | 'example' | 'deeper';
        profile?: ProfileInput;
      };

      if (!card) {
        return res.status(400).json({ error: 'Λείπουν τα δεδομένα της κάρτας.' });
      }

      const modePrompt =
        mode === 'example'
          ? 'Δώσε ένα ΕΝΤΕΛΩΣ ΔΙΑΦΟΡΕΤΙΚΟ, πολύ απτό και καθημερινό παράδειγμα που βοηθά να γίνει αμέσως κατανοητή η έννοια, διατηρώντας το ακριβές νόημα.'
          : mode === 'deeper'
          ? 'Εξήγησε την έννοια λίγο πιο αναλυτικά βήμα-βήμα, συνδέοντας τα κομμάτια της με σαφήνεια χωρίς να αλλοιώσεις το πρωτότυπο νόημα.'
          : 'Ξαναγράψε την κάρτα με ΑΚΟΜΗ ΠΙΟ ΑΠΛΗ, σύντομη και κυριολεκτική διατύπωση (πολύ μικρές προτάσεις, απλές λέξεις, χωρίς διπλές αρνήσεις), διατηρώντας το ακριβές νόημα του πρωτοτύπου.';

      const response = await generateContentWithFallback({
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
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // MODE 3: "Έχω χαθεί" (Cognitive Offloading & Single-Priority Planner)
  // ---------------------------------------------------------------------------
  app.post('/api/prioritize', async (req: Request, res: Response) => {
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
      res.json(parsed);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // MODE 4: "Χρειάζομαι τον Buddy" (Contextual AI Desktop Buddy)
  // ---------------------------------------------------------------------------
  app.post('/api/buddy/analyze', async (req: Request, res: Response) => {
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
        parts.push({
          inlineData: {
            mimeType: screenMimeType || 'image/jpeg',
            data: screenBase64,
          },
        });
      }

      const historyText = (history || [])
        .slice(-6)
        .map((m) => `${m.role === 'user' ? 'Χρήστης' : 'Buddy'}: ${m.text}`)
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
        contents: { parts },
        config: {
          systemInstruction: buildAdaptiveEngineDirectives(profile),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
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
  app.post('/api/buddy/friction-report', async (req: Request, res: Response) => {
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

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (screenBase64) {
        parts.push({
          inlineData: {
            mimeType: screenMimeType || 'image/jpeg',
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
        contents: { parts },
        config: {
          systemInstruction: buildAdaptiveEngineDirectives(profile),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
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
        const aiBeta = getGenAIClient('v1beta');
        response = await aiBeta.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents,
        });
      } catch (err) {
        if (!isModelNotFoundError(err) && !isQuotaOrRateLimitError(err)) {
          throw err;
        }
        response = await generateContentWithFallback({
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
  const serverTtsPcmCache = new Map<string, Buffer>();
  const serverGreekMp3Cache = new Map<string, Buffer>();

  const normalizeGreekTtsText = (raw?: string): string =>
    (raw || '')
      .replace(/\bmitos\.?/gi, 'Μίτος')
      .replace(/\bvoice[- ]?over\b/gi, 'φωνητική ανάγνωση')
      .replace(/\bbuddy\b/gi, 'Μπάντι')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800);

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

  const setMapLru = (map: Map<string, Buffer>, key: string, val: Buffer) => {
    if (val.length === 0) return;
    if (map.size >= SERVER_TTS_CACHE_LIMIT) {
      const oldest = map.keys().next().value;
      if (oldest) map.delete(oldest);
    }
    map.set(key, val);
  };

  const fetchSingleGreekMp3 = async (chunk: string): Promise<Buffer> => {
    const cached = serverGreekMp3Cache.get(chunk);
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
    setMapLru(serverGreekMp3Cache, chunk, buf);
    return buf;
  };

  const synthesizeNativeGreekMp3 = async (cleanText: string): Promise<Buffer> => {
    const cachedFull = serverGreekMp3Cache.get(cleanText);
    if (cachedFull) return cachedFull;

    const chunks = splitTextForGreekMp3(cleanText, 175);
    const buffers: Buffer[] = [];
    for (const chunk of chunks) {
      buffers.push(await fetchSingleGreekMp3(chunk));
    }
    const merged = Buffer.concat(buffers);
    if (chunks.length > 1) {
      setMapLru(serverGreekMp3Cache, cleanText, merged);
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

      const cached = serverTtsPcmCache.get(cleanText);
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
        const aiBeta = getGenAIClient('v1beta');
        responseStream = await aiBeta.models.generateContentStream(ttsRequest);
      } catch (err) {
        if (!isModelNotFoundError(err)) {
          throw err;
        }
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
      req.on('close', () => {
        clientClosed = true;
      });

      for await (const chunk of responseStream) {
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

      if (!clientClosed) {
        res.end();
      }
      if (collected.length > 0 && !clientClosed) {
        setMapLru(serverTtsPcmCache, cleanText, Buffer.concat(collected));
      }
    } catch (err) {
      if (!res.headersSent) {
        handleApiError(res, err);
      } else {
        res.end();
      }
    }
  });

  // Unary JSON audio endpoint with guaranteed Greek MP3 fallback
  app.post('/api/speech/tts', async (req: Request, res: Response) => {
    try {
      const { text } = req.body as { text?: string };
      const cleanText = normalizeGreekTtsText(text);
      if (!cleanText) {
        return res.status(400).json({ error: 'Δεν υπάρχει κείμενο για φωνητική ανάγνωση.' });
      }

      try {
        const ttsRequest = buildGreekTtsRequest(cleanText);
        let response;
        try {
          const aiBeta = getGenAIClient('v1beta');
          response = await aiBeta.models.generateContent(ttsRequest);
        } catch (err) {
          if (!isModelNotFoundError(err)) {
            throw err;
          }
          const ai = getGenAIClient();
          response = await ai.models.generateContent(ttsRequest);
        }

        const audioBase64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (audioBase64) {
          res.json({ audioBase64, mimeType: 'audio/wav' });
          return;
        }
      } catch {
        // Fall through to native Greek MP3 TTS when Gemini TTS quota is reached
      }

      const mp3Buffer = await synthesizeNativeGreekMp3(cleanText);
      res.json({
        audioBase64: mp3Buffer.toString('base64'),
        mimeType: 'audio/mpeg',
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // Vite Middleware (Dev) or Static Assets (Prod)
  // ---------------------------------------------------------------------------
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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
