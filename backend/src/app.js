import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { getEnv } from "./config/env.js";
import { connectDB } from "./config/db.js";
import apiRoutes from "./routes/index.js";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler.js";

const buildCorsOriginChecker = (clientOrigins = []) => {
  const allowedOrigins = new Set(
    [...clientOrigins, "https://dev-company-bd-15rs.vercel.app"]
      .map((origin) => origin.trim().replace(/\/+$/, ""))
      .filter(Boolean),
  );

  const vercelHosts = [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ].filter(Boolean);

  for (const host of vercelHosts) {
    allowedOrigins.add(`https://${host}`);
  }

  return (origin, callback) => {
    const normalizedOrigin = origin ? origin.trim().replace(/\/+$/, "") : "";
    if (!normalizedOrigin || allowedOrigins.has(normalizedOrigin)) {
      return callback(null, true);
    }

    return callback(new Error(`CORS blocked origin: ${origin}`));
  };
};

export const createApp = () => {
  const app = express();
  const { clientOrigins } = getEnv();

  // Required on Vercel / reverse proxies so express-rate-limit reads X-Forwarded-For safely
  app.set("trust proxy", 1);

  const corsOptions = {
    origin: buildCorsOriginChecker(clientOrigins),
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  };

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(cors(corsOptions));
  app.options("*", cors(corsOptions));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.get("/", (req, res) => {
    res.status(200).json({
      status: "ok",
      service: "devcompany-bd-backend",
      health: "/api/health",
    });
  });

  // Ensure MongoDB is connected in serverless runtimes (e.g., Vercel)
  app.use("/api", async (req, res, next) => {
    if (process.env.NODE_ENV === "test") {
      return next();
    }

    const { mongodbUri, jwtSecret } = getEnv();

    if (req.path === "/health") {
      try {
        if (mongodbUri) {
          await connectDB(mongodbUri);
        }
      } catch {
        // Allow /api/health to report disconnected state
      }
      return next();
    }

    if (!jwtSecret) {
      return res.status(500).json({
        error: "Server authentication secret (JWT_SECRET) is not configured.",
      });
    }

    try {
      await connectDB(mongodbUri);
      return next();
    } catch (err) {
      console.error("[App] Database connection error:", err);
      return res.status(500).json({
        error: "Database connection failed.",
      });
    }
  });

  app.use("/api", apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};

const app = createApp();
export default app;
