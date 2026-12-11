import { getEnv } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';

let cachedApp = null;

const getApp = () => {
  if (!cachedApp) {
    cachedApp = createApp();
  }
  return cachedApp;
};

export default async function handler(req, res) {
  try {
    const { mongodbUri, jwtSecret } = getEnv();

    if (!jwtSecret) {
      return res.status(500).json({
        error: 'Server authentication secret (JWT_SECRET) is not configured.',
      });
    }

    await connectDB(mongodbUri);
    const app = getApp();
    return app(req, res);
  } catch (err) {
    console.error('[VercelHandler] Initialization error:', err);
    return res.status(500).json({
      error: 'Database or server initialization failed.',
    });
  }
}
