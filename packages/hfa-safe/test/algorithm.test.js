import test from "node:test";
import assert from "node:assert/strict";
import { HfaEngine, MemoryHfaStore, MitosHfaService } from "../dist/index.js";
import { event, identity, profile } from "./helpers.js";

const clock = () => new Date("2026-07-01T00:00:00.000Z");
const testConfig = {
  halfLifeDays: 100000,
  userAbsoluteWeightCap: 100,
  global: { minProfiles: 4, minEffectiveN: 4, minContexts: 1, maxProfileShare: 0.2 },
};

async function seedComparison(store, prefix, startDate) {
  for (let user = 0; user < 10; user += 1) {
    for (const [strategyId, successes] of [["candidate", 9], ["baseline", 2]]) {
      for (let i = 0; i < 10; i += 1) {
        const date = new Date(Date.parse(startDate) + i * 86_400_000).toISOString();
        await store.insertEvent(event(`${prefix}-${strategyId}-${user}-${i}`, {
          profileId: `profile-${user}`,
          strategyId,
          baselineStrategyId: "baseline",
          occurredAt: date,
          outcome: i < successes ? 1 : 0,
        }));
      }
    }
  }
}

test("One person can never pass the default global gate", async () => {
  const store = new MemoryHfaStore();
  for (let i = 0; i < 60; i += 1) await store.insertEvent(event(`single-${i}`));
  const engine = new HfaEngine(store, {}, clock);
  const result = await engine.evaluate({ feature: "time-planner", strategyId: "candidate", baselineStrategyId: "baseline", scope: "global" });
  assert.equal(result.status, "insufficient_data");
  assert.ok(result.reasons.includes("global_min_profiles"));
  assert.ok(result.reasons.includes("global_profile_dominance"));
});

test("Training + temporal holdout create only a reviewed candidate, then controlled rollout", async () => {
  const store = new MemoryHfaStore();
  await seedComparison(store, "train", "2026-05-01T10:00:00.000Z");
  await seedComparison(store, "holdout", "2026-06-02T10:00:00.000Z");
  await store.saveReviewer({ reviewerId: "reviewer-1", verified: true, reliability: 1 });
  const engine = new HfaEngine(store, testConfig, clock);
  const result = await engine.rebuildAndEvaluate({
    feature: "time-planner", strategyId: "candidate", baselineStrategyId: "baseline", scope: "global",
    holdoutSince: "2026-06-01T00:00:00.000Z", adaptation: { languageLevel: "very-simple" },
  });
  assert.equal(result.decision, "pending_review", JSON.stringify(result.candidate.holdout));
  assert.equal(result.candidate.status, "pending_review");
  assert.equal((await store.listActiveCandidates("time-planner", "any", "profile-0")).length, 0);

  await engine.approve(result.candidate.candidateId, "reviewer-1", { passed: true, reason: "reviewed", checkedAt: clock().toISOString() });
  await engine.startShadow(result.candidate.candidateId, "reviewer-1");
  await engine.startCanary(result.candidate.candidateId, "reviewer-1", { passed: true, reason: "shadow clear", checkedAt: clock().toISOString() }, 10);
  await engine.finishCanary(result.candidate.candidateId, "reviewer-1", { passed: true, reason: "guardrails clear", checkedAt: clock().toISOString() });
  await engine.promote(result.candidate.candidateId, "reviewer-1", { passed: true, reason: "stable", checkedAt: clock().toISOString() }, 100);

  const service = new MitosHfaService(store);
  const adaptation = await service.resolveAdaptation(profile(), "time-planner", identity("profile-0"), { energyLevel: "medium" });
  assert.equal(adaptation.languageLevel, "very-simple");
  assert.equal(adaptation.includeGlossary, undefined);
});

test("Unsafe profile fields cannot become learned adaptations", async () => {
  const store = new MemoryHfaStore();
  const engine = new HfaEngine(store, {}, clock);
  await assert.rejects(() => engine.rebuildAndEvaluate({
    feature: "buddy", strategyId: "candidate", baselineStrategyId: "baseline", scope: "global",
    holdoutSince: "2026-06-01", adaptation: { localOnlyMode: false },
  }), /not allowed/);
});
