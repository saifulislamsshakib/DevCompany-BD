import mongoose from 'mongoose';
import {
  COMPANY_CATEGORIES,
  DEFAULT_LIMIT,
  DEFAULT_PAGE,
  MAX_LIMIT,
  MONITORING_SOURCES,
} from '../config/constants.js';

export const escapeRegex = (value) =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

export const normalizeHttpUrl = (rawUrl) => {
  if (typeof rawUrl !== 'string') {
    return { valid: false, value: '' };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: true, value: '' };
  }

  const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, value: '' };
    }
    return { valid: true, value: parsed.toString() };
  } catch {
    return { valid: false, value: '' };
  }
};

export const extractHostname = (urlStr) => {
  if (!urlStr) return null;
  try {
    const parsed = new URL(urlStr);
    return parsed.hostname.toLowerCase().replace(/^www\./, '') || null;
  } catch {
    return null;
  }
};

export const extractLinkedInSlug = (urlStr) => {
  if (!urlStr) return null;
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host !== 'linkedin.com' && !host.endsWith('.linkedin.com')) {
      return null;
    }
    const match = parsed.pathname.match(/^\/company\/([^/?#]+)/i);
    return match ? decodeURIComponent(match[1]).toLowerCase() : null;
  } catch {
    return null;
  }
};

export const validateCompanyPayload = (body = {}, { partial = false } = {}) => {
  const errors = [];
  const data = {};

  if (!partial || body.companyName !== undefined) {
    const name = typeof body.companyName === 'string' ? body.companyName.trim() : '';
    if (!name) {
      errors.push('Company name is required.');
    } else if (name.length > 160) {
      errors.push('Company name cannot exceed 160 characters.');
    } else {
      data.companyName = name;
    }
  }

  if (body.website !== undefined) {
    const normalized = normalizeHttpUrl(body.website);
    if (!normalized.valid) {
      errors.push('Website must be a valid http or https URL.');
    } else if (normalized.value.length > 500) {
      errors.push('Website URL cannot exceed 500 characters.');
    } else {
      data.website = normalized.value;
    }
  }

  if (body.careerPageUrl !== undefined) {
    const normalized = normalizeHttpUrl(body.careerPageUrl);
    if (!normalized.valid) {
      errors.push('Career page URL must be a valid http or https URL.');
    } else if (normalized.value.length > 500) {
      errors.push('Career page URL cannot exceed 500 characters.');
    } else {
      data.careerPageUrl = normalized.value;
    }
  }

  if (body.linkedinUrl !== undefined) {
    const normalized = normalizeHttpUrl(body.linkedinUrl);
    if (!normalized.valid) {
      errors.push('LinkedIn URL must be a valid http or https URL.');
    } else if (normalized.value.length > 500) {
      errors.push('LinkedIn URL cannot exceed 500 characters.');
    } else if (normalized.value && !extractLinkedInSlug(normalized.value)) {
      errors.push('LinkedIn URL must be a valid LinkedIn company page URL (e.g., https://www.linkedin.com/company/example/).');
    } else {
      data.linkedinUrl = normalized.value;
    }
  }

  if (body.category !== undefined) {
    if (!COMPANY_CATEGORIES.includes(body.category)) {
      errors.push(`Category must be one of: ${COMPANY_CATEGORIES.join(', ')}.`);
    } else {
      data.category = body.category;
    }
  }

  if (body.location !== undefined) {
    if (typeof body.location !== 'string') {
      errors.push('Location must be a string.');
    } else if (body.location.trim().length > 120) {
      errors.push('Location cannot exceed 120 characters.');
    } else {
      data.location = body.location.trim();
    }
  }

  if (body.isFavorite !== undefined) {
    if (typeof body.isFavorite !== 'boolean') {
      errors.push('isFavorite must be a boolean.');
    } else {
      data.isFavorite = body.isFavorite;
    }
  }

  if (body.lastCheckedAt !== undefined) {
    if (body.lastCheckedAt === null || body.lastCheckedAt === '') {
      data.lastCheckedAt = null;
    } else {
      const parsedDate = new Date(body.lastCheckedAt);
      if (Number.isNaN(parsedDate.getTime())) {
        errors.push('lastCheckedAt must be a valid date or null.');
      } else {
        data.lastCheckedAt = parsedDate;
      }
    }
  }

  if (body.notes !== undefined) {
    if (typeof body.notes !== 'string') {
      errors.push('Notes must be a string.');
    } else if (body.notes.trim().length > 2000) {
      errors.push('Notes cannot exceed 2000 characters.');
    } else {
      data.notes = body.notes.trim();
    }
  }

  if (body.monitoringEnabled !== undefined) {
    if (typeof body.monitoringEnabled !== 'boolean') {
      errors.push('monitoringEnabled must be a boolean.');
    } else {
      data.monitoringEnabled = body.monitoringEnabled;
    }
  }

  if (body.monitoringSources !== undefined) {
    if (!Array.isArray(body.monitoringSources)) {
      errors.push('monitoringSources must be an array.');
    } else {
      const uniqueSources = [...new Set(body.monitoringSources)];
      const allValid = uniqueSources.every((s) => MONITORING_SOURCES.includes(s));
      if (!allValid) {
        errors.push(`monitoringSources must only contain: ${MONITORING_SOURCES.join(', ')}.`);
      } else {
        data.monitoringSources = uniqueSources;
      }
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    data,
  };
};

const normalizeSourceStatus = (entry) => ({
  status: entry?.status || 'idle',
  message: entry?.message || '',
  lastCheckedAt: entry?.lastCheckedAt || null,
});

export const serializeCompany = (company) => ({
  id: company._id.toString(),
  userId: company.userId.toString(),
  companyName: company.companyName,
  website: company.website || '',
  careerPageUrl: company.careerPageUrl || '',
  linkedinUrl: company.linkedinUrl || '',
  category: company.category,
  location: company.location || '',
  isFavorite: Boolean(company.isFavorite),
  lastCheckedAt: company.lastCheckedAt || null,
  isChecked: Boolean(company.lastCheckedAt),
  notes: company.notes || '',
  monitoringEnabled: Boolean(company.monitoringEnabled),
  monitoringSources: Array.isArray(company.monitoringSources)
    ? company.monitoringSources
    : ['website', 'linkedin'],
  lastMonitoredAt: company.lastMonitoredAt || null,
  nextMonitoringAt: company.nextMonitoringAt || null,
  lastMonitoringStatus: company.lastMonitoringStatus || 'idle',
  lastMonitoringError: company.lastMonitoringError || '',
  sourceStatuses: {
    website: normalizeSourceStatus(company.sourceStatuses?.website),
    linkedin: normalizeSourceStatus(company.sourceStatuses?.linkedin),
  },
  createdAt: company.createdAt,
  updatedAt: company.updatedAt,
});

export const buildCompanyFilter = (userId, query = {}) => {
  const filter = { userId };

  const search = typeof query.q === 'string' ? query.q.trim() : '';
  if (search) {
    filter.companyName = { $regex: escapeRegex(search), $options: 'i' };
  }

  if (typeof query.category === 'string' && query.category.trim() && query.category !== 'All') {
    filter.category = query.category.trim();
  }

  if (typeof query.location === 'string' && query.location.trim()) {
    filter.location = { $regex: escapeRegex(query.location.trim()), $options: 'i' };
  }

  const favoriteParam = query.isFavorite ?? query.favorite;
  if (favoriteParam === 'true' || favoriteParam === true) {
    filter.isFavorite = true;
  } else if (favoriteParam === 'false' || favoriteParam === false) {
    filter.isFavorite = false;
  }

  const checkStatus = typeof query.checkStatus === 'string' ? query.checkStatus.trim() : '';
  if (checkStatus === 'checked') {
    filter.lastCheckedAt = { $ne: null };
  } else if (checkStatus === 'unchecked') {
    filter.lastCheckedAt = null;
  } else if (checkStatus === 'stale') {
    const parsedDays = Number(query.staleDays);
    const staleDays = Number.isFinite(parsedDays)
      ? Math.min(Math.max(Math.floor(parsedDays), 1), 365)
      : 14;
    const cutoff = new Date(Date.now() - staleDays * 24 * 60 * 60 * 1000);
    filter.$or = [{ lastCheckedAt: null }, { lastCheckedAt: { $lt: cutoff } }];
  }

  return filter;
};

export const buildCompanySort = (query = {}) => {
  const allowedSortFields = ['companyName', 'createdAt', 'lastCheckedAt'];
  const sortBy = allowedSortFields.includes(query.sortBy) ? query.sortBy : 'createdAt';
  const defaultOrder = sortBy === 'companyName' ? 1 : -1;
  const sortOrder =
    query.sortOrder === 'asc' ? 1 : query.sortOrder === 'desc' ? -1 : defaultOrder;

  return { [sortBy]: sortOrder, _id: -1 };
};

export const parsePagination = (query = {}) => {
  const rawPage = Number(query.page);
  const rawLimit = Number(query.limit);

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : DEFAULT_PAGE;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(Math.floor(rawLimit), MAX_LIMIT)
      : DEFAULT_LIMIT;

  return { page, limit, skip: (page - 1) * limit };
};
