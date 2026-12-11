import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User, { serializeUser } from '../models/User.js';
import { getEnv } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { setAuthCookie, clearAuthCookie } from '../utils/cookies.js';
import { validateRegisterInput, validateLoginInput } from '../utils/validators.js';

const BCRYPT_ROUNDS = process.env.NODE_ENV === 'test' ? 6 : 12;

const signAuthToken = (userId) => {
  const { jwtSecret, jwtExpiresIn } = getEnv();
  if (!jwtSecret) {
    throw new AppError(500, 'Server authentication secret is not configured.');
  }
  return jwt.sign({ sub: userId.toString() }, jwtSecret, {
    expiresIn: jwtExpiresIn,
  });
};

export const register = async (req, res, next) => {
  try {
    const { isValid, errors, data } = validateRegisterInput(req.body);
    if (!isValid) {
      return next(new AppError(400, errors[0], { errors }));
    }

    const existingUser = await User.findOne({ email: data.email });
    if (existingUser) {
      return next(new AppError(409, 'An account with this email already exists.'));
    }

    const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
    const user = await User.create({
      name: data.name,
      email: data.email,
      passwordHash,
    });

    const token = signAuthToken(user._id);
    setAuthCookie(res, token);

    return res.status(201).json({
      message: 'Account created successfully.',
      user: serializeUser(user),
    });
  } catch (err) {
    return next(err);
  }
};

export const login = async (req, res, next) => {
  try {
    const { isValid, errors, data } = validateLoginInput(req.body);
    if (!isValid) {
      return next(new AppError(400, errors[0], { errors }));
    }

    const user = await User.findOne({ email: data.email }).select('+passwordHash');
    if (!user) {
      return next(new AppError(401, 'Invalid email or password.'));
    }

    const passwordMatches = await bcrypt.compare(data.password, user.passwordHash);
    if (!passwordMatches) {
      return next(new AppError(401, 'Invalid email or password.'));
    }

    const token = signAuthToken(user._id);
    setAuthCookie(res, token);

    return res.status(200).json({
      message: 'Logged in successfully.',
      user: serializeUser(user),
    });
  } catch (err) {
    return next(err);
  }
};

export const logout = (req, res) => {
  clearAuthCookie(res);
  return res.status(200).json({
    message: 'Logged out successfully.',
  });
};

export const getMe = (req, res) =>
  res.status(200).json({
    user: serializeUser(req.user),
  });
