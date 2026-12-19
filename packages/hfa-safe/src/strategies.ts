import {
  type AdaptiveCardsRequest,
  type BreakDownStepRequest,
  type BuddyAnalyzeRequest,
  type FrictionReportRequest,
  type MitosContext,
  type MitosExposureInput,
  type MitosFeature,
  type MitosProfile,
  type PrioritizeRequest,
  type SimplifyCardRequest,
  type StartTaskRequest,
} from "./contracts.js";
import { profileContext } from "./mitos-profile.js";

export interface ExposureIds {
  exposureId: string;
  sessionId: string;
  occurredAt: string;
  /** Actual prompt profile served after reviewed adaptation; context still uses the original request profile. */
  servedProfile?: MitosProfile;
  /** Set these to the deployed Mitos prompt/control versions during integration. */
  strategyVersion?: string;
  baselineStrategyId?: string;
}

const flag = (value: boolean) => (value ? "1" : "0");
const profileVariant = (prefix: string, profile: MitosProfile) =>
  `${prefix}.${profile.stepGranularity}.${profile.languageLevel}.ex${flag(profile.includeExamples)}.gl${flag(profile.includeGlossary)}.v1`;
const baselineVariant = (prefix: string) => `${prefix}.small.clear.ex1.gl1.v1`;

function exposure(
  ids: ExposureIds,
  feature: MitosFeature,
  prefix: string,
  profile: MitosProfile,
  context: MitosContext,
): MitosExposureInput {
  const { servedProfile = profile, strategyVersion = "mitos-profile-v1", baselineStrategyId: baseline, ...exposureIds } = ids;
  return {
    ...exposureIds,
    feature,
    strategyId: profileVariant(prefix, servedProfile),
    baselineStrategyId: baseline ?? baselineVariant(prefix),
    strategyVersion,
    profile: servedProfile,
    // Candidate and baseline remain comparable within the same user context.
    context: { ...profileContext(profile), ...context },
  };
}

/** Exact adapters for the seven AI requests observed in the Mitos public client. */
export const MitosStrategyAdapters = {
  startTask(request: StartTaskRequest, ids: ExposureIds): MitosExposureInput {
    return exposure(ids, "task-guide", "mitos.task.start", request.profile, { energyLevel: request.energyLevel });
  },
  breakDownStep(request: BreakDownStepRequest, ids: ExposureIds): MitosExposureInput {
    return exposure(ids, "task-guide", "mitos.task.breakdown", request.profile, {});
  },
  adaptiveCards(request: AdaptiveCardsRequest, ids: ExposureIds): MitosExposureInput {
    return exposure(ids, "study-help", `mitos.study.${request.studyMode}`, request.profile, { studyMode: request.studyMode });
  },
  simplifyCard(request: SimplifyCardRequest, ids: ExposureIds): MitosExposureInput {
    return exposure(ids, "study-help", `mitos.study.card.${request.mode}`, request.profile, {});
  },
  prioritize(request: PrioritizeRequest, ids: ExposureIds): MitosExposureInput {
    return exposure(ids, "time-planner", "mitos.planner.prioritize", request.profile, {
      energyLevel: request.energyLevel,
      availableMinutes: request.availableMinutes,
    });
  },
  buddyAnalyze(request: BuddyAnalyzeRequest, ids: ExposureIds): MitosExposureInput {
    return exposure(ids, "buddy", `mitos.buddy.${request.mode}`, request.profile, { buddyMode: request.mode });
  },
  frictionReport(request: FrictionReportRequest, ids: ExposureIds): MitosExposureInput {
    return exposure(ids, "accessibility-report", "mitos.buddy.friction-report", request.profile, {});
  },
};

export function defaultMitosSignalStrategy(feature: MitosFeature, profile: MitosProfile): Pick<MitosExposureInput, "strategyId" | "baselineStrategyId" | "strategyVersion"> {
  const prefix = feature === "todo-list" ? "mitos.todo" : feature === "general-feedback" ? "mitos.feedback" : `mitos.${feature}`;
  return {
    strategyId: profileVariant(prefix, profile),
    baselineStrategyId: baselineVariant(prefix),
    strategyVersion: "mitos-profile-v1",
  };
}
