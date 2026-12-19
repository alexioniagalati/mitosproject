# Mitos HFA-Safe

Εσωτερικό TypeScript/ESM πακέτο για το **Mitos — AI Accessibility Companion**. Συνδέει τα πραγματικά AI requests, τα accessibility profiles, τα todos, τα Buddy outcomes και το υπάρχον feedback του Mitos με consent-gated καταγραφή, ιεραρχική στατιστική αξιολόγηση και ανθρωπίνως ελεγχόμενη ενεργοποίηση προσαρμογών.

Δεν είναι generic recommendation engine και δεν αναπαράγει ιδιόκτητο αλγόριθμο της Meta. Η βασική αρχή είναι κοινή με συστήματα συνεχούς βελτίωσης: exposure → outcome → αξιολόγηση → shadow/canary → ελεγχόμενη ενεργοποίηση → monitoring/rollback.

## 1. Τι είναι ήδη εξατομικευμένο στο Mitos

Η χαρτογράφηση προέρχεται από το δημόσιο client bundle του `https://mitosteam.ai.studio/`. Δεν χρησιμοποιήθηκαν πραγματικά δεδομένα χρηστών και δεν υπήρξε πρόσβαση στον ιδιωτικό server ή στη production βάση.

### Πραγματικά localStorage keys

| Λειτουργία | Key |
|---|---|
| Accessibility profile | `vima_a11y_profile_v1` |
| Todos | `mitos_todos_v1` |
| Γενικό feedback | `mitos_user_feedback_v1` |
| Friction reports | `vima_friction_reports_v1` |

### Τα επτά AI endpoints και τα πεδία που όντως διαβάζονται

| Υπάρχον endpoint | Request του Mitos | HFA feature | Context που διατηρείται |
|---|---|---|---|
| `POST /api/start-task` | `description`, `imageBase64`, `imageMimeType`, `energyLevel`, `profile` | `task-guide` | energy, language, steps, timer |
| `POST /api/break-down-step` | `stepTitle`, `stepInstruction`, `context`, `profile` | `task-guide` | language, steps, timer |
| `POST /api/adaptive-cards` | `text`, `fileBase64`, `fileMimeType`, `studyMode`, `profile` | `study-help` | study mode, language, steps, timer |
| `POST /api/simplify-card` | `card`, `mode: simpler/example`, `profile` | `study-help` | language, steps, timer |
| `POST /api/prioritize` | `brainDump`, `energyLevel`, `availableMinutes`, `completedTitles`, `skippedTitles`, `profile` | `time-planner` | energy, διαθέσιμα λεπτά, language, steps, timer |
| `POST /api/buddy/analyze` | `message`, `history`, `screenBase64`, `screenMimeType`, `mode`, `inspectedColor`, `appContext`, `profile` | `buddy` | Buddy mode, language, steps, timer |
| `POST /api/buddy/friction-report` | `serviceName`, `pageUrl`, `barrierDescription`, `screenBase64`, `screenMimeType`, `profile` | `accessibility-report` | language, steps, timer |

Οι `MitosStrategyAdapters` καλύπτουν και τα επτά παραπάνω requests. Τα `/api/speech/transcribe` και `/api/speech/greek-tts` δεν μετατρέπονται σε learning exposures, επειδή δεν προσφέρουν καθαρό, συγκρίσιμο adaptation outcome.

### Profile fields που επιτρέπεται να προσαρμοστούν

Μόνο:

- `languageLevel`
- `includeExamples`
- `includeGlossary`
- `highlightKeyConcepts`
- `avoidDoubleNegatives`
- `literalLanguage`

Ο αλγόριθμος δεν μπορεί να αλλάξει `localOnlyMode`, camera/microphone/media privacy, notifications, alerts, `reduceMotion`, θέμα, γραμματοσειρά ή άλλα UI/privacy fields.

### Τι δεν αποθηκεύεται στα learning records

- Εικόνες, screenshots, αρχεία, base64 και mime payloads.
- Task descriptions, step titles/instructions, brain dump και todo text.
- Buddy messages/history, `appContext`, URLs και WCAG report text.
- `difficulties`, `surveyAnswers` και ελεύθερο κείμενο ερωτηματολογίου.
- Το πλήρες αντικείμενο profile.
- Αυθαίρετα unknown request fields.

