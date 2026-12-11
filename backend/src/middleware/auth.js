import jwt from 'jsonwebtoken';
import { AUTH_COOKIE_NAME } from '../config/constants.js';
import { getEnv } from '../config/env.js';
import User from '../models/User.js';
import { AppError } from './errorHandler.js';

export const extractTokenFromRequest = (req) => {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (cookieToken) {
    return cookieToken;
  }

  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }

  return null;
};

export const requireAuth = async (req, res, next) => {
  try {
    const token = extractTokenFromRequest(req);
    if (!token) {
      return next(new AppError(401, 'Authentication required.'));
    }

    const { jwtSecret } = getEnv();
    if (!jwtSecret) {
      return next(new AppError(500, 'Server authentication is not configured.'));
    }

    let payload;
    try {
      payload = jwt.verify(token, jwtSecret);
    } catch {
      return next(new AppError(401, 'Session is invalid or has expired.'));
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      return next(new AppError(401, 'Session is no longer valid.'));
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
};
