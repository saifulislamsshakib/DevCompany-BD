import express from 'express';
import mongoose from 'mongoose';
import authRoutes from './authRoutes.js';
import companyRoutes from './companyRoutes.js';
import jobRoutes from './jobRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import monitoringRoutes from './monitoringRoutes.js';

const router = express.Router();

router.get('/health', (req, res) => {
  const dbReadyState = mongoose.connection.readyState;
  const dbStatusMap = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  res.status(200).json({
    status: 'ok',
    service: 'devcompany-bd-backend',
    database: dbStatusMap[dbReadyState] || 'unknown',
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/companies', companyRoutes);
router.use('/jobs', jobRoutes);
router.use('/notifications', notificationRoutes);
router.use('/monitoring', monitoringRoutes);

export default router;