Στην `exposure.learning_profile` αποθηκεύονται μόνο τα έξι επιτρεπόμενα generation settings. Το context περνά από σταθερό allowlist. Το ελεύθερο feedback κείμενο δεν μπαίνει στο `event`· προαιρετικά αποθηκεύεται **μόνο ciphertext**, σε ξεχωριστό πίνακα, με χωριστή συγκατάθεση.

## 2. Περιεχόμενο πακέτου

- `dist/`: ESM JavaScript, declarations και source maps.
- `src/`: πλήρης TypeScript πηγαίος κώδικας.
- `test/`: 23 αυτοματοποιημένα tests με Node built-in runner.
- `migrations/001_mitos_hfa_safe.sql`: versioned PostgreSQL schema.
- `integration/mitos-server.example.ts`: wrappers για τα επτά υπάρχοντα endpoints.
- `integration/mitos-client.example.ts`: σύνδεση με τα πραγματικά profile, outcomes και feedback.
- `@mitosteam/hfa-safe/express`: protected Express router.
- `@mitosteam/hfa-safe/postgres`: parameterized PostgreSQL store.
- `@mitosteam/hfa-safe/browser`: browser-safe telemetry χωρίς Node runtime dependency.

Απαιτείται Node.js 20 ή νεότερος. Η production αποθήκευση είναι PostgreSQL· το `MemoryHfaStore` προορίζεται μόνο για development/tests.

## 3. Εγκατάσταση και migration

```bash
npm install ./mitosteam-hfa-safe-0.1.0.tgz
npm install pg
# Express μόνο αν δεν υπάρχει ήδη στο Mitos backend:
npm install express
```

Το πακέτο δηλώνει `pg` ως runtime dependency και Express ως optional peer. Για το schema:

```bash
psql "$DATABASE_URL" \
  -v ON_ERROR_STOP=1 \
  -f node_modules/@mitosteam/hfa-safe/migrations/001_mitos_hfa_safe.sql
```

Πριν από production: backup, staging restore, έλεγχος δικαιωμάτων και migration dry run. Ο χρήστης της βάσης χρειάζεται πρόσβαση μόνο στο `mitos_hfa` schema και όχι περιττά administrative δικαιώματα.

### Προαιρετική κρυπτογράφηση ελεύθερου feedback

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Το αποτέλεσμα αποθηκεύεται στον secret manager ως `HFA_TEXT_KEY_BASE64`, όχι στο repository. Απαιτούνται ακριβώς 32 bytes για AES-256-GCM. Αν δεν ρυθμιστεί cipher ή αν `rawTextConsent=false`, δεν αποθηκεύεται ciphertext. Η απώλεια/rotation του κλειδιού πρέπει να ακολουθεί τη διαδικασία key management του Mitos.

## 4. Υποχρεωτική σύνδεση με το πραγματικό Mitos session

Το πακέτο δεν δέχεται `profileId`, reviewer status ή consent ως αξιόπιστα request-body πεδία. Ο host backend πρέπει να παρέχει:

```ts
import type { HfaIdentity } from "@mitosteam/hfa-safe";

async function resolveIdentity(request: Express.Request): Promise<HfaIdentity> {
  // Εδώ καλείται το ΥΠΑΡΧΟΝ session/auth middleware του Mitos.
  // Το παρακάτω σχήμα είναι το απαιτούμενο αποτέλεσμα, όχι νέο auth system.
  return {
    profileId: "stable-pseudonymous-id-from-existing-server-session",
    learningConsent: true,       // server-side αποθηκευμένη, χωριστή HFA συγκατάθεση
    rawTextConsent: false,       // δεύτερη, ανεξάρτητη συγκατάθεση
    eligibleFields: ["languageLevel", "includeExamples", "includeGlossary"],
  };
}
```

Τα παραπάνω literals δεν πρέπει να μείνουν ως production values. Στο `integration/mitos-server.example.ts` η `resolveIdentity` είναι host-injected ακριβώς επειδή το δημόσιο bundle δεν αποκαλύπτει το πραγματικό auth/session implementation.

Κανόνες:

1. Το `surveyConsent` **δεν** θεωρείται HFA learning consent.
2. Το client extension `hfaLearningConsent=true` επιτρέπει browser αποστολή, αλλά ο server ελέγχει ξανά τη δική του αποθηκευμένη συγκατάθεση.
3. Σε `localOnlyMode=true` δεν γίνεται telemetry request και δεν επιστρέφεται remote adaptation.
4. Η διαγραφή παραμένει διαθέσιμη και μετά από ανάκληση consent.
5. `verifiedByUser` σε WCAG report δεν σημαίνει verified reviewer.

