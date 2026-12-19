import { Router, type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { HfaEngine, type RebuildRequest } from "./algorithm.js";
import type { HfaIdentity, MitosExposureInput, MitosFeature, MitosSignalInput, ReviewCheck, ReviewerIdentity } from "./contracts.js";
import { MitosHfaService } from "./service.js";

export interface MitosHfaRouterOptions {
  service: MitosHfaService;
  engine: HfaEngine;
  /** Resolve identity/consent from the existing Mitos session, never from request JSON. */
  resolveIdentity: (request: Request) => Promise<HfaIdentity> | HfaIdentity;
  /** Optional reviewer attached by the existing authenticated staff session. */
  resolveReviewer?: (request: Request) => Promise<ReviewerIdentity | null> | ReviewerIdentity | null;
  /** Must protect evaluation and rollout operations; no open default is supplied. */
  requireOperator: RequestHandler;
  operatorId: (request: Request) => string;
}

const candidateParam = (request: Request): string => {
  const value = request.params.candidateId;
  if (typeof value !== "string" || !value) throw new Error("Invalid candidateId");
  return value;
};
const strategyParam = (request: Request): string => {
  const value = request.params.strategyId;
  if (typeof value !== "string" || !value) throw new Error("Invalid strategyId");
  return value;
};

export function createMitosHfaRouter(options: MitosHfaRouterOptions): Router {
  const router = Router();
  const handle = (handler: (request: Request, response: Response) => Promise<void>) =>
    (request: Request, response: Response, next: NextFunction) => { handler(request, response).catch(next); };

  router.post("/exposures", handle(async (request, response) => {
    const identity = await options.resolveIdentity(request);
    const result = await options.service.recordExposure(request.body as MitosExposureInput, identity);
    response.status(result.status === "recorded" ? 201 : 202).json(result);
  }));

  router.post("/signals", handle(async (request, response) => {
    const identity = await options.resolveIdentity(request);
    const reviewer = await options.resolveReviewer?.(request) ?? undefined;
    const result = await options.service.recordSignal(request.body as MitosSignalInput, identity, { ...(reviewer ? { reviewer } : {}) });
    response.status(result.status === "recorded" ? 201 : 202).json(result);
  }));

  router.post("/adaptation/resolve", handle(async (request, response) => {
    const identity = await options.resolveIdentity(request);
    const adaptation = await options.service.resolveAdaptation(
      request.body?.profile,
      request.body?.feature as MitosFeature,
      identity,
      request.body?.context,
    );
    response.json({ adaptation, source: "reviewed_active_rules", profileOverrideRequired: false });
  }));

  router.post("/profile/erase", handle(async (request, response) => {
    const identity = await options.resolveIdentity(request);
    response.json(await options.service.forgetProfile(identity));
  }));

  router.post("/jobs/rebuild", options.requireOperator, handle(async (request, response) => {
    const result = await options.engine.rebuildAndEvaluate(request.body as RebuildRequest);
    response.status(201).json(result);
  }));

  router.post("/safety/strategies/:strategyId/resume", options.requireOperator, handle(async (request, response) => {
    const reviewer = await options.resolveReviewer?.(request);
    if (!reviewer) { response.status(403).json({ error: "Verified reviewer session required" }); return; }
    response.json(await options.engine.resumeStrategy(
      strategyParam(request), reviewer.reviewerId, request.body?.check as ReviewCheck,
    ));
  }));

  router.post("/candidates/:candidateId/approve", options.requireOperator, handle(async (request, response) => {
    const reviewer = await options.resolveReviewer?.(request);
    if (!reviewer) { response.status(403).json({ error: "Verified reviewer session required" }); return; }
    const result = await options.engine.approve(
      candidateParam(request), reviewer.reviewerId, request.body?.check as ReviewCheck,
    );
    response.json({ candidate: result });
  }));

  router.post("/candidates/:candidateId/shadow", options.requireOperator, handle(async (request, response) => {
    response.json({ candidate: await options.engine.startShadow(candidateParam(request), options.operatorId(request)) });
  }));

  router.post("/candidates/:candidateId/canary", options.requireOperator, handle(async (request, response) => {
    response.json({ candidate: await options.engine.startCanary(
      candidateParam(request), options.operatorId(request), request.body?.check as ReviewCheck, Number(request.body?.rolloutPercent),
    ) });
  }));

  router.post("/candidates/:candidateId/complete-canary", options.requireOperator, handle(async (request, response) => {
    response.json({ candidate: await options.engine.finishCanary(
      candidateParam(request), options.operatorId(request), request.body?.check as ReviewCheck,
    ) });
  }));

  router.post("/candidates/:candidateId/promote", options.requireOperator, handle(async (request, response) => {
    response.json({ candidate: await options.engine.promote(
      candidateParam(request), options.operatorId(request), request.body?.check as ReviewCheck, Number(request.body?.rolloutPercent),
    ) });
  }));

  router.post("/candidates/:candidateId/rollback", options.requireOperator, handle(async (request, response) => {
    response.json({ candidate: await options.engine.rollback(
      candidateParam(request), options.operatorId(request), String(request.body?.reason ?? "operator_rollback"),
    ) });
  }));
  return router;
}
