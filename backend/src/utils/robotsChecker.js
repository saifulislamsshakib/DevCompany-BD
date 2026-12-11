import axios from 'axios';
import { validateExternalHttpUrl } from './urlSecurity.js';

const ROBOTS_TIMEOUT_MS = 3500;
const ROBOTS_MAX_BYTES = 128 * 1024;
const ROBOTS_CACHE_TTL_MS = 10 * 60 * 1000;
const ROBOTS_CACHE_MAX_ENTRIES = 200;

const robotsCache = new Map();

const escapePatternSegment = (segment) =>
  segment.replace(/[.+?^${}()|[\]\\]/g, '\\$&');

const compileRobotsPattern = (pattern) => {
  if (!pattern) return null;
  const endsWithAnchor = pattern.endsWith('$');
  const body = endsWithAnchor ? pattern.slice(0, -1) : pattern;
  const regexBody = body
    .split('*')
    .map(escapePatternSegment)
    .join('.*');
  return new RegExp(`^${regexBody}${endsWithAnchor ? '$' : ''}`);
};

export const parseRobotsTxt = (content, userAgent = 'DevCompanyBD-MetadataBot') => {
  if (!content || typeof content !== 'string') {
    return [];
  }

  const normalizedAgent = userAgent.toLowerCase();
  const lines = content.split(/\r?\n/);

  const groups = [];
  let currentGroup = null;
  let seenDirectiveInGroup = false;

  for (const rawLine of lines) {
    const commentIdx = rawLine.indexOf('#');
    const line = (commentIdx >= 0 ? rawLine.slice(0, commentIdx) : rawLine).trim();
    if (!line) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const field = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (field === 'user-agent') {
      if (!currentGroup || seenDirectiveInGroup) {
        currentGroup = { agents: [], rules: [] };
        groups.push(currentGroup);
        seenDirectiveInGroup = false;
      }
      if (value) {
        currentGroup.agents.push(value.toLowerCase());
      }
    } else if ((field === 'disallow' || field === 'allow') && currentGroup) {
      seenDirectiveInGroup = true;
      if (field === 'disallow' && value === '') {
        continue;
      }
      if (value) {
        currentGroup.rules.push({
          type: field,
          pattern: value,
          regex: compileRobotsPattern(value),
        });
      }
    }
  }

  const specificRules = [];
  const wildcardRules = [];

  for (const group of groups) {
    const matchesSpecific = group.agents.some(
      (agent) => agent !== '*' && normalizedAgent.includes(agent)
    );
    const matchesWildcard = group.agents.includes('*');

    if (matchesSpecific) {
      specificRules.push(...group.rules);
    } else if (matchesWildcard) {
      wildcardRules.push(...group.rules);
    }
  }

  return specificRules.length > 0 ? specificRules : wildcardRules;
};

export const isPathAllowedByRules = (pathAndQuery, rules = []) => {
  if (!Array.isArray(rules) || rules.length === 0) {
    return true;
  }

  let bestRule = null;
  for (const rule of rules) {
    if (!rule.regex || !rule.regex.test(pathAndQuery)) continue;

    if (!bestRule) {
      bestRule = rule;
      continue;
    }

    if (rule.pattern.length > bestRule.pattern.length) {
      bestRule = rule;
    } else if (
      rule.pattern.length === bestRule.pattern.length &&
      rule.type === 'allow'
    ) {
      bestRule = rule;
    }
  }

  return bestRule ? bestRule.type !== 'disallow' : true;
};

export class RobotsDisallowedError extends Error {
  constructor(url, message = 'Automated access is disallowed by robots.txt.') {
    super(message);
    this.name = 'RobotsDisallowedError';
    this.url = url;
  }
}

export const clearRobotsCache = () => {
  robotsCache.clear();
};

export const isUrlAllowedByRobots = async (
  targetUrl,
  {
    httpClient = axios,
    lookupFn,
    userAgent = 'DevCompanyBD-MetadataBot',
    cache = httpClient === axios ? robotsCache : null,
  } = {}
) => {
  let parsedTarget;
  try {
    parsedTarget = new URL(targetUrl);
  } catch {
    return { allowed: true, reason: 'invalid-url' };
  }

  const origin = parsedTarget.origin;
  const pathAndQuery = `${parsedTarget.pathname || '/'}${parsedTarget.search || ''}`;

  const cached = cache?.get(origin);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      allowed: isPathAllowedByRules(pathAndQuery, cached.rules),
      reason: 'cached',
    };
  }

  const robotsUrl = `${origin}/robots.txt`;
  try {
    const validatedRobotsUrl = await validateExternalHttpUrl(robotsUrl, { lookupFn });
    const response = await httpClient.get(validatedRobotsUrl.toString(), {
      timeout: ROBOTS_TIMEOUT_MS,
      maxContentLength: ROBOTS_MAX_BYTES,
      maxBodyLength: ROBOTS_MAX_BYTES,
      maxRedirects: 0,
      responseType: 'text',
      validateStatus: (status) => status >= 200 && status < 500,
      headers: {
        'User-Agent': `${userAgent}/1.0 (+https://devcompanybd.local)`,
        Accept: 'text/plain,*/*;q=0.1',
      },
    });

    const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
    const isHtmlResponse =
      contentType.includes('text/html') || contentType.includes('application/xhtml+xml');

    let rules = [];
    if (
      response.status >= 200 &&
      response.status < 300 &&
      !isHtmlResponse &&
      typeof response.data === 'string'
    ) {
      rules = parseRobotsTxt(response.data, userAgent);
    }

    if (cache) {
      if (cache.size >= ROBOTS_CACHE_MAX_ENTRIES) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey) cache.delete(oldestKey);
      }
      cache.set(origin, {
        rules,
        expiresAt: Date.now() + ROBOTS_CACHE_TTL_MS,
      });
    }

    return {
      allowed: isPathAllowedByRules(pathAndQuery, rules),
      reason: response.status >= 200 && response.status < 300 ? 'fetched' : `http-${response.status}`,
    };
  } catch {
    return { allowed: true, reason: 'unavailable' };
  }
};