## 5. Σύνδεση των υπαρχόντων backend routes

Χρησιμοποίησε το `integration/mitos-server.example.ts` ως συγκεκριμένο σημείο σύνδεσης. Δεν ξαναγράφει τους AI handlers· τους τυλίγει με τη σειρά:

1. Ανάκτηση identity/consent από το υπάρχον session.
2. `resolveAdaptation()` με το αρχικό profile και το λειτουργικό context.
3. Δημιουργία `servedProfile = requestedProfile + επιτρεπόμενη adaptation`.
4. Καταγραφή exposure με `servedProfile`.
5. Περάσματα του ίδιου `servedProfile` στον υπάρχον AI handler.
6. Επιστροφή `x-mitos-exposure-id` και `x-mitos-session-id` στο same-origin client.

### Κρίσιμος κανόνας απόδοσης

Το `strategyId` πρέπει να περιγράφει αυτό που **πραγματικά σερβίρεται**, ενώ το context ομαδοποίησης παραμένει αυτό του αρχικού αιτήματος. Γι’ αυτό οι adapters δέχονται:

```ts
const ids = {
  exposureId: crypto.randomUUID(),
  sessionId: crypto.randomUUID(),
  occurredAt: new Date().toISOString(),
  servedProfile,                       // effective profile μετά από reviewed adaptation
  strategyVersion: "mitos-prompt-…",  // πραγματικό deployed version
  baselineStrategyId: "mitos-control-…", // πραγματικό control του route
};
```

Έτσι μια αλλαγή σε `languageLevel` δεν μετακινεί candidate και baseline σε διαφορετικά contexts. Τα default IDs των adapters είναι deterministic integration defaults· στο production πρέπει να δοθούν τα πραγματικά `strategyVersion` και `baselineStrategyId` του εκάστοτε Mitos deployment.

Η server-side καταγραφή exposures είναι η προτεινόμενη επιλογή. Η `MitosBrowserTelemetry.exposure()` υπάρχει για εναλλακτική σύνδεση, αλλά δεν πρέπει να χρησιμοποιηθεί ταυτόχρονα με τον server wrapper για το ίδιο request, διότι θα δημιουργούσε διπλό instrumentation με διαφορετικά IDs.

## 6. Browser outcome wiring

```ts
import {
  MitosBrowserTelemetry,
  MITOS_STORAGE_KEYS,
  parseMitosProfile,
} from "@mitosteam/hfa-safe/browser";

const telemetry = new MitosBrowserTelemetry({
  getProfile: () => parseMitosProfile(
    JSON.parse(localStorage.getItem(MITOS_STORAGE_KEYS.profile) ?? "null"),
  ),
});
```

Μετά από επιτυχή AI response, ο client διαβάζει τα δύο exposure headers. Παραδείγματα:

```ts
await telemetry.taskStepCompleted(exposureId, sessionId, crypto.randomUUID());
await telemetry.taskStepSkipped(exposureId, sessionId, crypto.randomUUID());
await telemetry.taskBreakdownRequested(exposureId, sessionId, crypto.randomUUID());
await telemetry.priorityOutcome(exposureId, sessionId, crypto.randomUUID(), true);
await telemetry.studyCompleted(exposureId, sessionId, crypto.randomUUID());
await telemetry.studyCardAction(exposureId, sessionId, crypto.randomUUID(), "simpler");
await telemetry.buddyFeedback(exposureId, sessionId, crypto.randomUUID(), true);
await telemetry.frictionReported(exposureId, sessionId, crypto.randomUUID());
await telemetry.frictionUserVerified(exposureId, sessionId, crypto.randomUUID());
```

Για todo toggle, χωρίς αποστολή του todo text:

```ts
await telemetry.todoOutcome(sessionId, crypto.randomUUID(), todo.done);
```

Για το υπάρχον αντικείμενο από `mitos_user_feedback_v1`:

```ts
await telemetry.submitFeedback({ id, sentiment, note, createdAt });
```

Το feedback παραμένει σκόπιμα unlinked από τυχαίο exposure. Δεν κατασκευάζεται τεχνητό `outcome=0/1` από sentiment ή ελεύθερο κείμενο.

### Σημασιολογία outcomes

