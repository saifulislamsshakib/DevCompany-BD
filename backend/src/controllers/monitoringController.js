import crypto from 'node:crypto';
import Company from '../models/Company.js';
import MonitoringLog from '../models/MonitoringLog.js';
import { MONITORING_SOURCES } from '../config/constants.js';
import { getEnv } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  isValidObjectId,
  normalizeHttpUrl,
  parsePagination,
  serializeCompany,
} from '../utils/companyHelpers.js';
import { monitorSingleCompany, runMonitoringCycle } from '../services/monitoringService.js';
import { serializeJob } from './jobController.js';

export const serializeMonitoringLog = (log, companyMap = new Map()) => {
  const companyId = log.companyId ? log.companyId.toString() : '';
  const companyInfo = companyMap.get(companyId);

  return {
    id: log._id.toString(),
    companyId,
    companyName: companyInfo?.companyName || '',
    userId: log.userId.toString(),
    source: log.source,
    triggeredBy: log.triggeredBy,
    startedAt: log.startedAt,
    completedAt: log.completedAt,
    status: log.status,
    jobsFound: log.jobsFound || 0,
    newJobs: log.newJobs || 0,
    errorMessage: log.errorMessage || '',
    sourceResults: Array.isArray(log.sourceResults) ? log.sourceResults : [],
    createdAt: log.createdAt,
  };
};

export const getMonitoringConfig = (req, res) => {
  const {
    isVercel,
    monitoringEnabled,
    monitoringCron,
    monitoringTimezone,
    linkedinJobsFeedUrl,
  } = getEnv();

  return res.status(200).json({
    monitoringEnabled,
    cron: monitoringCron,
    timezone: monitoringTimezone,
    schedulerMode: isVercel ? 'vercel-cron' : 'node-cron',
    linkedinConfigured: Boolean(linkedinJobsFeedUrl),
  });
};

let isCronRunning = false;

const timingSafeMatches = (actual, expected) => {
  const actualBuf = Buffer.from(String(actual || ''), 'utf8');
  const expectedBuf = Buffer.from(String(expected || ''), 'utf8');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
};

export const runScheduledMonitoringCron = async (req, res, next) => {
  try {
    const { cronSecret, monitoringEnabled } = getEnv();
    if (!cronSecret) {
      return next(new AppError(503, 'CRON_SECRET is not configured on the server.'));
    }

    const authHeader = req.headers.authorization || '';
    if (!timingSafeMatches(authHeader, `Bearer ${cronSecret}`)) {
      return next(new AppError(401, 'Unauthorized cron invocation.'));
    }

    if (!monitoringEnabled) {
      return res.status(200).json({
        skipped: true,
        reason: 'Monitoring is disabled via MONITORING_ENABLED.',
      });
    }

    if (isCronRunning) {
      return res.status(200).json({
        skipped: true,
        reason: 'A monitoring cycle is already running.',
      });
    }

    isCronRunning = true;
    try {
      const summary = await runMonitoringCycle({ triggeredBy: 'scheduler' });
      return res.status(200).json({
        skipped: false,
        summary,
      });
    } finally {
      isCronRunning = false;
    }
  } catch (err) {
    return next(err);
  }
};

export const updateCompanyMonitoring = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return next(new AppError(400, 'Invalid company ID.'));
    }

    const company = await Company.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!company) {
      return next(new AppError(404, 'Company not found.'));
    }

    const { monitoringEnabled, monitoringSources, careerPageUrl } = req.body || {};

    if (careerPageUrl !== undefined) {
      const normalized = normalizeHttpUrl(careerPageUrl);
      if (!normalized.valid) {
        return next(new AppError(400, 'Career page URL must be a valid http or https URL.'));
      }
      if (normalized.value.length > 500) {
        return next(new AppError(400, 'Career page URL cannot exceed 500 characters.'));
      }
      company.careerPageUrl = normalized.value;
    }

    if (monitoringSources !== undefined) {
      if (!Array.isArray(monitoringSources)) {
        return next(new AppError(400, 'monitoringSources must be an array.'));
      }
      const unique = [...new Set(monitoringSources)];
      if (!unique.every((s) => MONITORING_SOURCES.includes(s))) {
        return next(
          new AppError(400, `monitoringSources must only contain: ${MONITORING_SOURCES.join(', ')}.`)
        );
      }
      company.monitoringSources = unique;
    }

    if (monitoringEnabled !== undefined) {
      if (typeof monitoringEnabled !== 'boolean') {
        return next(new AppError(400, 'monitoringEnabled must be a boolean.'));
      }
      company.monitoringEnabled = monitoringEnabled;
      if (monitoringEnabled && !company.nextMonitoringAt) {
        company.nextMonitoringAt = new Date();
      }
    } else if (
      careerPageUrl === undefined &&
      monitoringSources === undefined
    ) {
      company.monitoringEnabled = !company.monitoringEnabled;
      if (company.monitoringEnabled && !company.nextMonitoringAt) {
        company.nextMonitoringAt = new Date();
      }
    }

    await company.save();

    return res.status(200).json({
      message: company.monitoringEnabled
        ? 'Automated job monitoring enabled.'
        : 'Automated job monitoring paused.',
      company: serializeCompany(company),
    });
  } catch (err) {
    return next(err);
  }
};

export const runCompanyMonitoringNow = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return next(new AppError(400, 'Invalid company ID.'));
    }

    const company = await Company.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!company) {
      return next(new AppError(404, 'Company not found.'));
    }

    const result = await monitorSingleCompany(company, {
      triggeredBy: 'manual',
    });

    const companyMap = new Map([
      [company._id.toString(), { companyName: company.companyName }],
    ]);

    return res.status(200).json({
      message:
        result.newJobs.length > 0
          ? `Found ${result.newJobs.length} new job(s).`
          : 'Monitoring check completed.',
      company: serializeCompany(result.company),
      log: serializeMonitoringLog(result.log, companyMap),
      newJobs: result.newJobs.map((j) => serializeJob(j, companyMap)),
      jobsFound: result.jobsFound,
      sourceResults: result.sourceResults,
      status: result.status,
    });
  } catch (err) {
    return next(err);
  }
};

export const listMonitoringLogs = async (req, res, next) => {
  try {
    const filter = { userId: req.user._id };
    const { companyId, status } = req.query;

    if (typeof companyId === 'string' && companyId.trim()) {
      if (!isValidObjectId(companyId.trim())) {
        return next(new AppError(400, 'Invalid company ID filter.'));
      }
      filter.companyId = companyId.trim();
    }

    if (typeof status === 'string' && status.trim()) {
      filter.status = status.trim();
    }

    const { page, limit, skip } = parsePagination(req.query);

    const [logs, total, userCompanies] = await Promise.all([
      MonitoringLog.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit),
      MonitoringLog.countDocuments(filter),
      Company.find({ userId: req.user._id }, 'companyName'),
    ]);

    const companyMap = new Map(
      userCompanies.map((c) => [c._id.toString(), { companyName: c.companyName }])
    );

    return res.status(200).json({
      logs: logs.map((l) => serializeMonitoringLog(l, companyMap)),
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
