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
safetyRoutes.get("/location/latest/:userId", (req, res, next) =>
  controller().latestLocation(req, res, next),
);

safetyRoutes.post("/location/request", (req, res, next) =>
  controller().requestLocation(req, res, next),
);
safetyRoutes.get("/location/request/:requestId", (req, res, next) =>
  controller().getLocationRequest(req, res, next),
);
safetyRoutes.post("/location/request/:requestId/fulfill", (req, res, next) =>
  controller().fulfillLocationRequest(req, res, next),
);
safetyRoutes.post("/location/request/fulfill", (req, res, next) =>
  controller().fulfillLocationRequest(req, res, next),
);
safetyRoutes.post("/location/request/:requestId/fail", (req, res, next) =>
  controller().failLocationRequest(req, res, next),
);
safetyRoutes.post("/location/request/:requestId/cancel", (req, res, next) =>
  controller().cancelLocationRequest(req, res, next),
);
safetyRoutes.post("/location/request/expire", (req, res, next) =>
  controller().expireLocationRequests(req, res, next),
);

safetyRoutes.post("/alerts", (req, res, next) =>
  controller().createAlert(req, res, next),
);
safetyRoutes.post("/alerts/:alertId/resolve", (req, res, next) =>
  controller().resolveAlert(req, res, next),
);
safetyRoutes.post("/alerts/:alertId/ack", (req, res, next) =>
  controller().acknowledgeAlert(req, res, next),
);
safetyRoutes.post("/alerts/:alertId/audio-started", (req, res, next) =>
  controller().audioStarted(req, res, next),
);
safetyRoutes.post("/alerts/:alertId/audio-ended", (req, res, next) =>
  controller().audioEnded(req, res, next),
);
safetyRoutes.post("/alerts/:alertId/audio-chunks", (req, res, next) =>
  controller().uploadAudioChunk(req, res, next),
);

safetyRoutes.post("/anomaly/evaluate", (req, res, next) =>
  controller().evaluateAnomaly(req, res, next),
);
safetyRoutes.post("/anomaly/train", (req, res, next) =>
  controller().trainAnomaly(req, res, next),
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
safetyRoutes.post("/audio/:alertId/ended", (req, res, next) =>
  controller().audioEnded(req, res, next),
);
safetyRoutes.post("/livekit/alert/:alertId/publisher-token", (req, res, next) =>
  controller().publisherToken(req, res, next),
);
safetyRoutes.post(
  "/livekit/alert/:alertId/subscriber-token",
  (req, res, next) => controller().subscriberToken(req, res, next),
);

export default safetyRoutes;
