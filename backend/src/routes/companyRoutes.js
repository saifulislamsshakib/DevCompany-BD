import express from 'express';
import {
  createCompany,
  deleteCompany,
  exportCompanies,
  extractCompanyPreview,
  getCategories,
  getCompanyById,
  listCompanies,
  toggleFavorite,
  updateCheckStatus,
  updateCompany,
} from '../controllers/companyController.js';
import {
  runCompanyMonitoringNow,
  updateCompanyMonitoring,
} from '../controllers/monitoringController.js';
import { requireAuth } from '../middleware/auth.js';
import {
  extractRateLimiter,
  manualMonitorRateLimiter,
} from '../middleware/rateLimiters.js';

const router = express.Router();

router.use(requireAuth);

router.get('/categories', getCategories);
router.get('/export', exportCompanies);
router.post('/extract', extractRateLimiter, extractCompanyPreview);
router.get('/', listCompanies);
router.post('/', createCompany);
router.get('/:id', getCompanyById);
router.patch('/:id', updateCompany);
router.put('/:id', updateCompany);
router.patch('/:id/favorite', toggleFavorite);
router.patch('/:id/check', updateCheckStatus);
router.patch('/:id/monitoring', updateCompanyMonitoring);
router.post('/:id/monitor', manualMonitorRateLimiter, runCompanyMonitoringNow);
router.delete('/:id', deleteCompany);

export default router;
