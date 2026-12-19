export interface HfaConfig {
  halfLifeDays: number;
  userAbsoluteWeightCap: number;
  priorAlpha: number;
  priorBeta: number;
  groupKappa: number;
  profileKappa: number;
  minimumImprovement: number;
  probabilityThreshold: number;
  global: { minProfiles: number; minEffectiveN: number; minContexts: number; maxProfileShare: number };
  group: { minProfiles: number; minEffectiveN: number; minContexts: number; maxProfileShare: number };
  profile: { minExposures: number; minDays: number; maxProfileShare: number };
}

export const DEFAULT_HFA_CONFIG: HfaConfig = {
  halfLifeDays: 90,
  userAbsoluteWeightCap: 4,
  priorAlpha: 2,
  priorBeta: 2,
  groupKappa: 12,
  profileKappa: 10,
  minimumImprovement: 0.02,
  probabilityThreshold: 0.95,
  global: { minProfiles: 20, minEffectiveN: 20, minContexts: 3, maxProfileShare: 0.05 },
  group: { minProfiles: 8, minEffectiveN: 12, minContexts: 1, maxProfileShare: 0.2 },
  profile: { minExposures: 8, minDays: 5, maxProfileShare: 1 },
};

export function mergeHfaConfig(overrides: Partial<HfaConfig> = {}): HfaConfig {
  return {
    ...DEFAULT_HFA_CONFIG,
    ...overrides,
    global: { ...DEFAULT_HFA_CONFIG.global, ...overrides.global },
    group: { ...DEFAULT_HFA_CONFIG.group, ...overrides.group },
    profile: { ...DEFAULT_HFA_CONFIG.profile, ...overrides.profile },
  };
}
