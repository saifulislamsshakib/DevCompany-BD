process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-only-for-automated-tests-32chars';

import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import Company from '../src/models/Company.js';
import Job from '../src/models/Job.js';
import Notification from '../src/models/Notification.js';
import MonitoringLog from '../src/models/MonitoringLog.js';

import {
  fetchWebsiteJobs,
  parseJobsFromCareerHtml,
} from '../src/adapters/websiteJobAdapter.js';
import { fetchLinkedInJobs } from '../src/adapters/linkedinJobAdapter.js';
import {
  canonicalizeJobUrl,
  saveNewJobsWithDeduplication,
} from '../src/services/jobDeduplicationService.js';
import {
  monitorSingleCompany,
  runMonitoringCycle,
} from '../src/services/monitoringService.js';
import { createMonitoringScheduler } from '../src/workers/monitoringScheduler.js';

describe('Website & LinkedIn Job Adapters', () => {
  const publicLookup = async () => [{ address: '93.184.216.34', family: 4 }];

  it('extracts JSON-LD JobPosting entries and strips HTML descriptions safely', () => {
    const html = `
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "JobPosting",
                  "title": "Senior Node.js Engineer",
                  "url": "https://example.com/careers/node-eng?utm_source=web",
                  "description": "<p>Build <b>scalable</b> APIs.</p>",
                  "employmentType": "FULL_TIME",
                  "datePosted": "2026-12-01",
                  "identifier": { "value": "JOB-101" },
                  "jobLocation": {
                    "address": { "addressLocality": "Dhaka", "addressCountry": "BD" }
                  }
                }
              ]
            }
          </script>
        </head>
        <body></body>
      </html>
    `;

    const jobs = parseJobsFromCareerHtml(html, 'https://example.com/careers');
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].jobTitle, 'Senior Node.js Engineer');
    assert.equal(jobs[0].description, 'Build scalable APIs.');
    assert.equal(jobs[0].location, 'Dhaka, BD');
    assert.equal(jobs[0].employmentType, 'FULL_TIME');
    assert.equal(jobs[0].sourceJobId, 'JOB-101');
    assert.equal(jobs[0].source, 'website');
  });

  it('rejects unsafe javascript URLs in JSON-LD and keeps separate URL-less postings distinct', () => {
    const html = `
      <html>
        <head>
          <script type="application/ld+json">
            [
              { "@type": "JobPosting", "title": "Backend Engineer", "url": "javascript:alert(1)" },
              { "@type": "JobPosting", "title": "Frontend Engineer" }
            ]
          </script>
        </head>
      </html>
    `;

    const jobs = parseJobsFromCareerHtml(html, 'https://example.com/careers');
    assert.equal(jobs.length, 2);
    assert.equal(jobs[0].jobUrl, '');
    assert.equal(jobs[1].jobUrl, '');
  });

  it('extracts semantic HTML career listings when JSON-LD is not present', () => {
    const html = `
      <section>
        <div class="job-card" data-job-id="fe-22">
          <h3><a href="/careers/frontend-react">React Frontend Developer</a></h3>
          <span class="location">Dhaka, Bangladesh</span>
          <span class="job-type">Full-time</span>
        </div>
        <div class="job-card">
          <h3><a href="/careers/qa-engineer">QA Automation Engineer</a></h3>
        </div>
      </section>
    `;

    const jobs = parseJobsFromCareerHtml(html, 'https://bdtech.example.com/careers');
    assert.equal(jobs.length, 2);
    assert.equal(jobs[0].jobTitle, 'React Frontend Developer');
    assert.equal(jobs[0].jobUrl, 'https://bdtech.example.com/careers/frontend-react');
    assert.equal(jobs[0].location, 'Dhaka, Bangladesh');
    assert.equal(jobs[0].sourceJobId, 'fe-22');
  });

  it('blocks SSRF targets on careerPageUrl gracefully', async () => {
    const result = await fetchWebsiteJobs(
      { careerPageUrl: 'http://127.0.0.1:8080/internal-jobs' },
      { lookupFn: publicLookup }
    );
    assert.equal(result.status, 'failed');
    assert.equal(result.jobs.length, 0);
  });

  it('reports LinkedIn source as unavailable when feed is unconfigured without scraping', async () => {
    let called = false;
    const result = await fetchLinkedInJobs(
      { linkedinUrl: 'https://www.linkedin.com/company/enosis-solutions/' },
      {
        feedUrl: '',
        httpClient: {
          get: async () => {
            called = true;
            return {};
          },
        },
      }
    );

    assert.equal(called, false);
    assert.equal(result.status, 'unavailable');
    assert.equal(result.jobs.length, 0);
  });

  it('fetches normalized jobs when an authorized LinkedIn feed URL is configured', async () => {
    const result = await fetchLinkedInJobs(
      { linkedinUrl: 'https://www.linkedin.com/company/enosis-solutions/' },
      {
        feedUrl: 'https://partner-feed.example.com/jobs',
        apiToken: 'secret-token',
        lookupFn: publicLookup,
        httpClient: {
          get: async () => ({
            data: {
              jobs: [
                {
                  id: 'li-77',
                  title: 'Backend Engineer',
                  url: 'https://www.linkedin.com/jobs/view/77',
                  location: 'Dhaka',
                  employmentType: 'Full-time',
                },
              ],
            },
          }),
        },
      }
    );

    assert.equal(result.status, 'success');
    assert.equal(result.jobs.length, 1);
    assert.equal(result.jobs[0].source, 'linkedin');
    assert.equal(result.jobs[0].sourceJobId, 'li-77');
  });

  it('returns unavailable when website robots.txt blocks career page checks', async () => {
    const result = await fetchWebsiteJobs(
      { careerPageUrl: 'https://strict.example.com/careers' },
      {
        lookupFn: publicLookup,
        httpClient: {
          get: async (url) => {
            if (url.endsWith('/robots.txt')) {
              return {
                status: 200,
                headers: { 'content-type': 'text/plain' },
                data: 'User-agent: *\nDisallow: /careers\n',
              };
            }
            throw new Error('Should not scrape disallowed career page');
          },
        },
      }
    );

    assert.equal(result.status, 'unavailable');
    assert.equal(result.jobs.length, 0);
    assert.ok(result.message.includes('robots.txt'));
  });
});

