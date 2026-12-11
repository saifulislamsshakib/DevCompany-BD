import Company from '../models/Company.js';
import MonitoringLog from '../models/MonitoringLog.js';
import { getEnv } from '../config/env.js';
import { fetchWebsiteJobs } from '../adapters/websiteJobAdapter.js';
import { fetchLinkedInJobs } from '../adapters/linkedinJobAdapter.js';
import { saveNewJobsWithDeduplication } from './jobDeduplicationService.js';

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const SCHEDULE_TOLERANCE_MS = 15 * 60 * 1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const runAdapterWithRetries = async (adapterFn, retries = 1, retryDelayMs = 250) => {
  let attempt = 0;
  let lastResult = null;

  while (attempt <= retries) {
    lastResult = await adapterFn();
    if (lastResult.status !== 'failed') {
      return lastResult;
    }
    if (attempt < retries && retryDelayMs > 0) {
      await sleep(retryDelayMs * (attempt + 1));
    }
    attempt += 1;
  }

  return lastResult;
};

export const determineOverallStatus = (sourceResults = []) => {
  if (sourceResults.length === 0) return 'unavailable';

  const hasSuccess = sourceResults.some((r) => r.status === 'success');
  const hasFailed = sourceResults.some((r) => r.status === 'failed');

  if (hasSuccess && hasFailed) return 'partial';
  if (hasSuccess) return 'success';
  if (hasFailed) return 'failed';
  return 'unavailable';
};

export const monitorSingleCompany = async (
  company,
  {
    triggeredBy = 'scheduler',
    adapters = { website: fetchWebsiteJobs, linkedin: fetchLinkedInJobs },
    retries,
    retryDelayMs = 250,
  } = {}
) => {
  const env = getEnv();
  const maxRetries = retries ?? env.monitoringRetries;
  const startedAt = new Date();

  const configuredSources =
    Array.isArray(company.monitoringSources) && company.monitoringSources.length > 0
      ? company.monitoringSources
      : ['website', 'linkedin'];

  const sourceResults = [];
  const collectedRawJobs = [];

  for (const sourceName of configuredSources) {
    const adapterFn = adapters[sourceName];
    if (!adapterFn) continue;

    try {
      const result = await runAdapterWithRetries(
        () => adapterFn(company),
        maxRetries,
        retryDelayMs
      );
      const jobs = Array.isArray(result.jobs) ? result.jobs : [];
      collectedRawJobs.push(...jobs);
      sourceResults.push({
        source: sourceName,
        status: result.status || 'failed',
        jobsFound: jobs.length,
        newJobs: 0,
        message: String(result.message || '').slice(0, 500),
      });
    } catch (err) {
      sourceResults.push({
        source: sourceName,
        status: 'failed',
        jobsFound: 0,
        newJobs: 0,
        message: String(err?.message || 'Unexpected adapter error.').slice(0, 500),
      });
    }
  }

  let savedNewJobs = [];
  let dedupError = '';

  try {
    const dedupResult = await saveNewJobsWithDeduplication({
      userId: company.userId,
      company,
      rawJobs: collectedRawJobs,
    });
    savedNewJobs = dedupResult.newJobs;

    const newCountBySource = savedNewJobs.reduce((acc, job) => {
      acc[job.source] = (acc[job.source] || 0) + 1;
      return acc;
    }, {});

    sourceResults.forEach((sr) => {
      sr.newJobs = newCountBySource[sr.source] || 0;
    });
  } catch (err) {
    dedupError = err?.message || 'Failed while saving detected jobs.';
  }

  const completedAt = new Date();
  const overallStatus = dedupError
    ? 'failed'
    : determineOverallStatus(sourceResults);

  const errorParts = sourceResults
    .filter((r) => r.status === 'failed' && r.message)
    .map((r) => `${r.source}: ${r.message}`);
  if (dedupError) errorParts.push(dedupError);
  const errorMessage = errorParts.join(' | ').slice(0, 1000);

  company.lastMonitoredAt = completedAt;
  company.nextMonitoringAt = new Date(startedAt.getTime() + TWENTY_FOUR_HOURS_MS);
  company.lastMonitoringStatus = overallStatus;
  company.lastMonitoringError = errorMessage.slice(0, 500);

  const nextSourceStatuses = {
    website: {
      status: company.sourceStatuses?.website?.status || 'idle',
      message: company.sourceStatuses?.website?.message || '',
      lastCheckedAt: company.sourceStatuses?.website?.lastCheckedAt || null,
    },
    linkedin: {
      status: company.sourceStatuses?.linkedin?.status || 'idle',
      message: company.sourceStatuses?.linkedin?.message || '',
      lastCheckedAt: company.sourceStatuses?.linkedin?.lastCheckedAt || null,
    },
  };

  for (const sr of sourceResults) {
    if (sr.source === 'website' || sr.source === 'linkedin') {
      nextSourceStatuses[sr.source] = {
        status: sr.status,
        message: String(sr.message || '').slice(0, 500),
        lastCheckedAt: completedAt,
      };
    }
  }
  company.sourceStatuses = nextSourceStatuses;

  await company.save();

  const log = await MonitoringLog.create({
    companyId: company._id,
    userId: company.userId,
    source: configuredSources.length === 1 ? configuredSources[0] : 'all',
    triggeredBy,
    startedAt,
    completedAt,
    status: overallStatus,
    jobsFound: collectedRawJobs.length,
    newJobs: savedNewJobs.length,
    errorMessage,
    sourceResults,
  });

  return {
    company,
    log,
    jobsFound: collectedRawJobs.length,
    newJobs: savedNewJobs,
    sourceResults,
    status: overallStatus,
  };
};

export const runMonitoringCycle = async ({
  concurrency,
  triggeredBy = 'scheduler',
  adapters,
  retries,
  retryDelayMs = 250,
  now = new Date(),
} = {}) => {
  const env = getEnv();
  const workerCount = Math.max(1, concurrency ?? env.monitoringConcurrency);

  const dueCutoff =
    triggeredBy === 'scheduler'
      ? new Date(now.getTime() + SCHEDULE_TOLERANCE_MS)
      : now;

  const dueCompanies = await Company.find({
    monitoringEnabled: true,
    $or: [{ nextMonitoringAt: null }, { nextMonitoringAt: { $lte: dueCutoff } }],
  });

  if (dueCompanies.length === 0) {
    return { processed: 0, succeeded: 0, failed: 0, newJobsCount: 0 };
  }

  let cursor = 0;
  let processed = 0;
  let succeeded = 0;
  let failed = 0;
  let newJobsCount = 0;

  const runWorker = async () => {
    while (cursor < dueCompanies.length) {
      const idx = cursor;
      cursor += 1;
      const company = dueCompanies[idx];

      try {
        const outcome = await monitorSingleCompany(company, {
          triggeredBy,
          adapters,
          retries,
          retryDelayMs,
        });
        processed += 1;
        newJobsCount += outcome.newJobs.length;
        if (outcome.status === 'failed') {
          failed += 1;
        } else {
          succeeded += 1;
        }
      } catch {
        processed += 1;
        failed += 1;
      }
    }
  };

  const workers = Array.from(
    { length: Math.min(workerCount, dueCompanies.length) },
    () => runWorker()
  );
  await Promise.all(workers);

  return { processed, succeeded, failed, newJobsCount };
};
