import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { getEnv } from './config/env.js';
import apiRoutes from './routes/index.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

const buildCorsOriginChecker = (clientOrigins = []) => {
  const allowedOrigins = new Set(clientOrigins);
  const vercelHosts = [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ].filter(Boolean);

  for (const host of vercelHosts) {
    allowedOrigins.add(`https://${host}`);
  }

  return (origin, callback) => {
    if (!origin || allowedOrigins.has(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  };
};

export const createApp = () => {
  const app = express();
  const { clientOrigins } = getEnv();

  // Required on Vercel / reverse proxies so express-rate-limit reads X-Forwarded-For safely
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: buildCorsOriginChecker(clientOrigins),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.use('/api', apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
