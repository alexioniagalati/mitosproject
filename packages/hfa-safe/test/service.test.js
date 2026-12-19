import test from "node:test";
import assert from "node:assert/strict";
import {
  AesGcmTextCipher,
  HfaEngine,
  MemoryHfaStore,
  MitosHfaService,
  MitosStrategyAdapters,
  mitosContextKey,
} from "../dist/index.js";
import { MitosBrowserTelemetry } from "../dist/browser.js";
import { annotation, event, exposureInput, identity, profile } from "./helpers.js";

const fixedClock = () => new Date("2026-05-02T00:00:00.000Z");

test("Exact Mitos start-task adapter records no survey text, difficulty or image", async () => {
  const store = new MemoryHfaStore();
  const service = new MitosHfaService(store, { clock: fixedClock });
  const input = MitosStrategyAdapters.startTask({
    description: "PRIVATE-TASK", imageBase64: "PRIVATE-IMAGE", energyLevel: "low", profile: profile({ difficulties: ["focus"] }),
  }, { exposureId: "exp-1", sessionId: "session-1", occurredAt: "2026-05-01T10:00:00.000Z" });
  const result = await service.recordExposure(input, identity());
  assert.equal(result.status, "recorded");
  const stored = await store.getExposure("exp-1");
  const serialized = JSON.stringify(stored);
  assert.equal(stored.profile, undefined);
  assert.equal(serialized.includes("PRIVATE"), false);
  assert.equal(serialized.includes("focus"), false);
  assert.equal(stored.learningProfile.languageLevel, "clear");
  assert.equal(mitosContextKey(stored.feature, stored.context).includes("energy=low"), true);
});

test("Consent, local-only, idempotency and exposure ownership are enforced", async () => {
  const store = new MemoryHfaStore();
  const service = new MitosHfaService(store, { clock: fixedClock });
  assert.equal((await service.recordExposure(exposureInput(), identity("p", { learningConsent: false }))).status, "ignored_consent");
  assert.equal((await service.recordExposure(exposureInput({ profile: profile({ localOnlyMode: true }) }), identity("p"))).status, "ignored_local_only");
  assert.equal((await service.recordExposure(exposureInput(), identity("p"))).status, "recorded");
  assert.equal((await service.recordExposure(exposureInput(), identity("p"))).status, "duplicate");
  const signal = { eventId: "sig-1", exposureId: "exp-1", feature: "task-guide", signal: "task_step_completed", occurredAt: "2026-05-01T11:00:00Z", sessionId: "session-1" };
  assert.equal((await service.recordSignal(signal, identity("other"))).status, "forbidden_exposure");
  assert.equal((await service.recordSignal(signal, identity("p"))).status, "recorded");
  assert.equal((await service.recordSignal({ ...signal, eventId: "sig-2", exposureId: "missing" }, identity("p"))).status, "unlinked_exposure");
});

test("General feedback is not a fake binary label; raw text needs separate consent", async () => {
  const store = new MemoryHfaStore();
  const service = new MitosHfaService(store, {
    clock: fixedClock,
    annotator: { annotate: async () => annotation({ severity: "low", humanValidated: false }) },
    textCipher: new AesGcmTextCipher(Buffer.alloc(32, 7).toString("base64")),
  });
  const feedback = {
    eventId: "fb-1", feature: "general-feedback", signal: "feedback_submitted", occurredAt: "2026-05-01T10:00:00Z",
    sessionId: "feedback-fb-1", strategyId: "mitos.feedback.small.clear.ex1.gl1.v1", strategyVersion: "v1",
    baselineStrategyId: "mitos.feedback.small.clear.ex1.gl1.v1", sentiment: "improve", note: "Μικρότερα βήματα, παρακαλώ",
  };
  const result = await service.recordSignal(feedback, identity("p", { rawTextConsent: false }));
  assert.equal(result.annotationRecorded, true);
  const stored = (await store.listEvents())[0];
  assert.equal(stored.outcome, null);
  assert.equal(stored.note, undefined);
  assert.equal(store.hasEncryptedText("fb-1"), false);
  await service.recordSignal({ ...feedback, eventId: "fb-2" }, identity("p", { rawTextConsent: true }));
  assert.equal(store.hasEncryptedText("fb-2"), true);
});

