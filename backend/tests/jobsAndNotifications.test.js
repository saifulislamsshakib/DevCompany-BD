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
import Job from '../src/models/Job.js';
import Notification from '../src/models/Notification.js';
import MonitoringLog from '../src/models/MonitoringLog.js';
import { AUTH_COOKIE_NAME } from '../src/config/constants.js';

const matchesSimpleFilter = (doc, filter = {}) => {
  for (const [key, cond] of Object.entries(filter)) {
    if (key === '$or') {
      if (!cond.some((branch) => matchesSimpleFilter(doc, branch))) return false;
      continue;
    }
    const val = doc[key];
    if (cond && typeof cond === 'object' && !(cond instanceof mongoose.Types.ObjectId)) {
      if (cond.$regex !== undefined) {
        const re = new RegExp(cond.$regex, cond.$options || '');
        if (!re.test(String(val || ''))) return false;
      }
    } else if (String(val) !== String(cond)) {
      return false;
    }
  }
  return true;
};

const makeChain = (items) => {
  let result = [...items];
  let skipN = 0;
  let limitN = result.length;
  const chain = {
    sort: () => chain,
    skip: (n) => {
      skipN = n;
      return chain;
    },
    limit: (n) => {
      limitN = n;
      return chain;
    },
    then: (resolve, reject) =>
      Promise.resolve(result.slice(skipN, skipN + limitN)).then(resolve, reject),
  };
  return chain;
};