describe('Job Deduplication, Failure Isolation & Scheduler Lock', () => {
  let companiesStore;
  let jobsStore;
  let notificationsStore;
  let logsStore;

  const originalCompanyFind = Company.find;
  const originalJobFind = Job.find;
  const originalJobCreate = Job.create;
  const originalNotifCreate = Notification.create;
  const originalLogCreate = MonitoringLog.create;

  const userId = new mongoose.Types.ObjectId('507f1f77bcf86cd799439011');

  beforeEach(() => {
    companiesStore = [];
    jobsStore = [];
    notificationsStore = [];
    logsStore = [];

    Company.find = async (filter = {}) =>
      companiesStore.filter((c) => {
        if (filter.monitoringEnabled !== undefined && c.monitoringEnabled !== filter.monitoringEnabled) {
          return false;
        }
        if (Array.isArray(filter.$or)) {
          const matchesOr = filter.$or.some((branch) => {
            if (branch.nextMonitoringAt === null) {
              return c.nextMonitoringAt === null || c.nextMonitoringAt === undefined;
            }
            if (branch.nextMonitoringAt?.$lte) {
              return c.nextMonitoringAt && new Date(c.nextMonitoringAt) <= new Date(branch.nextMonitoringAt.$lte);
            }
            return false;
          });
          if (!matchesOr) return false;
        }
        return true;
      });

    Job.find = async (filter = {}) =>
      jobsStore.filter(
        (j) =>
          String(j.userId) === String(filter.userId) &&
          String(j.companyId) === String(filter.companyId)
      );

    Job.create = async (doc) => {
      const created = { _id: new mongoose.Types.ObjectId(), ...doc };
      jobsStore.push(created);
      return created;
    };

    Notification.create = async (doc) => {
      const created = { _id: new mongoose.Types.ObjectId(), ...doc };
      notificationsStore.push(created);
      return created;
    };

    MonitoringLog.create = async (doc) => {
      const created = { _id: new mongoose.Types.ObjectId(), ...doc };
      logsStore.push(created);
      return created;
    };
  });

  afterEach(() => {
    Company.find = originalCompanyFind;
    Job.find = originalJobFind;
    Job.create = originalJobCreate;
    Notification.create = originalNotifCreate;
    MonitoringLog.create = originalLogCreate;
  });

  it('canonicalizes URLs and prevents duplicate & cross-source job records', async () => {
    assert.equal(
      canonicalizeJobUrl('https://Example.com/careers/dev/?utm_source=li&ref=1#top'),
      'https://example.com/careers/dev'
    );

    const company = { _id: new mongoose.Types.ObjectId(), companyName: 'Acme BD' };

    const firstPass = await saveNewJobsWithDeduplication({
      userId,
      company,
      rawJobs: [
        {
          jobTitle: 'Backend Developer',
          jobUrl: 'https://acme.bd/jobs/backend?utm_source=site',
          location: 'Dhaka',
          source: 'website',
        },
        {
          jobTitle: 'QA Engineer',
          jobUrl: 'https://acme.bd/jobs/qa',
          location: 'Dhaka',
          source: 'website',
        },
      ],
    });

    assert.equal(firstPass.newJobs.length, 2);
    assert.equal(notificationsStore.length, 2);

    // Second pass: same website job with tracking param + same Backend Developer found on LinkedIn
    const secondPass = await saveNewJobsWithDeduplication({
      userId,
      company,
      rawJobs: [
        {
          jobTitle: 'Backend Developer',
          jobUrl: 'https://acme.bd/jobs/backend?utm_medium=social',
          location: 'Dhaka',
          source: 'website',
        },
        {
          jobTitle: 'Backend Developer',
          jobUrl: 'https://www.linkedin.com/jobs/view/999',
          location: 'Dhaka',
          source: 'linkedin',
          sourceJobId: '999',
        },
      ],
    });

    assert.equal(secondPass.newJobs.length, 0);
    assert.equal(secondPass.duplicatesSkipped, 2);
    assert.equal(jobsStore.length, 2);
    assert.equal(notificationsStore.length, 2);

    // Distinct same-source vacancies with same title+location but different URLs are NOT merged
    const thirdPass = await saveNewJobsWithDeduplication({
      userId,
      company,
      rawJobs: [
        {
          jobTitle: 'Backend Developer',
          jobUrl: 'https://acme.bd/jobs/backend-team-b',
          location: 'Dhaka',
          source: 'website',
          sourceJobId: 'BE-TEAM-B',
        },
      ],
    });
    assert.equal(thirdPass.newJobs.length, 1);
    assert.equal(jobsStore.length, 3);
  });

  it('isolates monitoring failures so other companies still succeed and logs results', async () => {
    const failingCompany = {
      _id: new mongoose.Types.ObjectId(),
      userId,
      companyName: 'Broken Site Co',
      monitoringEnabled: true,
      monitoringSources: ['website', 'linkedin'],
      save: async () => failingCompany,
    };
    const healthyCompany = {
      _id: new mongoose.Types.ObjectId(),
      userId,
      companyName: 'Healthy BD Co',
      monitoringEnabled: true,
      monitoringSources: ['website', 'linkedin'],
      save: async () => healthyCompany,
    };
    companiesStore.push(failingCompany, healthyCompany);

    const summary = await runMonitoringCycle({
      concurrency: 2,
      retries: 0,
      retryDelayMs: 0,
      adapters: {
        website: async (c) => {
          if (c.companyName === 'Broken Site Co') {
            return { source: 'website', status: 'failed', jobs: [], message: 'Timeout' };
          }
          return {
            source: 'website',
            status: 'success',
            jobs: [
              {
                jobTitle: 'Full Stack Developer',
                jobUrl: 'https://healthy.bd/jobs/fullstack',
                source: 'website',
              },
            ],
            message: 'Found 1 job.',
          };
        },
        linkedin: async () => ({
          source: 'linkedin',
          status: 'unavailable',
          jobs: [],
          message: 'Not configured.',
        }),
      },
    });

    assert.equal(summary.processed, 2);
    assert.equal(summary.failed, 1);
    assert.equal(summary.succeeded, 1);
    assert.equal(summary.newJobsCount, 1);
    assert.equal(failingCompany.lastMonitoringStatus, 'failed');
    assert.equal(healthyCompany.lastMonitoringStatus, 'success');
    assert.equal(healthyCompany.sourceStatuses.website.status, 'success');
    assert.equal(healthyCompany.sourceStatuses.linkedin.status, 'unavailable');
    assert.equal(logsStore.length, 2);
    assert.equal(notificationsStore.length, 1);
  });

  it('picks up companies within the 24h scheduler tolerance window without skipping a day', async () => {
    const now = new Date('2026-12-11T09:00:00.000+06:00');
    const slightlyAfterCron = new Date(now.getTime() + 45 * 1000);
    const dueCompany = {
      _id: new mongoose.Types.ObjectId(),
      userId,
      companyName: 'Punctual BD',
      monitoringEnabled: true,
      monitoringSources: ['website'],
      nextMonitoringAt: slightlyAfterCron,
      save: async () => dueCompany,
    };
    companiesStore.push(dueCompany);

    const summary = await runMonitoringCycle({
      now,
      triggeredBy: 'scheduler',
      retries: 0,
      retryDelayMs: 0,
      adapters: {
        website: async () => ({ source: 'website', status: 'success', jobs: [], message: 'Checked' }),
      },
    });

    assert.equal(summary.processed, 1);
    assert.equal(dueCompany.sourceStatuses.website.status, 'success');
  });

  it('prevents overlapping scheduler runs via active lock', async () => {
    let releaseRun;
    const blockingPromise = new Promise((resolve) => {
      releaseRun = resolve;
    });

    const scheduler = createMonitoringScheduler({
      runCycle: async () => {
        await blockingPromise;
        return { processed: 1 };
      },
      logger: { log: () => {}, warn: () => {}, error: () => {} },
    });

    const firstRun = scheduler.triggerCycle();
    const overlappingRun = await scheduler.triggerCycle();

    assert.equal(overlappingRun.skipped, true);
    releaseRun();
    const firstOutcome = await firstRun;
    assert.equal(firstOutcome.skipped, false);
  });
});
