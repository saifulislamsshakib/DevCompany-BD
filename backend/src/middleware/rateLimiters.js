import rateLimit from 'express-rate-limit';

export const createAuthRateLimiter = ({ windowMs = 15 * 60 * 1000, max = 10, message } = {}) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test' && process.env.ENABLE_RATE_LIMIT_IN_TEST !== 'true',
    message: {
      error: message || 'Too many authentication attempts. Please try again later.',
    },
  });

export const loginRateLimiter = createAuthRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many login attempts. Please wait 15 minutes and try again.',
});

export const registerRateLimiter = createAuthRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 20,
  message: 'Too many registration attempts from this IP. Please try again later.',
});

export const extractRateLimiter = createAuthRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many URL extraction requests. Please wait a few minutes and try again.',
});

export const manualMonitorRateLimiter = createAuthRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Manual monitoring rate limit reached. Please wait before running more checks.',
});
