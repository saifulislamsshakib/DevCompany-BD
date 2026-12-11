import express from 'express';
import {
  getMonitoringConfig,
  listMonitoringLogs,
  runScheduledMonitoringCron,
} from '../controllers/monitoringController.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

// Authenticated via CRON_SECRET Bearer token (used by Vercel Cron / external schedulers)
router.get('/cron', runScheduledMonitoringCron);
router.post('/cron', runScheduledMonitoringCron);

router.use(requireAuth);

router.get('/config', getMonitoringConfig);
router.get('/logs', listMonitoringLogs);

export default router;
