import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { HfaEngine, MemoryHfaStore, MitosHfaService } from "../dist/index.js";
import { createMitosHfaRouter } from "../dist/express.js";
import { annotation, exposureInput, identity } from "./helpers.js";

async function fixture(t) {
  const store = new MemoryHfaStore();
  await store.saveReviewer({ reviewerId: "reviewer-http", verified: true, reliability: 1 });
  const service = new MitosHfaService(store, {
    annotator: { annotate: async () => annotation() },
    clock: () => new Date("2026-05-02T00:00:00.000Z"),
  });
  const engine = new HfaEngine(store);
  const app = express();
  app.use(express.json({ limit: "64kb" }));
  app.use("/api/hfa/v1", createMitosHfaRouter({
    service,
    engine,
    resolveIdentity: () => identity("http-profile", { rawTextConsent: true }),
    resolveReviewer: (request) => request.get("x-reviewer-id")
      ? { reviewerId: request.get("x-reviewer-id"), verified: true, reliability: 1 }
      : null,
    requireOperator: (request, response, next) => {
      if (request.get("x-operator-id") !== "operator-http") {
        response.status(403).json({ error: "Operator session required" });
        return;
      }
      next();
    },
    operatorId: (request) => request.get("x-operator-id") ?? "missing",
  }));
  app.use((error, _request, response, _next) => {
    response.status(400).json({ error: error instanceof Error ? error.message : "Bad request" });
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const post = async (path, body, headers = {}) => {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/hfa/v1${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  return { store, service, post };
}

test("Express adapter ingests real Mitos contracts, resolves adaptation and erases the profile", async (t) => {
  const { store, post } = await fixture(t);
  const exposure = await post("/exposures", exposureInput({ exposureId: "http-exp" }));
  assert.equal(exposure.status, 201);
  assert.equal(exposure.body.status, "recorded");
  const signal = await post("/signals", {
    eventId: "http-signal", exposureId: "http-exp", feature: "task-guide", signal: "task_step_completed",
    occurredAt: "2026-05-01T11:00:00Z", sessionId: "session-1",
  });
  assert.equal(signal.status, 201);
  assert.equal((await store.listEvents()).length, 1);
  const adaptation = await post("/adaptation/resolve", {
    feature: "task-guide", profile: exposureInput().profile, context: { energyLevel: "medium" },
  });
  assert.equal(adaptation.status, 200);
  assert.deepEqual(adaptation.body.adaptation, {});
  const denied = await post("/jobs/rebuild", {});
  assert.equal(denied.status, 403);
  const erased = await post("/profile/erase", {});
  assert.equal(erased.status, 200);
  assert.deepEqual(erased.body, { status: "erased" });
  assert.equal(await store.getExposure("http-exp"), null);
  assert.equal((await store.listEvents()).length, 0);
});

test("Express safety resume enforces both operator and verified-reviewer paths", async (t) => {
  const { store, post } = await fixture(t);
  const severe = await post("/signals", {
    eventId: "http-severe", feature: "general-feedback", signal: "feedback_submitted",
    occurredAt: "2026-05-01T10:00:00Z", sessionId: "http-severe-session", strategyId: "http-unsafe",
    strategyVersion: "v1", baselineStrategyId: "baseline", sentiment: "improve", note: "Σοβαρή αναφορά",
  });
  assert.equal(severe.status, 201);
  assert.equal(severe.body.safetyEscalated, true);
  assert.equal(await store.isStrategyPaused("http-unsafe"), true);
  const check = { passed: true, reason: "Fix and regression test reviewed", checkedAt: "2026-05-02T00:00:00.000Z" };
  assert.equal((await post("/safety/strategies/http-unsafe/resume", { check }, { "x-reviewer-id": "reviewer-http" })).status, 403);
  assert.equal((await post("/safety/strategies/http-unsafe/resume", { check }, { "x-operator-id": "operator-http" })).status, 403);
  const resumed = await post("/safety/strategies/http-unsafe/resume", { check }, {
    "x-operator-id": "operator-http", "x-reviewer-id": "reviewer-http",
  });
  assert.equal(resumed.status, 200);
  assert.deepEqual(resumed.body, { strategyId: "http-unsafe", status: "resumed" });
  assert.equal(await store.isStrategyPaused("http-unsafe"), false);
});