describe('Jobs, Notifications & Monitoring APIs', () => {
  let app;
  let companiesStore;
  let jobsStore;
  let notificationsStore;
  let logsStore;

  const userAId = new mongoose.Types.ObjectId('507f1f77bcf86cd799439011');
  const userBId = new mongoose.Types.ObjectId('507f1f77bcf86cd799439022');
  const companyAId = new mongoose.Types.ObjectId('507f1f77bcf86cd799439033');

  const origUserFindById = User.findById;
  const origCompanyFind = Company.find;
  const origCompanyFindOne = Company.findOne;
  const origJobFind = Job.find;
  const origJobFindOne = Job.findOne;
  const origJobCount = Job.countDocuments;
  const origNotifFind = Notification.find;
  const origNotifFindOne = Notification.findOne;
  const origNotifCount = Notification.countDocuments;
  const origNotifUpdateMany = Notification.updateMany;
  const origLogFind = MonitoringLog.find;
  const origLogCount = MonitoringLog.countDocuments;

  const cookieFor = (uid) =>
    `${AUTH_COOKIE_NAME}=${jwt.sign({ sub: uid.toString() }, process.env.JWT_SECRET, { expiresIn: '1d' })}`;

  beforeEach(() => {
    app = createApp();
    companiesStore = [
      {
        _id: companyAId,
        userId: userAId,
        companyName: 'Brain Station 23',
        website: 'https://brainstation-23.com',
        careerPageUrl: 'https://brainstation-23.com/careers',
        linkedinUrl: 'https://www.linkedin.com/company/brain-station-23/',
        category: 'IT Outsourcing',
        monitoringEnabled: false,
        monitoringSources: ['website', 'linkedin'],
      },
    ];
    companiesStore[0].save = async () => companiesStore[0];

    jobsStore = [
      {
        _id: new mongoose.Types.ObjectId('507f1f77bcf86cd799439044'),
        userId: userAId,
        companyId: companyAId,
        jobTitle: 'Backend Node.js Developer',
        jobUrl: 'https://brainstation-23.com/careers/node',
        source: 'website',
        location: 'Dhaka',
        status: 'active',
        firstDetectedAt: new Date(),
        save: async () => jobsStore[0],
        deleteOne: async () => {
          jobsStore.splice(0, 1);
        },
      },
    ];

    notificationsStore = [
      {
        _id: new mongoose.Types.ObjectId('507f1f77bcf86cd799439055'),
        userId: userAId,
        jobId: jobsStore[0]._id,
        companyId: companyAId,
        title: 'New Job at Brain Station 23',
        message: 'Backend Node.js Developer detected via website.',
        jobUrl: jobsStore[0].jobUrl,
        type: 'new_job',
        isRead: false,
        createdAt: new Date(),
        save: async () => notificationsStore[0],
      },
    ];

    logsStore = [
      {
        _id: new mongoose.Types.ObjectId('507f1f77bcf86cd799439066'),
        companyId: companyAId,
        userId: userAId,
        source: 'all',
        triggeredBy: 'manual',
        startedAt: new Date(),
        completedAt: new Date(),
        status: 'success',
        jobsFound: 1,
        newJobs: 1,
        errorMessage: '',
        sourceResults: [{ source: 'website', status: 'success', jobsFound: 1, newJobs: 1 }],
      },
    ];

    User.findById = async (id) => ({
      _id: id,
      name: 'Test User',
      email: 'test@example.com',
    });

    Company.find = async (filter = {}) =>
      companiesStore.filter((c) => matchesSimpleFilter(c, filter));
    Company.findOne = async (filter = {}) =>
      companiesStore.find((c) => matchesSimpleFilter(c, filter)) || null;

    Job.find = (filter = {}) =>
      makeChain(jobsStore.filter((j) => matchesSimpleFilter(j, filter)));
    Job.countDocuments = async (filter = {}) =>
      jobsStore.filter((j) => matchesSimpleFilter(j, filter)).length;
    Job.findOne = async (filter = {}) =>
      jobsStore.find((j) => matchesSimpleFilter(j, filter)) || null;

    Notification.find = (filter = {}) =>
      makeChain(notificationsStore.filter((n) => matchesSimpleFilter(n, filter)));
    Notification.countDocuments = async (filter = {}) =>
      notificationsStore.filter((n) => matchesSimpleFilter(n, filter)).length;
    Notification.findOne = async (filter = {}) =>
      notificationsStore.find((n) => matchesSimpleFilter(n, filter)) || null;
    Notification.updateMany = async (filter = {}, update = {}) => {
      let modifiedCount = 0;
      notificationsStore.forEach((n) => {
        if (matchesSimpleFilter(n, filter)) {
          Object.assign(n, update.$set || {});
          modifiedCount += 1;
        }
      });
      return { modifiedCount };
    };

    MonitoringLog.find = (filter = {}) =>
      makeChain(logsStore.filter((l) => matchesSimpleFilter(l, filter)));
    MonitoringLog.countDocuments = async (filter = {}) =>
      logsStore.filter((l) => matchesSimpleFilter(l, filter)).length;
  });

  afterEach(() => {
    User.findById = origUserFindById;
    Company.find = origCompanyFind;
    Company.findOne = origCompanyFindOne;
    Job.find = origJobFind;
    Job.findOne = origJobFindOne;
    Job.countDocuments = origJobCount;
    Notification.find = origNotifFind;
    Notification.findOne = origNotifFindOne;
    Notification.countDocuments = origNotifCount;
    Notification.updateMany = origNotifUpdateMany;
    MonitoringLog.find = origLogFind;
    MonitoringLog.countDocuments = origLogCount;
  });

  it('lists, filters, archives, and enforces ownership on /api/jobs', async () => {
    assert.equal((await request(app).get('/api/jobs')).status, 401);

    const listRes = await request(app)
      .get('/api/jobs?q=node&source=website')
      .set('Cookie', cookieFor(userAId));
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.jobs.length, 1);
    assert.equal(listRes.body.jobs[0].companyName, 'Brain Station 23');

    const detailRes = await request(app)
      .get(`/api/jobs/${jobsStore[0]._id}`)
      .set('Cookie', cookieFor(userAId));
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.job.jobTitle, 'Backend Node.js Developer');
    assert.equal(detailRes.body.job.companyName, 'Brain Station 23');

    const otherDetailRes = await request(app)
      .get(`/api/jobs/${jobsStore[0]._id}`)
      .set('Cookie', cookieFor(userBId));
    assert.equal(otherDetailRes.status, 404);

    // User B cannot archive User A's job
    const forbidden = await request(app)
      .patch(`/api/jobs/${jobsStore[0]._id}`)
      .set('Cookie', cookieFor(userBId))
      .send({ status: 'archived' });
    assert.equal(forbidden.status, 404);

    // User A archives and deletes job
    const archiveRes = await request(app)
      .patch(`/api/jobs/${jobsStore[0]._id}`)
      .set('Cookie', cookieFor(userAId))
      .send({ status: 'archived' });
    assert.equal(archiveRes.status, 200);
    assert.equal(archiveRes.body.job.status, 'archived');

    const delRes = await request(app)
      .delete(`/api/jobs/${jobsStore[0]._id}`)
      .set('Cookie', cookieFor(userAId));
    assert.equal(delRes.status, 200);
    assert.equal(jobsStore.length, 0);
  });

  it('supports unread counts, mark-read, mark-all-read, and ownership checks on /api/notifications', async () => {
    const countRes = await request(app)
      .get('/api/notifications/unread-count')
      .set('Cookie', cookieFor(userAId));
    assert.equal(countRes.status, 200);
    assert.equal(countRes.body.unreadCount, 1);

    // User B cannot mark User A's notification read
    const otherRes = await request(app)
      .patch(`/api/notifications/${notificationsStore[0]._id}/read`)
      .set('Cookie', cookieFor(userBId));
    assert.equal(otherRes.status, 404);

    const readRes = await request(app)
      .patch(`/api/notifications/${notificationsStore[0]._id}/read`)
      .set('Cookie', cookieFor(userAId));
    assert.equal(readRes.status, 200);
    assert.equal(readRes.body.notification.isRead, true);

    notificationsStore[0].isRead = false;
    const readAllRes = await request(app)
      .patch('/api/notifications/read-all')
      .set('Cookie', cookieFor(userAId));
    assert.equal(readAllRes.status, 200);
    assert.equal(readAllRes.body.modifiedCount, 1);
    assert.equal(notificationsStore[0].isRead, true);
  });

  it('toggles monitoring config and retrieves monitoring logs and config', async () => {
    const toggleRes = await request(app)
      .patch(`/api/companies/${companyAId}/monitoring`)
      .set('Cookie', cookieFor(userAId))
      .send({
        monitoringEnabled: true,
        careerPageUrl: 'https://brainstation-23.com/jobs',
      });

    assert.equal(toggleRes.status, 200);
    assert.equal(toggleRes.body.company.monitoringEnabled, true);
    assert.equal(toggleRes.body.company.careerPageUrl, 'https://brainstation-23.com/jobs');

    const logsRes = await request(app)
      .get('/api/monitoring/logs')
      .set('Cookie', cookieFor(userAId));
    assert.equal(logsRes.status, 200);
    assert.equal(logsRes.body.logs.length, 1);
    assert.equal(logsRes.body.logs[0].companyName, 'Brain Station 23');

    const configRes = await request(app)
      .get('/api/monitoring/config')
      .set('Cookie', cookieFor(userAId));
    assert.equal(configRes.status, 200);
    assert.equal(configRes.body.timezone, 'Asia/Dhaka');
    assert.equal(configRes.body.schedulerMode, 'node-cron');
  });

  it('protects GET /api/monitoring/cron with CRON_SECRET and runs when authorized', async () => {
    const prevCronSecret = process.env.CRON_SECRET;
    try {
      delete process.env.CRON_SECRET;
      const unconfiguredRes = await request(app).get('/api/monitoring/cron');
      assert.equal(unconfiguredRes.status, 503);

      process.env.CRON_SECRET = 'super-secret-cron-token-123';
      const unauthorizedRes = await request(app)
        .get('/api/monitoring/cron')
        .set('Authorization', 'Bearer wrong-token');
      assert.equal(unauthorizedRes.status, 401);

      const authorizedRes = await request(app)
        .get('/api/monitoring/cron')
        .set('Authorization', 'Bearer super-secret-cron-token-123');
      assert.equal(authorizedRes.status, 200);
      assert.equal(authorizedRes.body.skipped, true);
    } finally {
      if (prevCronSecret === undefined) {
        delete process.env.CRON_SECRET;
      } else {
        process.env.CRON_SECRET = prevCronSecret;
      }
    }
  });
});
