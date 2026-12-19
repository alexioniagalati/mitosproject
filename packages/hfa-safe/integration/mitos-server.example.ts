/**
 * Mitos host integration example.
 * Copy into the Mitos backend and supply its REAL session, operator and route handlers.
 * The seven existing AI handlers remain authoritative; this file only wraps them.
 */
import { randomUUID } from "node:crypto";
import type { Express, Request, RequestHandler, Response, NextFunction } from "express";
import type { Pool } from "pg";
import {
  AesGcmTextCipher,
  HfaEngine,
  MitosHfaService,
  MitosStrategyAdapters,
  parseMitosProfile,
  type ExposureIds,
  type FeedbackAnnotator,
  type HfaIdentity,
  type MitosContext,
  type MitosExposureInput,
  type MitosFeature,
  type ReviewerIdentity,
  type TextCipher,
} from "@mitosteam/hfa-safe";
import { createMitosHfaRouter } from "@mitosteam/hfa-safe/express";
import { PostgresHfaStore } from "@mitosteam/hfa-safe/postgres";

type AdapterKind = keyof typeof MitosStrategyAdapters;
type ExistingMitosHandlers = Record<AdapterKind, RequestHandler>;

export interface DeployedMitosStrategy {
  /** The actual deployed prompt/generation version, not a package-invented backend version. */
  strategyVersion: string;
  /** The actual control strategy used by the corresponding Mitos route. */
  baselineStrategyId: string;
}

export interface MitosHostIntegration {
  pool: Pool;
  resolveIdentity: (request: Request) => Promise<HfaIdentity>;
  resolveReviewer: (request: Request) => Promise<ReviewerIdentity | null>;
  requireOperator: RequestHandler;
  operatorId: (request: Request) => string;
  strategies: Record<AdapterKind, DeployedMitosStrategy>;
  handlers: ExistingMitosHandlers;
  feedbackAnnotator?: FeedbackAnnotator;
}

export function installMitosHfa(app: Express, host: MitosHostIntegration) {
  const store = new PostgresHfaStore(host.pool);
  const textCipher: TextCipher | undefined = process.env.HFA_TEXT_KEY_BASE64
    ? new AesGcmTextCipher(process.env.HFA_TEXT_KEY_BASE64)
    : undefined;
  const service = new MitosHfaService(store, {
    ...(host.feedbackAnnotator ? { annotator: host.feedbackAnnotator } : {}),
    ...(textCipher ? { textCipher } : {}),
  });
  const engine = new HfaEngine(store);

  const instrument = (
    kind: AdapterKind,
    feature: MitosFeature,
    contextFor: (body: any) => MitosContext,
    exposureFor: (body: any, ids: ExposureIds) => MitosExposureInput,
  ): RequestHandler => async (request: Request, response: Response, next: NextFunction) => {
    try {
      const identity = await host.resolveIdentity(request);
      const requestedProfile = parseMitosProfile(request.body?.profile);
      const context = contextFor(request.body ?? {});
      const adaptation = await service.resolveAdaptation(requestedProfile, feature, identity, context);
      const servedProfile = { ...requestedProfile, ...adaptation };
      const deployed = host.strategies[kind];
      const ids: ExposureIds = {
        exposureId: randomUUID(),
        sessionId: randomUUID(),
        occurredAt: new Date().toISOString(),
        servedProfile,
        strategyVersion: deployed.strategyVersion,
        baselineStrategyId: deployed.baselineStrategyId,
      };

      // Only allowlisted generation settings/context enter HFA. The original body is not persisted.
      await service.recordExposure(exposureFor(request.body ?? {}, ids), identity);
      response.setHeader("x-mitos-exposure-id", ids.exposureId);
      response.setHeader("x-mitos-session-id", ids.sessionId);

      // The existing Mitos handler receives the effective profile actually served.
      request.body = { ...request.body, profile: servedProfile };
      next();
    } catch (error) {
      next(error);
    }
  };

  app.post("/api/start-task", instrument(
    "startTask", "task-guide",
    (body) => ({ energyLevel: body.energyLevel }),
    (body, ids) => MitosStrategyAdapters.startTask({
      description: body.description, imageBase64: body.imageBase64, imageMimeType: body.imageMimeType,
      energyLevel: body.energyLevel, profile: body.profile,
    }, ids),
  ), host.handlers.startTask);

  app.post("/api/break-down-step", instrument(
    "breakDownStep", "task-guide", () => ({}),
    (body, ids) => MitosStrategyAdapters.breakDownStep({
      stepTitle: body.stepTitle, stepInstruction: body.stepInstruction, context: body.context, profile: body.profile,
    }, ids),
  ), host.handlers.breakDownStep);

  app.post("/api/adaptive-cards", instrument(
    "adaptiveCards", "study-help", (body) => ({ studyMode: body.studyMode }),
    (body, ids) => MitosStrategyAdapters.adaptiveCards({
      text: body.text, fileBase64: body.fileBase64, fileMimeType: body.fileMimeType,
      studyMode: body.studyMode, profile: body.profile,
    }, ids),
  ), host.handlers.adaptiveCards);

  app.post("/api/simplify-card", instrument(
    "simplifyCard", "study-help", () => ({}),
    (body, ids) => MitosStrategyAdapters.simplifyCard({ card: body.card, mode: body.mode, profile: body.profile }, ids),
  ), host.handlers.simplifyCard);

  app.post("/api/prioritize", instrument(
    "prioritize", "time-planner",
    (body) => ({ energyLevel: body.energyLevel, availableMinutes: body.availableMinutes }),
    (body, ids) => MitosStrategyAdapters.prioritize({
      brainDump: body.brainDump, energyLevel: body.energyLevel, availableMinutes: body.availableMinutes,
      completedTitles: body.completedTitles, skippedTitles: body.skippedTitles, profile: body.profile,
    }, ids),
  ), host.handlers.prioritize);

  app.post("/api/buddy/analyze", instrument(
    "buddyAnalyze", "buddy", (body) => ({ buddyMode: body.mode }),
    (body, ids) => MitosStrategyAdapters.buddyAnalyze({
      message: body.message, history: body.history, screenBase64: body.screenBase64,
      screenMimeType: body.screenMimeType, mode: body.mode, inspectedColor: body.inspectedColor,
      appContext: body.appContext, profile: body.profile,
    }, ids),
  ), host.handlers.buddyAnalyze);

  app.post("/api/buddy/friction-report", instrument(
    "frictionReport", "accessibility-report", () => ({}),
    (body, ids) => MitosStrategyAdapters.frictionReport({
      serviceName: body.serviceName, pageUrl: body.pageUrl, barrierDescription: body.barrierDescription,
      screenBase64: body.screenBase64, screenMimeType: body.screenMimeType, profile: body.profile,
    }, ids),
  ), host.handlers.frictionReport);

  app.use("/api/hfa/v1", createMitosHfaRouter({
    service,
    engine,
    resolveIdentity: host.resolveIdentity,
    resolveReviewer: host.resolveReviewer,
    requireOperator: host.requireOperator,
    operatorId: host.operatorId,
  }));

  return { service, engine, store };
}
