import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getEnv } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import { createMonitoringScheduler } from './workers/monitoringScheduler.js';

export const startServer = async () => {
  const { port, mongodbUri, jwtSecret } = getEnv();

  if (!jwtSecret) {
    throw new Error('JWT_SECRET must be set in environment variables.');
  }

  await connectDB(mongodbUri);
  console.log('Connected to MongoDB.');

  const scheduler = createMonitoringScheduler();
  scheduler.start();

  const app = createApp();
  const server = app.listen(port, () => {
    console.log(`DevCompany BD backend listening on port ${port}`);
  });

  server.on('close', () => {
    scheduler.stop();
  });

  return server;
};

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
