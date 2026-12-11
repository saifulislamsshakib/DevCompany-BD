process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-only-for-automated-tests-32chars';

import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';

import { createApp } from '../src/app.js';
import User from '../src/models/User.js';
import Company from '../src/models/Company.js';
import { AUTH_COOKIE_NAME } from '../src/config/constants.js';
import {
  isPrivateOrReservedIp,
  validateExternalHttpUrl,
} from '../src/utils/urlSecurity.js';
import {
  extractCompanyFromUrl,
  suggestCategory,
} from '../src/services/companyExtractorService.js';
import {
  isPathAllowedByRules,
  isUrlAllowedByRobots,
  parseRobotsTxt,
} from '../src/utils/robotsChecker.js';

describe('URL Security & SSRF Protection', () => {
  it('detects private, loopback, link-local, and reserved IPv4/IPv6 addresses', () => {
    const blocked = [
      '127.0.0.1',
      '10.0.0.5',
      '172.16.0.1',
      '192.168.1.10',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '::1',
      'fc00::1',
      'fd12:3456::1',
      'fe80::1',
      '::ffff:127.0.0.1',
    ];
    for (const ip of blocked) {
      assert.equal(isPrivateOrReservedIp(ip), true, `Expected ${ip} to be blocked`);
    }

    assert.equal(isPrivateOrReservedIp('93.184.216.34'), false);
    assert.equal(isPrivateOrReservedIp('2606:2800:220:1:248:1893:25c8:1946'), false);
  });

  it('blocks localhost, embedded credentials, non-HTTP protocols, and private DNS resolutions', async () => {
    await assert.rejects(() => validateExternalHttpUrl('ftp://example.com'), {
      statusCode: 400,
    });
    await assert.rejects(() => validateExternalHttpUrl('https://user:pass@example.com'), {
      statusCode: 400,
    });
    await assert.rejects(() => validateExternalHttpUrl('http://localhost:5000'), {
      statusCode: 400,
    });
    await assert.rejects(() => validateExternalHttpUrl('http://127.0.0.1/admin'), {
      statusCode: 400,
    });
    await assert.rejects(
      () =>
        validateExternalHttpUrl('https://internal-rebind.example.com', {
          lookupFn: async () => [{ address: '10.0.0.42', family: 4 }],
        }),
      { statusCode: 400 }
    );

    const valid = await validateExternalHttpUrl('https://example.com', {
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
    });
    assert.equal(valid.hostname, 'example.com');
  });
});

