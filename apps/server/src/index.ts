import cookieParser from "cookie-parser";
import cors from "cors";
import "dotenv/config";
import express, { Request, Response } from "express";
import { createServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { authenticateJWT } from "./common/strategies/jwt.strategy";
import { config } from "./configs/app.config";
import { HTTPSTATUS } from "./configs/http.config";
import connectDatabase from "./database/database";
import { errorHandler } from "./middlewares/errorHandler";
import passport from "./middlewares/passport";
import { globalRateLimiter } from "./middlewares/rateLimiter";
import { initializeLocationModules } from "./modules/location.module";
import { initializeSafetyModules } from "./modules/safety/safety.module";
import authRoutes from "./routes/auth.route";
import deviceRoutes from "./routes/device.route";
import feedbackRoutes from "./routes/feedback.route";
import locationRoutes from "./routes/location.route";
import mfaRoutes from "./routes/mfa.route";
import sessionRoutes from "./routes/session.route";
import userRoutes from "./routes/user.route";
import safetyRoutes from "./modules/safety/safety.routes";

const BASE_PATH = config.BASE_PATH;
const app = express();
const server = createServer(app);

const localAppOrigins = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:3001",
  "http://127.0.0.1:3001",
  "http://localhost:8081",
  "http://127.0.0.1:8081",
];

function validOrigin(value: string) {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

const configuredOrigins = config.APP_ORIGIN.split(",")
  .map((origin) => validOrigin(origin.trim()))
  .filter((origin): origin is string => Boolean(origin));
const allowedOrigins = [
  ...new Set([
    ...configuredOrigins,
    ...(config.NODE_ENV === "production" ? [] : localAppOrigins),
  ]),
];
const corsOrigin = (
  origin: string | undefined,
  callback: (error: Error | null, allow?: boolean) => void,
) => {
  if (!origin || allowedOrigins.includes(origin)) {
    callback(null, true);
    return;
  }
  callback(new Error(`CORS origin not allowed: ${origin}`), false);
};

const io = new SocketIOServer(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  },
  // Connection timeout settings
  pingTimeout: 60000,
  pingInterval: 25000,
  // Transport methods
  transports: ["websocket", "polling"],
});

initializeLocationModules(io);
initializeSafetyModules(io);

app.use(
  express.json({
    limit: "4mb",
  }),
);
app.use(express.urlencoded({ extended: true }));
app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
  }),
);
app.use(cookieParser());
app.use(passport.initialize());
app.use(globalRateLimiter);

app.get("/", (_req: Request, res: Response): void => {
  res.status(HTTPSTATUS.OK).json({
    message: "Hello World!",
  });
});

app.get("/health", (_req: Request, res: Response): void => {
  res.status(HTTPSTATUS.OK).send("OK");
});

app.use(`${BASE_PATH}/auth`, authRoutes);
app.use(`${BASE_PATH}/session`, authenticateJWT, sessionRoutes);
app.use(`${BASE_PATH}/mfa`, mfaRoutes);
app.use(`${BASE_PATH}/user`, userRoutes);
app.use(`${BASE_PATH}/device`, deviceRoutes);
app.use(`${BASE_PATH}/location`, locationRoutes);
app.use(`${BASE_PATH}/feedback`, feedbackRoutes);
app.use(`${BASE_PATH}/safety`, safetyRoutes);

app.use(errorHandler);

// Socket.IO connection monitoring
io.engine.on("connection_error", (err) => {
  console.log("Socket.IO connection error:", err.req);
  console.log("Error code:", err.code);
  console.log("Error message:", err.message);
  console.log("Error context:", err.context);
});

const startServer = async () => {
  try {
    await connectDatabase();

    const PORT = Number(config.SERVER_PORT) || 5002;

    server.listen(PORT, "0.0.0.0", () => {
      console.log(`🚀 Server listening on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

startServer();
