import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const getEnv = () => {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isVercel = Boolean(process.env.VERCEL);
  const port = Number(process.env.PORT) || 5000;
  const mongodbUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/devcompany_bd';
  const jwtSecret =
    process.env.JWT_SECRET ||
    (nodeEnv === 'test' ? 'test-secret-only-for-automated-tests-32chars' : '');
  const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '7d';
  const rawClientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
  const clientOrigins = rawClientOrigin
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const clientOrigin = clientOrigins[0] || 'http://localhost:5173';

  const rawSameSite = (process.env.COOKIE_SAME_SITE || 'lax').trim().toLowerCase();
  const cookieSameSite = ['lax', 'strict', 'none'].includes(rawSameSite)
    ? rawSameSite
    : 'lax';
  const cookieSecure =
    process.env.COOKIE_SECURE === 'true' ||
    nodeEnv === 'production' ||
    isVercel ||
    cookieSameSite === 'none';

  const monitoringEnabled =
    process.env.MONITORING_ENABLED !== 'false' && nodeEnv !== 'test';
  const monitoringCron = process.env.MONITORING_CRON || '0 9 * * *';
  const monitoringTimezone = process.env.MONITORING_TIMEZONE || 'Asia/Dhaka';
  const monitoringConcurrency = Math.min(
    Math.max(Number(process.env.MONITORING_CONCURRENCY) || 3, 1),
    10
  );
  const monitoringRetries = Math.min(
    Math.max(Number(process.env.MONITORING_RETRIES) || 1, 0),
    3
  );
  const cronSecret = process.env.CRON_SECRET || '';
  const linkedinJobsFeedUrl = process.env.LINKEDIN_JOBS_FEED_URL || '';
  const linkedinApiToken = process.env.LINKEDIN_API_TOKEN || '';

  return {
    nodeEnv,
    isVercel,
    port,
    mongodbUri,
    jwtSecret,
    jwtExpiresIn,
    clientOrigin,
    clientOrigins,
    cookieSameSite,
    cookieSecure,
    monitoringEnabled,
    monitoringCron,
    monitoringTimezone,
    monitoringConcurrency,
    monitoringRetries,
    cronSecret,
    linkedinJobsFeedUrl,
    linkedinApiToken,
  };
};
