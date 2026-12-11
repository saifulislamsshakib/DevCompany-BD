import axios from 'axios';
import * as cheerio from 'cheerio';
import { AppError } from '../middleware/errorHandler.js';
import { extractLinkedInSlug } from '../utils/companyHelpers.js';
import { validateExternalHttpUrl } from '../utils/urlSecurity.js';
import {
  isUrlAllowedByRobots,
  RobotsDisallowedError,
} from '../utils/robotsChecker.js';

const REQUEST_TIMEOUT_MS = 8000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;

const CATEGORY_KEYWORD_RULES = [
  {
    category: 'Cybersecurity',
    keywords: [
      'cybersecurity',
      'cyber security',
      'infosec',
      'information security',
      'penetration testing',
      'pentest',
      'vulnerability',
      'soc ',
      'siem',
    ],
  },
  {
    category: 'Mobile App Development',
    keywords: [
      'mobile app',
      'ios app',
      'android app',
      'flutter',
      'react native',
      'mobile development',
    ],
  },
  {
    category: 'Web Development',
    keywords: [
      'web development',
      'web design',
      'web application',
      'ecommerce',
      'shopify',
      'wordpress',
      'webflow',
    ],
  },
  {
    category: 'SaaS',
    keywords: [
      'saas',
      'software as a service',
      'cloud platform',
      'b2b platform',
      'subscription software',
    ],
  },
  {
    category: 'IT Outsourcing',
    keywords: [
      'outsourcing',
      'offshore',
      'staff augmentation',
      'dedicated team',
      'dedicated developers',
      'remote team',
    ],
  },
  {
    category: 'IT Services',
    keywords: [
      'it services',
      'it consulting',
      'managed services',
      'erp',
      'system integration',
      'digital transformation',
      'it solutions',
    ],
  },
  {
    category: 'Software Development',
    keywords: [
      'software development',
      'software company',
      'software engineering',
      'custom software',
      'software solutions',
      'tech company',
    ],
  },
];

const GENERIC_TITLE_PARTS = new Set([
  'home',
  'homepage',
  'welcome',
  'official site',
  'official website',
  'index',
]);

export const toTitleCaseWords = (value) =>
  String(value)
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => {
      if (/^\d+$/.test(word)) return word;
      if (word.length <= 3 && word === word.toUpperCase()) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');

export const deriveNameFromSlug = (slug) => {
  if (!slug) return '';
  return toTitleCaseWords(slug.replace(/[-_]+/g, ' '));
};

export const deriveNameFromHostname = (hostname) => {
  if (!hostname) return '';
  const cleaned = hostname.toLowerCase().replace(/^www\./, '');
  const parts = cleaned.split('.');
  const primary = parts[0] || cleaned;
  return toTitleCaseWords(primary);
};

export const cleanPageTitle = (rawTitle) => {
  if (!rawTitle || typeof rawTitle !== 'string') return '';
  const collapsed = rawTitle.replace(/\s+/g, ' ').trim();
  if (!collapsed) return '';

  const segments = collapsed
    .split(/\s+[|\-–—:]\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length <= 1) {
    return collapsed.slice(0, 160);
  }

  const nonGeneric = segments.filter((seg) => !GENERIC_TITLE_PARTS.has(seg.toLowerCase()));
  const chosen = nonGeneric[0] || segments[0];
  return chosen.slice(0, 160);
};

export const suggestCategory = (text) => {
  const haystack = ` ${String(text || '').toLowerCase()} `;
  for (const rule of CATEGORY_KEYWORD_RULES) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      return {
        category: rule.category,
        confidence: 'keyword-match',
      };
    }
  }

  return {
    category: 'Software Development',
    confidence: 'default',
  };
};

export const parseWebsiteMetadata = (html, finalUrl) => {
  const $ = cheerio.load(html || '');

  const ogSiteName = ($('meta[property="og:site_name"]').attr('content') || '').trim();
  const ogTitle = ($('meta[property="og:title"]').attr('content') || '').trim();
  const pageTitle = ($('title').first().text() || '').trim();
  const metaDescription = (
    $('meta[name="description"]').attr('content') ||
    $('meta[property="og:description"]').attr('content') ||
    ''
  ).trim();

  let discoveredLinkedinUrl = '';
  let discoveredCareerPageUrl = '';
  $('a[href]').each((_, el) => {
    const rawHref = ($(el).attr('href') || '').trim();
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
      return;
    }

    try {
      const resolved = new URL(rawHref, finalUrl);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return;

      if (!discoveredLinkedinUrl) {
        const slug = extractLinkedInSlug(resolved.toString());
        if (slug) {
          discoveredLinkedinUrl = `https://www.linkedin.com/company/${slug}/`;
          return;
        }
      }

      if (!discoveredCareerPageUrl && !isLinkedInHost(resolved.hostname)) {
        const pathAndText = `${resolved.pathname} ${$(el).text()}`.toLowerCase();
        if (/\b(careers?|jobs?|openings?|join-us|hiring)\b/.test(pathAndText)) {
          discoveredCareerPageUrl = resolved.toString();
        }
      }
    } catch {
      // Ignore malformed anchor hrefs
    }
  });

  const hostFallback = deriveNameFromHostname(new URL(finalUrl).hostname);
  const companyName =
    ogSiteName ||
    cleanPageTitle(pageTitle) ||
    cleanPageTitle(ogTitle) ||
    hostFallback;

  const suggestion = suggestCategory(
    [companyName, pageTitle, ogTitle, metaDescription].filter(Boolean).join(' ')
  );

  return {
    companyName: companyName.slice(0, 160),
    description: metaDescription.slice(0, 500),
    linkedinUrl: discoveredLinkedinUrl,
    careerPageUrl: discoveredCareerPageUrl.slice(0, 500),
    category: suggestion.category,
    categoryConfidence: suggestion.confidence,
    hasMetadata: Boolean(ogSiteName || pageTitle || ogTitle || metaDescription),
  };
};