| Mitos συμβάν | Outcome | Ερμηνεία |
|---|---:|---|
| `task_step_completed`, `study_session_completed`, `priority_completed`, `todo_completed`, `buddy_helpful` | 1 | Παρατηρούμενη επιτυχία |
| `task_step_skipped`, `priority_skipped`, `todo_reopened`, `buddy_not_helpful` | 0 | Παρατηρούμενη μη ολοκλήρωση/αρνητικό outcome |
| `task_breakdown_requested`, `study_card_simpler_requested` | `null` + burden | Τριβή, όχι αυτόματη αποτυχία |
| `study_card_example_requested` | `null` | Επιλογή υποστήριξης |
| `feedback_submitted`, `friction_reported`, `friction_user_verified` | `null` | Annotation/burden/verification, όχι δυαδικό label |

Τα signals που απαιτούν exposure απορρίπτονται αν το exposure λείπει ή ανήκει σε άλλο profile. Τα unlinked todo/general-feedback signals απαιτούν ρητά strategy identifiers.

## 7. Στατιστική αξιολόγηση χωρίς «κανόνα από ένα άτομο»

Το `HfaEngine` συνδυάζει:

- Beta–Bernoulli posteriors.
- Partial pooling σε global, context/group και profile επίπεδο.
- Leave-one-out parent estimates για group/profile.
- Recency decay με ημιζωή 90 ημερών.
- Bounded reviewer reliability και annotation confidence.
- Ανώτατο συνολικό βάρος ανά profile.
- Kish effective sample size μαζί με ξεχωριστά gates για profiles, contexts, days και dominance.
- Training και μεταγενέστερο temporal holdout.
- Προεπιλεγμένο κριτήριο `P(candidate − baseline > 0.02) ≥ 0.95`.

Το Kish `n_eff` από μόνο του δεν αναγνωρίζει συσταδοποιημένα επαναλαμβανόμενα σχόλια· γι’ αυτό υπάρχουν επιπλέον per-profile cap, distinct-profile και maximum-share gates.

### Default ελάχιστη υποστήριξη

| Scope | Όρια |
|---|---|
| Global | 20 profiles, `n_eff ≥ 20`, 3 contexts, κάθε profile ≤ 5% |
| Group | 8 profiles, `n_eff ≥ 12`, 1 context, κάθε profile ≤ 20% |
| Profile | 8 exposures, 5 ημέρες, μόνο για το ίδιο profile |

Οι τιμές βρίσκονται στο `DEFAULT_HFA_CONFIG`. Αλλαγές πρέπει να γίνονται συνειδητά και να τεκμηριώνονται· η χαλάρωση των gates δεν είναι αθώα configuration επιλογή.

### Candidate, όχι αυτόματο implementation

```ts
const result = await engine.rebuildAndEvaluate({
  feature: "task-guide",
  strategyId: servedCandidateStrategyId,
  baselineStrategyId: deployedControlStrategyId,
  scope: "global",
  holdoutSince: "2026-11-01T00:00:00.000Z",
  adaptation: { languageLevel: "very-simple" },
});
```

Το αποτέλεσμα γίνεται το πολύ `pending_review`. Δεν ενεργοποιείται αυτόματα. Ακολουθούν:

1. `approve` από αποθηκευμένο verified reviewer με reliability ≥ 0.8.
2. `shadow` χωρίς εφαρμογή.
3. Αρχικό `canary` έως 10%.
4. `complete-canary` μόνο με περασμένα guardrails.
5. `promote` με αυξανόμενο deterministic rollout έως 100%.
6. `rollback` όταν χρειάζεται.

Global/group rollout χρησιμοποιεί σταθερό SHA-256 bucket ανά profile/candidate. Personal rule ενεργοποιείται μόνο για το δικό του profile και δεν διαρρέει σε άλλους χρήστες.

## 8. Express API

Mount:

```ts
app.use("/api/hfa/v1", createMitosHfaRouter({
  service,
  engine,
  resolveIdentity,
  resolveReviewer,
  requireOperator,
  operatorId,
}));
```

| Route | Πρόσβαση | Σκοπός |
|---|---|---|
| `POST /exposures` | authenticated Mitos user | Allowlisted exposure |
| `POST /signals` | authenticated user, optional verified reviewer | Outcome/feedback/safety signal |
| `POST /adaptation/resolve` | authenticated user | Μόνο active/reviewed/eligible adaptations |
| `POST /profile/erase` | authenticated user | Server-side erasure, ακόμη και χωρίς learning consent |
| `POST /jobs/rebuild` | operator | Temporal evaluation και candidate creation |
| `POST /candidates/:id/approve` | operator + verified reviewer | Review approval |
| `POST /candidates/:id/shadow` | operator | Shadow mode |
| `POST /candidates/:id/canary` | operator | Αρχικό canary ≤ 10% |
| `POST /candidates/:id/complete-canary` | operator | Ολοκλήρωση canary |
| `POST /candidates/:id/promote` | operator | Αύξηση rollout |
| `POST /candidates/:id/rollback` | operator | Rollback |
| `POST /safety/strategies/:id/resume` | operator + verified reviewer | Άρση παύσης μετά από passed review |

