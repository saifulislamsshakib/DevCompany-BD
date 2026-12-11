import express from 'express';
import {
  deleteJob,
  getJobById,
  listJobs,
  updateJobStatus,
} from '../controllers/jobController.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAuth);

router.get('/', listJobs);
router.get('/:id', getJobById);
router.patch('/:id', updateJobStatus);
router.delete('/:id', deleteJob);

export default router;