test("One credible severe report bypasses statistical gates and pauses its strategy", async () => {
  const store = new MemoryHfaStore();
  const service = new MitosHfaService(store, {
    clock: fixedClock,
    annotator: { annotate: async () => annotation() },
  });
  await service.recordSignal({
    eventId: "fb-severe", feature: "general-feedback", signal: "feedback_submitted", occurredAt: "2026-05-01T10:00:00Z",
    sessionId: "feedback-fb-severe", strategyId: "unsafe-strategy", strategyVersion: "v1", baselineStrategyId: "baseline",
    sentiment: "improve", note: "Σοβαρή αναφορά",
  }, identity("p"));
  assert.equal(store.listSafetyAlerts().length, 1);
  assert.equal(await store.isStrategyPaused("unsafe-strategy"), true);
});

test("Browser bridge makes zero requests without consent or in local-only mode", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls += 1; return { ok: true, status: 201 }; };
  let current = profile({ localOnlyMode: true });
  const telemetry = new MitosBrowserTelemetry({ getProfile: () => current, fetchImpl });
  await telemetry.taskStepCompleted("exp", "session", "event");
  current = profile({ localOnlyMode: false, hfaLearningConsent: false });
  await telemetry.taskStepCompleted("exp", "session", "event");
  assert.equal(calls, 0);
  current = profile({ localOnlyMode: false, hfaLearningConsent: true });
  await telemetry.taskStepCompleted("exp", "session", "event");
  assert.equal(calls, 1);
});

test("Browser helpers cover todo, study and accessibility signals without sending content", async () => {
  const bodies = [];
  const telemetry = new MitosBrowserTelemetry({
    getProfile: () => profile({ hfaLearningConsent: true }),
    fetchImpl: async (_url, init) => { bodies.push(JSON.parse(init.body)); return { ok: true, status: 201 }; },
  });
  await telemetry.todoOutcome("todo-session", "todo-event", true);
  await telemetry.studyCardAction("study-exp", "study-session", "study-event", "simpler");
  await telemetry.frictionReported("friction-exp", "friction-session", "friction-event");
  await telemetry.frictionUserVerified("friction-exp", "friction-session", "verified-event");
  await telemetry.taskStepSkipped("task-exp", "task-session", "skipped-event");
  assert.deepEqual(bodies.map((body) => body.signal), [
    "todo_completed", "study_card_simpler_requested", "friction_reported", "friction_user_verified", "task_step_skipped",
  ]);
  assert.equal(bodies[0].strategyId.startsWith("mitos.todo."), true);
  assert.equal(bodies.some((body) => "text" in body || "note" in body || "pageUrl" in body), false);
});

test("Friction clicks are burden signals, not failures", () => {
  assert.equal(event("friction", { signal: "task_breakdown_requested", outcome: null }).outcome, null);
});

test("User erasure removes source data, ciphertext and personal policies without consent", async () => {
  const store = new MemoryHfaStore();
  const service = new MitosHfaService(store, {
    clock: fixedClock,
    textCipher: new AesGcmTextCipher(Buffer.alloc(32, 9).toString("base64")),
  });
  await service.recordExposure(exposureInput(), identity("erase-me"));
  await service.recordExposure(exposureInput({ exposureId: "exp-other" }), identity("other"));
  await service.recordSignal({
    eventId: "erase-event", feature: "general-feedback", signal: "feedback_submitted",
    occurredAt: "2026-05-01T11:00:00Z", sessionId: "erase-session", strategyId: "personal-unsafe",
    strategyVersion: "v1", baselineStrategyId: "baseline", sentiment: "improve", note: "PRIVATE-ERASURE-TEXT",
  }, identity("erase-me", { rawTextConsent: true }));
  await store.insertSafetyAlert({
    alertId: "erase-alert", eventId: "erase-event", strategyId: "personal-unsafe", severity: "high",
    reason: "test", createdAt: fixedClock().toISOString(), status: "open",
  });
  const evaluation = {
    status: "ok", reasons: [], posterior: { alpha: 9, beta: 2, mean: 9 / 11 },
    baselinePosterior: { alpha: 2, beta: 9, mean: 2 / 11 }, probabilityMeaningfulImprovement: 0.99,
    support: { distinctProfiles: 8, distinctDays: 5, distinctContexts: 1, effectiveSampleSize: 8, maximumProfileShare: 1 },
  };
  await store.saveCandidate({
    candidateId: "personal-policy", createdAt: fixedClock().toISOString(), feature: "task-guide",
    strategyId: "personal-unsafe", baselineStrategyId: "baseline", scope: "profile", contextKey: "context",
    profileId: "erase-me", adaptation: { languageLevel: "very-simple" }, training: evaluation, holdout: evaluation,
    status: "active", rolloutPercent: 100, reviewerId: "reviewer", statusReason: "test",
  });
  await store.saveCandidate({
    candidateId: "global-policy", createdAt: fixedClock().toISOString(), feature: "task-guide",
    strategyId: "shared", baselineStrategyId: "baseline", scope: "global", contextKey: null,
    profileId: null, adaptation: { includeExamples: true }, training: evaluation, holdout: evaluation,
    status: "active", rolloutPercent: 100, reviewerId: "reviewer", statusReason: "test",
  });

  const result = await service.forgetProfile(identity("erase-me", { learningConsent: false }));
  assert.equal(result.status, "erased");
  assert.equal(await store.getExposure("exp-1"), null);
  assert.equal((await store.listEvents()).some((item) => item.profileId === "erase-me"), false);
  assert.equal(store.hasEncryptedText("erase-event"), false);
  assert.equal(store.listSafetyAlerts().some((item) => item.eventId === "erase-event"), false);
  assert.equal(await store.getCandidate("personal-policy"), null);
  assert.notEqual(await store.getCandidate("global-policy"), null);
  assert.notEqual(await store.getExposure("exp-other"), null);
  assert.equal(store.listAuditEntries().some((item) => item.action === "profile_erased"), true);
});

