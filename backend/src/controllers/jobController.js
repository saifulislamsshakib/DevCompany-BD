import Job from '../models/Job.js';
import Company from '../models/Company.js';
import { JOB_STATUSES, MONITORING_SOURCES } from '../config/constants.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  escapeRegex,
  isValidObjectId,
  parsePagination,
} from '../utils/companyHelpers.js';

export const serializeJob = (job, companyMap = new Map()) => {
  const companyId = job.companyId ? job.companyId.toString() : '';
  const companyInfo = companyMap.get(companyId);

  return {
    id: job._id.toString(),
    userId: job.userId.toString(),
    companyId,
    companyName: companyInfo?.companyName || job.companyName || '',
    jobTitle: job.jobTitle,
    jobUrl: job.jobUrl || '',
    canonicalUrl: job.canonicalUrl || '',
    description: job.description || '',
    source: job.source,
    location: job.location || '',
    employmentType: job.employmentType || '',
    publishedAt: job.publishedAt || null,
    firstDetectedAt: job.firstDetectedAt || job.createdAt,
    sourceJobId: job.sourceJobId || '',
    status: job.status || 'active',
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  };
};

export const listJobs = async (req, res, next) => {
  try {
    const filter = { userId: req.user._id };
    const { q, companyId, source, status, sortBy, sortOrder } = req.query;

    if (typeof q === 'string' && q.trim()) {
      const regex = { $regex: escapeRegex(q.trim()), $options: 'i' };
      filter.$or = [{ jobTitle: regex }, { location: regex }];
    }

    if (typeof companyId === 'string' && companyId.trim()) {
      if (!isValidObjectId(companyId.trim())) {
        return next(new AppError(400, 'Invalid company ID filter.'));
      }
      filter.companyId = companyId.trim();
    }

    if (typeof source === 'string' && MONITORING_SOURCES.includes(source.trim())) {
      filter.source = source.trim();
    }

    if (typeof status === 'string' && JOB_STATUSES.includes(status.trim())) {
      filter.status = status.trim();
    }

    const allowedSortFields = ['firstDetectedAt', 'publishedAt', 'jobTitle'];
    const sortField = allowedSortFields.includes(sortBy) ? sortBy : 'firstDetectedAt';
    const dir = sortOrder === 'asc' ? 1 : sortOrder === 'desc' ? -1 : sortField === 'jobTitle' ? 1 : -1;
    const sort = { [sortField]: dir, _id: -1 };

    const { page, limit, skip } = parsePagination(req.query);

    const [jobs, total, userCompanies] = await Promise.all([
      Job.find(filter).sort(sort).skip(skip).limit(limit),
      Job.countDocuments(filter),
      Company.find({ userId: req.user._id }, 'companyName'),
    ]);

    const companyMap = new Map(
      userCompanies.map((c) => [c._id.toString(), { companyName: c.companyName }])
    );

    return res.status(200).json({
      jobs: jobs.map((job) => serializeJob(job, companyMap)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return next(err);
  }
};

export const getJobById = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return next(new AppError(400, 'Invalid job ID.'));
    }

    const job = await Job.findOne({ _id: req.params.id, userId: req.user._id });
    if (!job) {
      return next(new AppError(404, 'Job not found.'));
    }

    const company = await Company.findOne(
      { _id: job.companyId, userId: req.user._id },
      'companyName'
    );
    const companyMap = company
      ? new Map([[company._id.toString(), { companyName: company.companyName }]])
      : new Map();

    return res.status(200).json({
      job: serializeJob(job, companyMap),
    });
  } catch (err) {
    return next(err);
  }
};

export const updateJobStatus = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return next(new AppError(400, 'Invalid job ID.'));
    }

    const { status } = req.body || {};
    if (!JOB_STATUSES.includes(status)) {
      return next(new AppError(400, `Status must be one of: ${JOB_STATUSES.join(', ')}.`));
    }

    const job = await Job.findOne({ _id: req.params.id, userId: req.user._id });
    if (!job) {
      return next(new AppError(404, 'Job not found.'));
    }

    job.status = status;
    await job.save();

    return res.status(200).json({
      message: `Job marked as ${status}.`,
      job: serializeJob(job),
    });
  } catch (err) {
    return next(err);
  }
};

export const deleteJob = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return next(new AppError(400, 'Invalid job ID.'));
    }

    const job = await Job.findOne({ _id: req.params.id, userId: req.user._id });
    if (!job) {
      return next(new AppError(404, 'Job not found.'));
    }

    await job.deleteOne();

    return res.status(200).json({
      message: 'Job deleted.',
      deletedId: job._id.toString(),
    });
  } catch (err) {
    return next(err);
  }
};
