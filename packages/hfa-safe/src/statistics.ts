import type { EvaluationResult, HfaEventRecord, HfaScope, Posterior, ReviewerIdentity } from "./contracts.js";
import type { HfaConfig } from "./config.js";

export interface WeightedEvent {
  event: HfaEventRecord;
  baseWeight: number;
  weight: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const dayOf = (iso: string) => iso.slice(0, 10);

/** Reliability, annotation quality and recency are bounded before per-profile caps. */
export function boundedWeights(
  events: HfaEventRecord[],
  config: HfaConfig,
  asOf: Date,
  reviewers: ReadonlyMap<string, ReviewerIdentity>,
): WeightedEvent[] {
  const raw = events.map((event) => {
    const reviewer = event.reviewerId ? reviewers.get(event.reviewerId) : undefined;
    const reliability = reviewer?.verified ? clamp(reviewer.reliability, 0.25, 1.5) : 1;
    const quality = event.annotation ? clamp(event.annotation.confidence, 0.1, 1) : 1;
    const ageDays = Math.max(0, asOf.getTime() - Date.parse(event.occurredAt)) / 86_400_000;
    const recency = Math.pow(2, -ageDays / config.halfLifeDays);
    return { event, baseWeight: reliability * quality * recency, weight: 0 };
  });

  const totals = new Map<string, number>();
  for (const item of raw) totals.set(item.event.profileId, (totals.get(item.event.profileId) ?? 0) + item.baseWeight);
  for (const item of raw) {
    const total = totals.get(item.event.profileId) ?? 0;
    const scale = total > config.userAbsoluteWeightCap ? config.userAbsoluteWeightCap / total : 1;
    item.weight = item.baseWeight * scale;
  }
  return raw;
}

export function supportFor(weighted: WeightedEvent[], scope: HfaScope): EvaluationResult["support"] {
  const positiveWeight = weighted.filter((x) => x.weight > 0);
  const sum = positiveWeight.reduce((acc, x) => acc + x.weight, 0);
  const sumSquares = positiveWeight.reduce((acc, x) => acc + x.weight * x.weight, 0);
  const byProfile = new Map<string, number>();
  for (const item of positiveWeight) {
    byProfile.set(item.event.profileId, (byProfile.get(item.event.profileId) ?? 0) + item.weight);
  }
  return {
    distinctProfiles: byProfile.size,
    distinctDays: new Set(positiveWeight.map((x) => dayOf(x.event.occurredAt))).size,
    distinctContexts: new Set(positiveWeight.map((x) => x.event.contextKey)).size,
    effectiveSampleSize: sumSquares > 0 ? (sum * sum) / sumSquares : 0,
    maximumProfileShare: sum > 0 ? Math.max(0, ...byProfile.values()) / sum : 1,
  };
}

export function supportReasons(
  support: EvaluationResult["support"],
  scope: HfaScope,
  config: HfaConfig,
): string[] {
  const reasons: string[] = [];
  if (support.effectiveSampleSize <= 0) reasons.push("zero_total_weight");
  if (scope === "global") {
    if (support.distinctProfiles < config.global.minProfiles) reasons.push("global_min_profiles");
    if (support.effectiveSampleSize < config.global.minEffectiveN) reasons.push("global_min_effective_n");
    if (support.distinctContexts < config.global.minContexts) reasons.push("global_min_contexts");
    if (support.maximumProfileShare > config.global.maxProfileShare + 1e-12) reasons.push("global_profile_dominance");
  } else if (scope === "group") {
    if (support.distinctProfiles < config.group.minProfiles) reasons.push("group_min_profiles");
    if (support.effectiveSampleSize < config.group.minEffectiveN) reasons.push("group_min_effective_n");
    if (support.distinctContexts < config.group.minContexts) reasons.push("group_min_contexts");
    if (support.maximumProfileShare > config.group.maxProfileShare + 1e-12) reasons.push("group_profile_dominance");
  } else {
    if (support.effectiveSampleSize < config.profile.minExposures) reasons.push("profile_min_exposures");
    if (support.distinctDays < config.profile.minDays) reasons.push("profile_min_days");
  }
  return reasons;
}

export function weightedOutcomes(weighted: WeightedEvent[]): { successes: number; failures: number } {
  return {
    successes: weighted.reduce((acc, x) => acc + x.weight * (x.event.outcome ?? 0), 0),
    failures: weighted.reduce((acc, x) => acc + x.weight * (1 - (x.event.outcome ?? 0)), 0),
  };
}

export function posteriorFromParent(
  weighted: WeightedEvent[],
  parent: Posterior,
  kappa: number,
): Posterior {
  const { successes, failures } = weightedOutcomes(weighted);
  const alpha = kappa * parent.mean + successes;
  const beta = kappa * (1 - parent.mean) + failures;
  if (alpha <= 0 || beta <= 0) return { ...parent };
  return { alpha, beta, mean: alpha / (alpha + beta) };
}

export function globalPosterior(weighted: WeightedEvent[], config: HfaConfig): Posterior {
  const { successes, failures } = weightedOutcomes(weighted);
  const alpha = config.priorAlpha + successes;
  const beta = config.priorBeta + failures;
  return { alpha, beta, mean: alpha / (alpha + beta) };
}

// Lanczos log-gamma and a continued-fraction incomplete beta keep the package dependency-free.
function logGamma(value: number): number {
  const coefficients = [
    676.5203681218851, -1259.1392167224028, 771.3234287776531,
    -176.6150291621406, 12.507343278686905, -0.13857109526572012,
    9.984369578019572e-6, 1.5056327351493116e-7,
  ];
  if (value < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * value)) - logGamma(1 - value);
  let x = 0.9999999999998099;
  const z = value - 1;
  for (let i = 0; i < coefficients.length; i += 1) x += coefficients[i]! / (z + i + 1);
  const t = z + coefficients.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

function betaContinuedFraction(a: number, b: number, x: number): number {
  const maxIterations = 300;
  const epsilon = 3e-14;
  const tiny = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < tiny) d = tiny;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= maxIterations; m += 1) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < epsilon) break;
  }
  return h;
}

export function betaCdf(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const logFront = logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log1p(-x);
  const front = Math.exp(logFront);
  if (x < (a + 1) / (a + b + 2)) return clamp((front * betaContinuedFraction(a, b, x)) / a, 0, 1);
  return clamp(1 - (Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + b * Math.log1p(-x) + a * Math.log(x)) * betaContinuedFraction(b, a, 1 - x)) / b, 0, 1);
}

function betaDensity(x: number, a: number, b: number): number {
  if (x <= 0 || x >= 1) return 0;
  return Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + (a - 1) * Math.log(x) + (b - 1) * Math.log1p(-x));
}

/** P(thetaCandidate - thetaBaseline > delta), by deterministic numerical integration. */
export function probabilityMeaningfulImprovement(candidate: Posterior, baseline: Posterior, delta: number): number {
  if (delta >= 1) return 0;
  const lower = Math.max(0, delta);
  const upper = 1;
  if (lower >= upper) return 0;
  const intervals = 1_024;
  const h = (upper - lower) / intervals;
  let sum = 0;
  for (let i = 0; i <= intervals; i += 1) {
    const x = lower + i * h;
    const value = betaDensity(x, candidate.alpha, candidate.beta) * betaCdf(x - delta, baseline.alpha, baseline.beta);
    const coefficient = i === 0 || i === intervals ? 1 : i % 2 === 0 ? 2 : 4;
    sum += coefficient * value;
  }
  return clamp((sum * h) / 3, 0, 1);
}
