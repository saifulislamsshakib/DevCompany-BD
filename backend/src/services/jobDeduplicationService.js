import { createHash } from 'node:crypto';
import * as cheerio from 'cheerio';
import Job from '../models/Job.js';
import Notification from '../models/Notification.js';

const TRACKING_QUERY_PARAMS = new Set([
  'fbclid',
  'gclid',
  'trk',
  'ref',
  'refid',
  'source',
  'mc_cid',
  'mc_eid',
]);

export const stripHtmlAndNormalize = (rawText, maxLength = 2500) => {
  if (!rawText || typeof rawText !== 'string') return '';
  const $ = cheerio.load(`<div>${rawText}</div>`);
  const text = $.text().replace(/\s+/g, ' ').trim();
  return text.slice(0, maxLength);
};

export const canonicalizeJobUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }

    parsed.hostname = parsed.hostname.toLowerCase();
    parsed.hash = '';

    for (const key of [...parsed.searchParams.keys()]) {
      const lower = key.toLowerCase();
      if (lower.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lower)) {
        parsed.searchParams.delete(key);
      }
    }

    parsed.searchParams.sort();
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }

    return parsed.toString();
  } catch {
    return '';
  }
};

export const parseValidDateOrNull = (value) => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const buildJobFingerprint = ({
  jobTitle,
  location = '',
  canonicalUrl = '',
  sourceJobId = '',
}) => {
  const cleanId = String(sourceJobId || '').trim().toLowerCase();
  const cleanUrl = String(canonicalUrl || '').trim().toLowerCase();
  const cleanTitle = String(jobTitle || '').trim().toLowerCase();
  const cleanLocation = String(location || '').trim().toLowerCase();

  const basis = cleanId
    ? `id:${cleanId}`
    : cleanUrl
      ? `url:${cleanUrl}`
      : `title:${cleanTitle}|loc:${cleanLocation}`;

  return createHash('sha256').update(basis).digest('hex');
};

export const buildCrossSourceKey = (jobTitle, location = '') =>
  `${String(jobTitle || '').trim().toLowerCase()}||${String(location || '').trim().toLowerCase()}`;

export const normalizeJobPayload = (rawJob, { userId, companyId, source }) => {
  const jobTitle = stripHtmlAndNormalize(rawJob?.jobTitle || rawJob?.title || '', 200);
  if (!jobTitle) return null;

  const rawOriginalUrl = typeof rawJob?.jobUrl === 'string'
    ? rawJob.jobUrl.trim()
    : typeof rawJob?.url === 'string'
      ? rawJob.url.trim()
      : '';
  const canonicalUrl = canonicalizeJobUrl(rawOriginalUrl);
  const jobUrl = canonicalUrl ? rawOriginalUrl.slice(0, 700) : '';
  const location = stripHtmlAndNormalize(rawJob?.location || '', 160);
  const employmentType = stripHtmlAndNormalize(rawJob?.employmentType || '', 80);
  const description = stripHtmlAndNormalize(rawJob?.description || '', 3000);
  const sourceJobId = stripHtmlAndNormalize(rawJob?.sourceJobId || rawJob?.id || '', 200);
  const publishedAt = parseValidDateOrNull(rawJob?.publishedAt || rawJob?.datePosted);

  const fingerprint = buildJobFingerprint({
    jobTitle,
    location,
    canonicalUrl,
    sourceJobId,
  });

  return {
    userId,
    companyId,
    jobTitle,
    jobUrl,
    canonicalUrl,
    description,
    source,
    location,
    employmentType,
    publishedAt,
    firstDetectedAt: new Date(),
    sourceJobId,
    fingerprint,
    status: 'active',
  };
};

export const saveNewJobsWithDeduplication = async ({
  userId,
  company,
  rawJobs = [],
}) => {
  if (!Array.isArray(rawJobs) || rawJobs.length === 0) {
    return { newJobs: [], duplicatesSkipped: 0 };
  }

  const existingJobs = await Job.find(
    { userId, companyId: company._id },
    'jobTitle location canonicalUrl source sourceJobId fingerprint'
  );

  const seenFingerprints = new Set(existingJobs.map((j) => j.fingerprint));
  const seenCanonicalUrls = new Set(
    existingJobs.map((j) => j.canonicalUrl).filter(Boolean)
  );
  const seenSourceIds = new Set(
    existingJobs
      .filter((j) => j.sourceJobId)
      .map((j) => `${j.source}:${j.sourceJobId.toLowerCase()}`)
  );
  const seenCrossSourceKeys = new Map();
  existingJobs.forEach((j) => {
    const key = buildCrossSourceKey(j.jobTitle, j.location);
    if (!seenCrossSourceKeys.has(key)) {
      seenCrossSourceKeys.set(key, new Set());
    }
    seenCrossSourceKeys.get(key).add(j.source);
  });

  const savedJobs = [];
  let duplicatesSkipped = 0;

  for (const raw of rawJobs) {
    const normalized = normalizeJobPayload(raw, {
      userId,
      companyId: company._id,
      source: raw.source,
    });
    if (!normalized) continue;

    const sourceIdKey = normalized.sourceJobId
      ? `${normalized.source}:${normalized.sourceJobId.toLowerCase()}`
      : '';
    const crossKey = buildCrossSourceKey(normalized.jobTitle, normalized.location);
    const existingSourcesForKey = seenCrossSourceKeys.get(crossKey);

    const hasCrossSourceMatch =
      existingSourcesForKey &&
      [...existingSourcesForKey].some((src) => src !== normalized.source);
    const hasSameSourceWithoutDistinguishingId =
      existingSourcesForKey &&
      existingSourcesForKey.has(normalized.source) &&
      !normalized.canonicalUrl &&
      !normalized.sourceJobId;

    const isDuplicate =
      seenFingerprints.has(normalized.fingerprint) ||
      (normalized.canonicalUrl && seenCanonicalUrls.has(normalized.canonicalUrl)) ||
      (sourceIdKey && seenSourceIds.has(sourceIdKey)) ||
      hasCrossSourceMatch ||
      hasSameSourceWithoutDistinguishingId;

    if (isDuplicate) {
      duplicatesSkipped += 1;
      continue;
    }

    try {
      const createdJob = await Job.create(normalized);
      savedJobs.push(createdJob);

      seenFingerprints.add(normalized.fingerprint);
      if (normalized.canonicalUrl) seenCanonicalUrls.add(normalized.canonicalUrl);
      if (sourceIdKey) seenSourceIds.add(sourceIdKey);
      if (!seenCrossSourceKeys.has(crossKey)) {
        seenCrossSourceKeys.set(crossKey, new Set());
      }
      seenCrossSourceKeys.get(crossKey).add(normalized.source);

      await Notification.create({
        userId,
        jobId: createdJob._id,
        companyId: company._id,
        title: `New Job at ${company.companyName}`,
        message: `${createdJob.jobTitle}${createdJob.location ? ` (${createdJob.location})` : ''} detected via ${createdJob.source}.`,
        jobUrl: createdJob.jobUrl,
        type: 'new_job',
        isRead: false,
      }).catch((notifErr) => {
        if (notifErr?.code !== 11000) {
          throw notifErr;
        }
      });
    } catch (err) {
      if (err?.code === 11000) {
        duplicatesSkipped += 1;
        continue;
      }
      throw err;
    }
  }

  return {
    newJobs: savedJobs,
    duplicatesSkipped,
  };
};