Δεν υπάρχει ανοιχτό default `requireOperator`, `resolveIdentity` ή reviewer resolver. Προσθέσετε rate limits, CSRF προστασία όπου απαιτεί το session scheme, request-size limits και κεντρικό error handling του Mitos.

## 9. Safety pause και διαγραφή

### Σοβαρό feedback

Μια αξιόπιστη `high/critical` annotation με verified reviewer ή `humanValidated=true` δημιουργεί safety alert και παύει τη στρατηγική χωρίς να περιμένει στατιστικό support. Οι paused στρατηγικές εξαιρούνται από `resolveAdaptation()`.

Η άρση απαιτεί:

- authenticated operator,
- reviewer που υπάρχει στο reviewer store, είναι verified και έχει reliability ≥ 0.8,
- `check.passed=true`, μη κενό reason και έγκυρο `checkedAt`.

Η επιτυχής άρση επιλύει τα ανοιχτά alerts της στρατηγικής και γράφει `strategy_resumed` audit entry.

### User erasure

`POST /profile/erase` διαγράφει συναλλακτικά στο PostgreSQL:

- safety alerts που συνδέονται με events του profile,
- events,
- feedback ciphertext μέσω `ON DELETE CASCADE`,
- exposures,
- personal candidates.

Δεν διαγράφει shared global/group policies ή paused state που μπορεί να επηρεάζει άλλους χρήστες. Μεταγενέστερα rebuilds δεν περιλαμβάνουν τα διαγραμμένα source events. Διατηρείται μόνο ελάχιστο audit entry `profile_erased`, χωρίς ελεύθερο κείμενο.

## 10. Build, tests και επιτόπιος έλεγχος

Από source checkout με εγκατεστημένα dev dependencies:

```bash
npm run check
npm run check:integration
npm test
npm run pack:package
```

Τα tests χρησιμοποιούν Node built-in runner. Καλύπτουν, μεταξύ άλλων:

- το numerical Beta example και partial pooling,
- per-profile cap και one-person global rejection,
- training/holdout/review/shadow/canary/promotion,
- και τα επτά Mitos adapters,
- consent/local-only και μηδενικά browser requests,
- exposure ownership και idempotency,
- μη αποθήκευση survey/media/free text,
- χωριστή raw-text συγκατάθεση και AES-GCM,
- severe safety pause και reviewed resume,
- erasure συμπεριλαμβανομένων ciphertext/personal policies,
- πραγματικές HTTP κλήσεις στον Express adapter,
- σωστή απόδοση effective strategy με σταθερό comparison context.

## 11. Ρητά όρια πριν από production

- Ο ιδιωτικός Mitos backend, τα tables, τα AI prompts και το auth implementation δεν ήταν διαθέσιμα από το δημόσιο bundle. Οι host-injected συναρτήσεις πρέπει να συνδεθούν με τον πραγματικό κώδικα.
- Δεν εκτελέστηκε integration test σε πραγματικό PostgreSQL instance· απαιτείται staging verification πριν από production rollout.
- Δεν έγινε κλήση σε ιδιωτική AI υπηρεσία. Ο `FeedbackAnnotator` είναι injectable και πρέπει να συνδεθεί με εγκεκριμένο Mitos annotator ή ανθρώπινη annotation ροή.
- Δεν χρησιμοποιήθηκαν πραγματικά δεδομένα χρηστών.
- Τα outcomes είναι παρατηρήσεις, όχι απόδειξη αιτιακότητας. Holdout, review και canary μειώνουν τον κίνδυνο, αλλά δεν μετατρέπουν observational evidence σε randomized experiment.
- Για νέα prompt/model version χρειάζεται νέο `strategyVersion` και νέα αξιολόγηση· παλαιό evidence δεν πρέπει να μεταφέρεται σιωπηλά.
- Το πακέτο δεν δημοσιεύει, δεν κάνει deploy και δεν ενεργοποιεί μόνο του production κανόνες.
