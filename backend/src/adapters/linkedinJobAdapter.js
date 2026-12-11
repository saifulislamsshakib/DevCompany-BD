import axios from 'axios';
import { getEnv } from '../config/env.js';
import { extractLinkedInSlug } from '../utils/companyHelpers.js';
import { validateExternalHttpUrl } from '../utils/urlSecurity.js';

const LINKEDIN_TIMEOUT_MS = 8000;
const LINKEDIN_MAX_BYTES = 2 * 1024 * 1024;

export const fetchLinkedInJobs = async (
  company,
  { httpClient = axios, lookupFn, feedUrl, apiToken } = {}
) => {
  if (!company.linkedinUrl) {
    return {
      source: 'linkedin',
      status: 'unavailable',
      jobs: [],
      message: 'No LinkedIn company URL configured.',
    };
  }

  const env = getEnv();
  const configuredFeedUrl = feedUrl ?? env.linkedinJobsFeedUrl;
  const configuredToken = apiToken ?? env.linkedinApiToken;

  // Proposal Sections 5.7 & 10: Never scrape login-protected LinkedIn pages.
  if (!configuredFeedUrl) {
    return {
      source: 'linkedin',
      status: 'unavailable',
      jobs: [],
      message:
        'LinkedIn API or authorized job feed is not configured. Website monitoring runs independently.',
    };
  }

  const slug = extractLinkedInSlug(company.linkedinUrl);
  if (!slug) {
    return {
      source: 'linkedin',
      status: 'unavailable',
      jobs: [],
      message: 'Invalid LinkedIn company URL format.',
    };
  }

  try {
    const validatedFeedUrl = await validateExternalHttpUrl(configuredFeedUrl, {
      lookupFn,
    });

    const response = await httpClient.get(validatedFeedUrl.toString(), {
      timeout: LINKEDIN_TIMEOUT_MS,
      maxContentLength: LINKEDIN_MAX_BYTES,
      maxBodyLength: LINKEDIN_MAX_BYTES,
      maxRedirects: 0,
      params: {
        companySlug: slug,
        companyUrl: company.linkedinUrl,
      },
      headers: {
        ...(configuredToken ? { Authorization: `Bearer ${configuredToken}` } : {}),
        Accept: 'application/json',
      },
    });

    const rawList = Array.isArray(response.data?.jobs)
      ? response.data.jobs
      : Array.isArray(response.data)
        ? response.data
        : [];

    const jobs = rawList
      .filter((item) => item && (item.title || item.jobTitle))
      .map((item) => ({
        jobTitle: item.jobTitle || item.title || '',
        jobUrl: item.jobUrl || item.url || company.linkedinUrl,
        description: item.description || '',
        location: item.location || '',
        employmentType: item.employmentType || '',
        publishedAt: item.publishedAt || item.datePosted || null,
        sourceJobId: item.sourceJobId || item.id ? String(item.sourceJobId || item.id) : '',
        source: 'linkedin',
      }));

    return {
      source: 'linkedin',
      status: 'success',
      jobs,
      message:
        jobs.length > 0
          ? `Found ${jobs.length} job(s) via authorized LinkedIn feed.`
          : 'Authorized LinkedIn feed checked; no listings returned.',
    };
  } catch (err) {
    return {
      source: 'linkedin',
      status: 'failed',
      jobs: [],
      message: err?.message || 'Authorized LinkedIn feed request failed.',
    };
  }
};