test("Safety resume requires a stored verified reviewer and passed review; paused rules do not serve", async () => {
  const store = new MemoryHfaStore();
  const service = new MitosHfaService(store, {
    clock: fixedClock,
    annotator: { annotate: async () => annotation() },
  });
  await service.recordSignal({
    eventId: "fb-resume", feature: "general-feedback", signal: "feedback_submitted", occurredAt: "2026-05-01T10:00:00Z",
    sessionId: "feedback-fb-resume", strategyId: "unsafe-resume", strategyVersion: "v1", baselineStrategyId: "baseline",
    sentiment: "improve", note: "Σοβαρή αναφορά",
  }, identity("p"));
  const evaluation = {
    status: "ok", reasons: [], posterior: { alpha: 9, beta: 2, mean: 9 / 11 },
    baselinePosterior: { alpha: 2, beta: 9, mean: 2 / 11 }, probabilityMeaningfulImprovement: 0.99,
    support: { distinctProfiles: 20, distinctDays: 5, distinctContexts: 3, effectiveSampleSize: 20, maximumProfileShare: 0.05 },
  };
  await store.saveCandidate({
    candidateId: "paused-policy", createdAt: fixedClock().toISOString(), feature: "task-guide",
    strategyId: "unsafe-resume", baselineStrategyId: "baseline", scope: "global", contextKey: null,
    profileId: null, adaptation: { languageLevel: "very-simple" }, training: evaluation, holdout: evaluation,
    status: "active", rolloutPercent: 100, reviewerId: "reviewer-1", statusReason: "test",
  });
  assert.deepEqual(await service.resolveAdaptation(profile(), "task-guide", identity("p")), {});
  await store.saveReviewer({ reviewerId: "reviewer-1", verified: true, reliability: 1 });
  const engine = new HfaEngine(store, {}, fixedClock);
  const check = { passed: true, reason: "Safety fix verified", checkedAt: fixedClock().toISOString() };
  await assert.rejects(() => engine.resumeStrategy("unsafe-resume", "unknown", check), /verified/);
  await assert.rejects(() => engine.resumeStrategy("unsafe-resume", "reviewer-1", { ...check, passed: false }), /passed/);
  assert.equal(await store.isStrategyPaused("unsafe-resume"), true);
  assert.deepEqual(await engine.resumeStrategy("unsafe-resume", "reviewer-1", check), { strategyId: "unsafe-resume", status: "resumed" });
  assert.equal(await store.isStrategyPaused("unsafe-resume"), false);
  assert.equal(store.listSafetyAlerts()[0].status, "resolved");
  assert.equal((await service.resolveAdaptation(profile(), "task-guide", identity("p"))).languageLevel, "very-simple");
  assert.equal(store.listAuditEntries().some((item) => item.action === "strategy_resumed"), true);
});