describe('Company URL Extraction & Category Suggestion Service', () => {
  const publicLookup = async () => [{ address: '93.184.216.34', family: 4 }];

  it('derives tentative company name from LinkedIn company URL without scraping', async () => {
    let httpCalled = false;
    const fakeHttp = {
      get: async () => {
        httpCalled = true;
        return {};
      },
    };

    const result = await extractCompanyFromUrl(
      'https://www.linkedin.com/company/brain-station-23/',
      { httpClient: fakeHttp, lookupFn: publicLookup }
    );

    assert.equal(httpCalled, false);
    assert.equal(result.sourceType, 'linkedin');
    assert.equal(result.extractionStatus, 'partial');
    assert.equal(result.extracted.companyName, 'Brain Station 23');
    assert.equal(
      result.extracted.linkedinUrl,
      'https://www.linkedin.com/company/brain-station-23/'
    );
    assert.ok(result.warnings.length > 0);
  });

  it('rejects non-company LinkedIn URLs', async () => {
    await assert.rejects(
      () => extractCompanyFromUrl('https://www.linkedin.com/in/someone/'),
      { statusCode: 400 }
    );
  });

  it('extracts metadata, discovers LinkedIn link, and suggests category from public website HTML', async () => {
    const fakeHttp = {
      get: async () => ({
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
        data: `
          <html>
            <head>
              <title>Acme Cloud BD | Home</title>
              <meta property="og:site_name" content="Acme Cloud BD" />
              <meta name="description" content="B2B SaaS cloud platform built in Dhaka." />
            </head>
            <body>
              <a href="https://www.linkedin.com/company/acme-cloud-bd/?trk=footer">LinkedIn</a>
            </body>
          </html>
        `,
      }),
    };

    const result = await extractCompanyFromUrl('acmecloud.com.bd', {
      httpClient: fakeHttp,
      lookupFn: publicLookup,
    });

    assert.equal(result.sourceType, 'website');
    assert.equal(result.extractionStatus, 'success');
    assert.equal(result.extracted.companyName, 'Acme Cloud BD');
    assert.equal(result.extracted.website, 'https://acmecloud.com.bd/');
    assert.equal(
      result.extracted.linkedinUrl,
      'https://www.linkedin.com/company/acme-cloud-bd/'
    );
    assert.equal(result.extracted.category, 'SaaS');
    assert.equal(result.categoryConfidence, 'keyword-match');
  });

  it('blocks unsafe redirects to private IPs and degrades gracefully on blocked websites', async () => {
    const unsafeRedirectHttp = {
      get: async () => ({
        status: 302,
        headers: { location: 'http://127.0.0.1:8080/secret' },
      }),
    };

    await assert.rejects(
      () =>
        extractCompanyFromUrl('https://public-site.example.com', {
          httpClient: unsafeRedirectHttp,
          lookupFn: publicLookup,
        }),
      { statusCode: 400 }
    );

    const blockedSiteHttp = {
      get: async () => {
        throw new Error('Request failed with status code 403');
      },
    };

    const fallback = await extractCompanyFromUrl('https://selise.ch', {
      httpClient: blockedSiteHttp,
      lookupFn: publicLookup,
    });

    assert.equal(fallback.sourceType, 'website');
    assert.equal(fallback.extractionStatus, 'failed');
    assert.equal(fallback.extracted.companyName, 'Selise');
    assert.equal(fallback.extracted.website, 'https://selise.ch/');
    assert.ok(fallback.warnings.length > 0);
  });

  it('suggests appropriate categories from keywords', () => {
    assert.equal(suggestCategory('Enterprise Cybersecurity & Pentest').category, 'Cybersecurity');
    assert.equal(suggestCategory('Flutter & iOS Mobile App Development').category, 'Mobile App Development');
    assert.equal(suggestCategory('Offshore Staff Augmentation & IT Outsourcing').category, 'IT Outsourcing');
  });

  it('respects robots.txt rules and skips disallowed website scraping gracefully', async () => {
    const rules = parseRobotsTxt(
      'User-agent: *\nDisallow: /private\nAllow: /private/public-info\n',
      'DevCompanyBD-MetadataBot'
    );
    assert.equal(isPathAllowedByRules('/private/secret', rules), false);
    assert.equal(isPathAllowedByRules('/private/public-info', rules), true);
    assert.equal(isPathAllowedByRules('/careers', rules), true);

    let htmlRequested = false;
    const robotsBlockingHttp = {
      get: async (url) => {
        if (url.endsWith('/robots.txt')) {
          return {
            status: 200,
            headers: { 'content-type': 'text/plain; charset=utf-8' },
            data: 'User-agent: *\nDisallow: /\n',
          };
        }
        htmlRequested = true;
        return { status: 200, headers: { 'content-type': 'text/html' }, data: '<html></html>' };
      },
    };

    const check = await isUrlAllowedByRobots('https://blocked-robots.example.com/about', {
      httpClient: robotsBlockingHttp,
      lookupFn: publicLookup,
    });
    assert.equal(check.allowed, false);

    const extracted = await extractCompanyFromUrl('https://blocked-robots.example.com/about', {
      httpClient: robotsBlockingHttp,
      lookupFn: publicLookup,
    });
    assert.equal(htmlRequested, false);
    assert.equal(extracted.extractionStatus, 'failed');
    assert.ok(extracted.warnings.some((w) => w.includes('robots.txt')));
  });
});

describe('POST /api/companies/extract Endpoint', () => {
  let app;
  const userId = new mongoose.Types.ObjectId('507f1f77bcf86cd799439011');
  const originalUserFindById = User.findById;
  const originalCompanyFind = Company.find;

  const authCookie = () => {
    const token = jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET, {
      expiresIn: '1d',
    });
    return `${AUTH_COOKIE_NAME}=${token}`;
  };

  beforeEach(() => {
    app = createApp();
    User.findById = async (id) =>
      id.toString() === userId.toString()
        ? { _id: userId, name: 'Test User', email: 'test@example.com' }
        : null;
    Company.find = async () => [
      {
        _id: new mongoose.Types.ObjectId('507f1f77bcf86cd799439099'),
        companyName: 'Enosis Solutions',
        website: 'https://www.enosisbd.com',
        linkedinUrl: 'https://www.linkedin.com/company/enosis-solutions/',
      },
    ];
  });

  afterEach(() => {
    User.findById = originalUserFindById;
    Company.find = originalCompanyFind;
  });

  it('requires authentication', async () => {
    const res = await request(app)
      .post('/api/companies/extract')
      .send({ url: 'https://www.linkedin.com/company/enosis-solutions/' });
    assert.equal(res.status, 401);
  });

  it('extracts LinkedIn preview and flags existing duplicate in user directory', async () => {
    const res = await request(app)
      .post('/api/companies/extract')
      .set('Cookie', authCookie())
      .send({ url: 'https://www.linkedin.com/company/enosis-solutions/' });

    assert.equal(res.status, 200);
    assert.equal(res.body.sourceType, 'linkedin');
    assert.equal(res.body.extracted.companyName, 'Enosis Solutions');
    assert.equal(res.body.existingDuplicate.matchedField, 'linkedinUrl');
    assert.equal(res.body.existingDuplicate.companyName, 'Enosis Solutions');
  });

  it('rejects private/loopback URLs with 400', async () => {
    const res = await request(app)
      .post('/api/companies/extract')
      .set('Cookie', authCookie())
      .send({ url: 'http://192.168.1.1' });

    assert.equal(res.status, 400);
  });
});
