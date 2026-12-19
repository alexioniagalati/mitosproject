import test from "node:test";
import assert from "node:assert/strict";
import {
  betaCdf,
  boundedWeights,
  globalPosterior,
  posteriorFromParent,
  probabilityMeaningfulImprovement,
  supportFor,
  DEFAULT_HFA_CONFIG,
} from "../dist/index.js";
import { event } from "./helpers.js";

test("Beta CDF and the report's numerical example are correct", () => {
  assert.ok(Math.abs(betaCdf(0.5, 2, 3) - 0.6875) < 1e-12);
  const candidate = { alpha: 71, beta: 31, mean: 71 / 102 };
  const baseline = { alpha: 56, beta: 46, mean: 56 / 102 };
  const probability = probabilityMeaningfulImprovement(candidate, baseline, 0.02);
  assert.ok(Math.abs(probability - 0.9705022981436312) < 2e-6, String(probability));
});

test("Partial pooling shrinks 6/10 and 18/20 toward the same parent", () => {
  const parent = { alpha: 71, beta: 31, mean: 71 / 102 };
  const config = { ...DEFAULT_HFA_CONFIG, halfLifeDays: 100000, userAbsoluteWeightCap: 100 };
  const p = [1, 0].flatMap((outcome, group) => Array.from({ length: group === 0 ? 6 : 4 }, (_, i) => event(`p-${group}-${i}`, { profileId: "P", outcome })));
  const q = [1, 0].flatMap((outcome, group) => Array.from({ length: group === 0 ? 18 : 2 }, (_, i) => event(`q-${group}-${i}`, { profileId: "Q", outcome })));
  const pPosterior = posteriorFromParent(boundedWeights(p, config, new Date("2026-05-01T10:00:00.000Z"), new Map()), parent, 10);
  const qPosterior = posteriorFromParent(boundedWeights(q, config, new Date("2026-05-01T10:00:00.000Z"), new Map()), parent, 10);
  assert.ok(Math.abs(pPosterior.mean - 0.6480392157) < 1e-8);
  assert.ok(Math.abs(qPosterior.mean - 0.8320261438) < 1e-8);
});

test("Per-profile weight is capped; distinct-profile and dominance gates stop pseudoreplication", () => {
  const many = Array.from({ length: 100 }, (_, i) => event(`same-${i}`, { profileId: "one-person" }));
  const config = { ...DEFAULT_HFA_CONFIG, halfLifeDays: 100000, userAbsoluteWeightCap: 4 };
  const weighted = boundedWeights(many, config, new Date("2026-05-02"), new Map());
  const support = supportFor(weighted, "global");
  assert.equal(support.distinctProfiles, 1);
  assert.ok(Math.abs(weighted.reduce((sum, item) => sum + item.weight, 0) - 4) < 1e-12);
  // Kish n_eff alone cannot detect clustering: 100 equal tiny weights still have n_eff≈100.
  assert.ok(Math.abs(support.effectiveSampleSize - 100) < 1e-8);
  assert.equal(support.maximumProfileShare, 1);
});

test("Zero total weight never divides by zero", () => {
  const support = supportFor([], "global");
  assert.equal(support.effectiveSampleSize, 0);
  const posterior = globalPosterior([], DEFAULT_HFA_CONFIG);
  assert.equal(posterior.mean, 0.5);
});
