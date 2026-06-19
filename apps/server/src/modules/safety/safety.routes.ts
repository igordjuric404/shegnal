import { Router } from "express";

import { getSafetyController } from "./safety.module";

const safetyRoutes = Router();
const controller = () => getSafetyController();

safetyRoutes.get("/state", (req, res, next) =>
  controller().getState(req, res, next),
);
safetyRoutes.post("/location", (req, res, next) =>
  controller().postLocation(req, res, next),
);
safetyRoutes.post("/location/request", (req, res, next) =>
  controller().requestLocation(req, res, next),
);
safetyRoutes.post("/location/request/fulfill", (req, res, next) =>
  controller().fulfillLocationRequest(req, res, next),
);
safetyRoutes.post("/alerts", (req, res, next) =>
  controller().createAlert(req, res, next),
);
safetyRoutes.post("/alerts/:alertId/resolve", (req, res, next) =>
  controller().resolveAlert(req, res, next),
);
safetyRoutes.post("/anomaly/evaluate", (req, res, next) =>
  controller().evaluateAnomaly(req, res, next),
);
safetyRoutes.post("/anomaly/seed-demo-route", (req, res, next) =>
  controller().seedRoute(req, res, next),
);
safetyRoutes.post("/mesh/ingest", (req, res, next) =>
  controller().ingestMesh(req, res, next),
);
safetyRoutes.post("/audio/:alertId/started", (req, res, next) =>
  controller().audioStarted(req, res, next),
);
safetyRoutes.post("/livekit/alert/:alertId/publisher-token", (req, res, next) =>
  controller().publisherToken(req, res, next),
);
safetyRoutes.post(
  "/livekit/alert/:alertId/subscriber-token",
  (req, res, next) => controller().subscriberToken(req, res, next),
);

export default safetyRoutes;
