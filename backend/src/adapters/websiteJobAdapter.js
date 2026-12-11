import * as cheerio from 'cheerio';
import { fetchHtmlSafely } from '../services/companyExtractorService.js';
import { stripHtmlAndNormalize } from '../services/jobDeduplicationService.js';
import { RobotsDisallowedError } from '../utils/robotsChecker.js';

const GENERIC_LINK_LABELS = new Set([
  'apply',
  'apply now',
  'view details',
  'learn more',
  'read more',
  'see all jobs',
  'all jobs',
  'careers',
  'jobs',
  'home',
  'about',
  'contact',
  'privacy policy',
  'terms',
  'login',
  'sign in',
]);

const JOB_URL_PATTERN = /\/(jobs?|careers?|openings?|positions?|vacancies?|apply)\b|greenhouse\.io|lever\.co|workable\.com|bamboohr\.com|ashbyhq\.com/i;

const JOB_CONTAINER_SELECTOR = [
  '.job-listing',
  '.job-item',
  '.job-card',
  '.career-item',
  '.opening',
  '.position',
  '.vacancy',
  '[data-job-id]',
  'article',
  'li',
  'tr',
].join(', ');

const extractLocationFromJsonLd = (jobLocation) => {
  if (!jobLocation) return '';
  const items = Array.isArray(jobLocation) ? jobLocation : [jobLocation];
  const parts = items
    .map((loc) => {
      if (typeof loc === 'string') return loc;
      const addr = loc?.address;
      if (typeof addr === 'string') return addr;
      return [addr?.addressLocality, addr?.addressRegion, addr?.addressCountry]
        .filter(Boolean)
        .join(', ');
    })
    .filter(Boolean);
  return stripHtmlAndNormalize(parts[0] || '', 160);
};

const collectJsonLdJobPostings = (node, results = []) => {
  if (!node || typeof node !== 'object') return results;
  if (Array.isArray(node)) {
    node.forEach((item) => collectJsonLdJobPostings(item, results));
    return results;
  }

  const rawType = node['@type'];
  const types = Array.isArray(rawType) ? rawType : [rawType];
  if (types.some((t) => String(t || '').toLowerCase() === 'jobposting')) {
    results.push(node);
  }

  if (Array.isArray(node['@graph'])) {
    collectJsonLdJobPostings(node['@graph'], results);
  }

  return results;
};

export const parseJobsFromCareerHtml = (html, pageUrl) => {
  const $ = cheerio.load(html || '');
  const jobs = [];
  const seenKeys = new Set();

  const pushUniqueJob = (job) => {
    const cleanTitle = stripHtmlAndNormalize(job.jobTitle, 200);
    if (!cleanTitle || cleanTitle.length < 3) return;
    if (GENERIC_LINK_LABELS.has(cleanTitle.toLowerCase())) return;

    const key = `${cleanTitle.toLowerCase()}||${(job.jobUrl || '').toLowerCase()}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);

    jobs.push({
      ...job,
      jobTitle: cleanTitle,
      source: 'website',
    });
  };

  // 1. Structured JSON-LD JobPosting blocks
  $('script[type="application/ld+json"]').each((_, el) => {
    const rawJson = $(el).html();
    if (!rawJson) return;
    try {
      const parsed = JSON.parse(rawJson);
      const postings = collectJsonLdJobPostings(parsed);

      postings.forEach((posting) => {
        let resolvedUrl = '';
        if (typeof posting.url === 'string' && posting.url.trim()) {
          try {
            const parsedUrl = new URL(posting.url.trim(), pageUrl);
            if (parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:') {
              resolvedUrl = parsedUrl.toString();
            }
          } catch {
            resolvedUrl = '';
          }
        }

        const rawId =
          typeof posting.identifier === 'object'
            ? posting.identifier?.value
            : posting.identifier;

        const employmentType = Array.isArray(posting.employmentType)
          ? posting.employmentType.join(', ')
          : posting.employmentType || '';

        pushUniqueJob({
          jobTitle: posting.title || posting.name || '',
          jobUrl: resolvedUrl,
          description: stripHtmlAndNormalize(posting.description || '', 3000),
          location: extractLocationFromJsonLd(posting.jobLocation),
          employmentType,
          publishedAt: posting.datePosted || null,
          sourceJobId: rawId ? String(rawId) : '',
        });
      });
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });

  // 2. Semantic HTML career listings fallback (when JSON-LD is absent or partial)
  if (jobs.length === 0) {
    $(JOB_CONTAINER_SELECTOR).each((_, container) => {
      const $container = $(container);
      // Skip large wrapper containers that hold multiple nested job links
      if ($container.find('a[href]').length > 4) return;

      const $link = $container.find('a[href]').first();
      const rawHref = ($link.attr('href') || '').trim();
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:')) {
        return;
      }

      let resolvedUrl;
      try {
        const parsed = new URL(rawHref, pageUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
        resolvedUrl = parsed.toString();
      } catch {
        return;
      }

      const isJobContainer = $container.is(
        '.job-listing, .job-item, .job-card, .career-item, .opening, .position, .vacancy, [data-job-id]'
      );
      if (!isJobContainer && !JOB_URL_PATTERN.test(resolvedUrl)) {
        return;
      }

      const headingText = $container.find('h1, h2, h3, h4, .job-title, .title').first().text();
      const candidateTitle = stripHtmlAndNormalize(headingText || $link.text(), 200);
      if (!candidateTitle || GENERIC_LINK_LABELS.has(candidateTitle.toLowerCase())) {
        return;
      }

      const locationText = stripHtmlAndNormalize(
        $container.find('.location, .job-location, [data-location]').first().text(),
        160
      );
      const typeText = stripHtmlAndNormalize(
        $container.find('.employment-type, .job-type, .type').first().text(),
        80
      );

      pushUniqueJob({
        jobTitle: candidateTitle,
        jobUrl: resolvedUrl,
        description: '',
        location: locationText,
        employmentType: typeText,
        publishedAt: null,
        sourceJobId: $container.attr('data-job-id') || '',
      });
    });
  }

  return jobs;
};

export const fetchWebsiteJobs = async (
  company,
  { httpClient, lookupFn } = {}
) => {
  const targetUrl = company.careerPageUrl || company.website;
  if (!targetUrl) {
    return {
      source: 'website',
      status: 'unavailable',
      jobs: [],
      message: 'No career page or website URL is configured.',
    };
  }

  try {
    const { finalUrl, html } = await fetchHtmlSafely(targetUrl, {
      httpClient,
      lookupFn,
    });
    const jobs = parseJobsFromCareerHtml(html, finalUrl);

    return {
      source: 'website',
      status: 'success',
      jobs,
      message:
        jobs.length > 0
          ? `Found ${jobs.length} public job listing(s).`
          : 'Career page reachable; no new public job listings detected.',
    };
  } catch (err) {
    if (err instanceof RobotsDisallowedError) {
      return {
        source: 'website',
        status: 'unavailable',
        jobs: [],
        message: 'Website robots.txt rules disallow automated job checks.',
      };
    }

    return {
      source: 'website',
      status: 'failed',
      jobs: [],
      message: err?.message || 'Could not fetch company career page.',
    };
  }
};
