import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_MITOS_PROFILE,
  MitosStrategyAdapters,
  MITOS_STORAGE_KEYS,
  parseMitosProfile,
  sanitizeMitosContext,
} from "../dist/index.js";
import { profile } from "./helpers.js";

test("Storage keys and profile values match the observed Mitos client", () => {
  assert.deepEqual(MITOS_STORAGE_KEYS, {
    profile: "vima_a11y_profile_v1",
    todos: "mitos_todos_v1",
    feedback: "mitos_user_feedback_v1",
    frictionReports: "vima_friction_reports_v1",
  });
  assert.equal(DEFAULT_MITOS_PROFILE.stepGranularity, "small");
  assert.equal(DEFAULT_MITOS_PROFILE.defaultTimerMinutes, 15);
});

test("Unknown profile values fail closed and q1-q6 parsing is bounded", () => {
  const parsed = parseMitosProfile({
    ...profile(), visualTheme: "unexpected", difficulties: ["focus", "invalid"], surveyAnswers: { q1: "ok", unknown: "drop" },
  });
  assert.equal(parsed.visualTheme, "light");
  assert.deepEqual(parsed.difficulties, ["focus"]);
  assert.deepEqual(parsed.surveyAnswers, { q1: "ok" });
});

test("All seven Mitos API adapters produce linked, explicit baselines", () => {
  const p = profile();
  const ids = { exposureId: "exp", sessionId: "session", occurredAt: "2026-05-01T10:00:00Z" };
  const values = [
    MitosStrategyAdapters.startTask({ energyLevel: "low", profile: p }, ids),
    MitosStrategyAdapters.breakDownStep({ stepTitle: "t", stepInstruction: "i", profile: p }, ids),
    MitosStrategyAdapters.adaptiveCards({ studyMode: "explain", profile: p }, ids),
    MitosStrategyAdapters.simplifyCard({ card: { heading: "h", body: "b" }, mode: "simpler", profile: p }, ids),
    MitosStrategyAdapters.prioritize({ brainDump: "x", energyLevel: "low", availableMinutes: 15, completedTitles: [], skippedTitles: [], profile: p }, ids),
    MitosStrategyAdapters.buddyAnalyze({ message: "x", history: [], mode: "general", profile: p }, ids),
    MitosStrategyAdapters.frictionReport({ serviceName: "s", pageUrl: "https://example.test", barrierDescription: "x", profile: p }, ids),
  ];
  assert.equal(values.length, 7);
  for (const value of values) {
    assert.ok(value.strategyId.length > 10);
    assert.ok(value.baselineStrategyId.length > 10);
    assert.equal(value.exposureId, "exp");
  }
});

test("Served adaptation changes strategy attribution without changing the comparison context", () => {
  const requested = profile({ languageLevel: "clear" });
  const served = profile({ languageLevel: "very-simple", includeExamples: false });
  const value = MitosStrategyAdapters.startTask(
    { energyLevel: "low", profile: requested },
    {
      exposureId: "served-exp", sessionId: "served-session", occurredAt: "2026-05-01T10:00:00Z",
      servedProfile: served, strategyVersion: "prompt-2026-05", baselineStrategyId: "deployed-control-v3",
    },
  );
  assert.equal(value.strategyId.includes(".very-simple.ex0."), true);
  assert.equal(value.profile.languageLevel, "very-simple");
  assert.equal(value.context.languageLevel, "clear");
  assert.equal(value.context.energyLevel, "low");
  assert.equal(value.strategyVersion, "prompt-2026-05");
  assert.equal(value.baselineStrategyId, "deployed-control-v3");
});

test("Context allowlist drops free text and unknown fields", () => {
  const context = sanitizeMitosContext({ energyLevel: "high", detectedContext: "PRIVATE", url: "https://private", unexpected: 1 });
  assert.deepEqual(context, { energyLevel: "high" });
});