const isLinkedInHost = (hostname) => {
  const host = hostname.toLowerCase().replace(/^www\./, '');
  return host === 'linkedin.com' || host.endsWith('.linkedin.com');
};

const parseInitialHttpUrl = (rawUrl) => {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new AppError(400, 'Please provide a company website or LinkedIn URL.');
  }

  const trimmed = rawUrl.trim();
  const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new AppError(400, 'Only http and https URLs are supported.');
    }
    return parsed;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(400, 'Please provide a valid http or https URL.');
  }
};

export const fetchHtmlSafely = async (
  startUrl,
  { httpClient = axios, lookupFn, respectRobots = true } = {}
) => {
  let currentUrl = startUrl;

  for (let hops = 0; hops <= MAX_REDIRECTS; hops += 1) {
    const validated = await validateExternalHttpUrl(currentUrl, { lookupFn });

    if (respectRobots) {
      const robotsResult = await isUrlAllowedByRobots(validated.toString(), {
        httpClient,
        lookupFn,
      });
      if (!robotsResult.allowed) {
        throw new RobotsDisallowedError(validated.toString());
      }
    }

    const response = await httpClient.get(validated.toString(), {
      timeout: REQUEST_TIMEOUT_MS,
      maxContentLength: MAX_RESPONSE_BYTES,
      maxBodyLength: MAX_RESPONSE_BYTES,
      maxRedirects: 0,
      responseType: 'text',
      validateStatus: (status) => status >= 200 && status < 400,
      headers: {
        'User-Agent': 'DevCompanyBD-MetadataBot/1.0 (+https://devcompanybd.local)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers?.location;
      if (!location) {
        throw new Error('Redirect response missing Location header.');
      }
      currentUrl = new URL(location, validated).toString();
      continue;
    }

    const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
    if (
      contentType &&
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml+xml')
    ) {
      throw new Error(`Unsupported content type: ${contentType}`);
    }

    return {
      finalUrl: validated.toString(),
      html: typeof response.data === 'string' ? response.data : '',
    };
  }

  throw new Error('Too many redirects while fetching website.');
};

export const extractCompanyFromUrl = async (
  rawUrl,
  { httpClient = axios, lookupFn } = {}
) => {
  const parsed = parseInitialHttpUrl(rawUrl);

  // Handle LinkedIn URLs without scraping restricted pages (Proposal Section 5.2 & 10)
  if (isLinkedInHost(parsed.hostname)) {
    const slug = extractLinkedInSlug(parsed.toString());
    if (!slug) {
      throw new AppError(
        400,
        'Please provide a LinkedIn company page URL (e.g., https://www.linkedin.com/company/example/).'
      );
    }

    const normalizedLinkedin = `https://www.linkedin.com/company/${slug}/`;
    const tentativeName = deriveNameFromSlug(slug);
    const suggestion = suggestCategory(tentativeName);

    return {
      sourceType: 'linkedin',
      extractionStatus: 'partial',
      extracted: {
        companyName: tentativeName,
        website: '',
        linkedinUrl: normalizedLinkedin,
        category: suggestion.category,
        location: '',
        notes: '',
        description: '',
      },
      categoryConfidence: suggestion.confidence,
      warnings: [
        'LinkedIn pages are not scraped. Company name is derived from the URL slug—please review and add the official website if available.',
      ],
    };
  }

  const validatedUrl = await validateExternalHttpUrl(parsed.toString(), { lookupFn });
  const normalizedWebsite = validatedUrl.toString();

  try {
    const { finalUrl, html } = await fetchHtmlSafely(normalizedWebsite, {
      httpClient,
      lookupFn,
    });
    const metadata = parseWebsiteMetadata(html, finalUrl);
    const warnings = [];

    if (!metadata.hasMetadata) {
      warnings.push(
        'Website returned limited or JavaScript-rendered metadata. Please review and complete the details manually.'
      );
    }

    return {
      sourceType: 'website',
      extractionStatus: metadata.hasMetadata ? 'success' : 'partial',
      extracted: {
        companyName: metadata.companyName,
        website: finalUrl,
        careerPageUrl: metadata.careerPageUrl,
        linkedinUrl: metadata.linkedinUrl,
        category: metadata.category,
        location: '',
        notes: '',
        description: metadata.description,
      },
      categoryConfidence: metadata.categoryConfidence,
      warnings,
    };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }

    const fallbackName = deriveNameFromHostname(validatedUrl.hostname);
    const isRobotsBlocked = err instanceof RobotsDisallowedError;
    return {
      sourceType: 'website',
      extractionStatus: 'failed',
      extracted: {
        companyName: fallbackName,
        website: normalizedWebsite,
        linkedinUrl: '',
        category: 'Software Development',
        location: '',
        notes: '',
        description: '',
      },
      categoryConfidence: 'default',
      warnings: [
        isRobotsBlocked
          ? "This website's robots.txt rules disallow automated requests. Please enter the missing details manually."
          : 'Could not automatically extract metadata from this website (it may block automated requests or be temporarily unreachable). Please enter the missing details manually.',
      ],
    };
  }
};
