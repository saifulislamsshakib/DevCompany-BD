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
import { AUTH_COOKIE_NAME, COMPANY_CATEGORIES } from '../src/config/constants.js';

const matchesFilter = (doc, filter) => {
  for (const [key, condition] of Object.entries(filter)) {
    if (key === '$or') {
      const anyMatched = condition.some((branch) => matchesFilter(doc, branch));
      if (!anyMatched) return false;
      continue;
    }

    const val = doc[key];
    if (condition && typeof condition === 'object' && !(condition instanceof mongoose.Types.ObjectId) && !(condition instanceof Date)) {
      if (condition.$regex !== undefined) {
        const regex = new RegExp(condition.$regex, condition.$options || '');
        if (!regex.test(String(val || ''))) return false;
      }
      if ('$ne' in condition) {
        if (val === condition.$ne) return false;
      }
      if ('$lt' in condition) {
        if (!val || new Date(val) >= new Date(condition.$lt)) return false;
      }
    } else if (condition === null) {
      if (val !== null && val !== undefined) return false;
    } else if (String(val) !== String(condition)) {
      return false;
    }
  }
  return true;
};

const sortDocs = (docs, sortSpec = {}) => {
  const entries = Object.entries(sortSpec);
  return [...docs].sort((a, b) => {
    for (const [field, dir] of entries) {
      const av = a[field] ?? '';
      const bv = b[field] ?? '';
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
    }
    return 0;
  });
};

describe('Company Directory CRUD, Filters, Favourites & Check Tracking API', () => {
  let app;
  let usersStore;
  let companiesStore;

  const originalUserFindById = User.findById;
  const originalCompanyFind = Company.find;
  const originalCompanyFindOne = Company.findOne;
  const originalCompanyCount = Company.countDocuments;
  const originalCompanyCreate = Company.create;

  const userAId = new mongoose.Types.ObjectId('507f1f77bcf86cd799439011');
  const userBId = new mongoose.Types.ObjectId('507f1f77bcf86cd799439022');

  const signCookieFor = (userId) => {
    const token = jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET, {
      expiresIn: '1d',
    });
    return `${AUTH_COOKIE_NAME}=${token}`;
  };

  const attachCompanyMethods = (doc) => {
    doc.save = async () => {
      doc.updatedAt = new Date();
      return doc;
    };
    doc.deleteOne = async () => {
      companiesStore = companiesStore.filter(
        (c) => c._id.toString() !== doc._id.toString()
      );
    };
    return doc;
  };

  beforeEach(() => {
    app = createApp();
    usersStore = [
      { _id: userAId, name: 'User A', email: 'a@example.com' },
      { _id: userBId, name: 'User B', email: 'b@example.com' },
    ];
    companiesStore = [];

    User.findById = async (id) =>
      usersStore.find((u) => u._id.toString() === id.toString()) || null;

    Company.find = (filter = {}) => {
      const matched = companiesStore.filter((doc) => matchesFilter(doc, filter));
      let result = [...matched];
      let skipCount = 0;
      let limitCount = result.length;

      const chain = {
        sort: (sortSpec) => {
          result = sortDocs(result, sortSpec);
          return chain;
        },
        skip: (n) => {
          skipCount = n;
          return chain;
        },
        limit: (n) => {
          limitCount = n;
          return chain;
        },
        then: (resolve, reject) =>
          Promise.resolve(result.slice(skipCount, skipCount + limitCount)).then(
            resolve,
            reject
          ),
      };
      return chain;
    };

    Company.countDocuments = async (filter = {}) =>
      companiesStore.filter((doc) => matchesFilter(doc, filter)).length;

    Company.findOne = async (filter = {}) =>
      companiesStore.find((doc) => matchesFilter(doc, filter)) || null;

    Company.create = async (payload) => {
      const now = new Date();
      const doc = attachCompanyMethods({
        _id: new mongoose.Types.ObjectId(),
        userId: payload.userId,
        companyName: payload.companyName,
        website: payload.website ?? '',
        linkedinUrl: payload.linkedinUrl ?? '',
        category: payload.category ?? 'Software Development',
        location: payload.location ?? '',
        isFavorite: payload.isFavorite ?? false,
        lastCheckedAt: payload.lastCheckedAt ?? null,
        notes: payload.notes ?? '',
        createdAt: now,
        updatedAt: now,
      });
      companiesStore.push(doc);
      return doc;
    };
  });

  afterEach(() => {
    User.findById = originalUserFindById;
    Company.find = originalCompanyFind;
    Company.findOne = originalCompanyFindOne;
    Company.countDocuments = originalCompanyCount;
    Company.create = originalCompanyCreate;
  });

  it('rejects unauthenticated requests to /api/companies', async () => {
    const res = await request(app).get('/api/companies');
    assert.equal(res.status, 401);
  });

  it('GET /api/companies/categories returns predefined categories', async () => {
    const res = await request(app)
      .get('/api/companies/categories')
      .set('Cookie', signCookieFor(userAId));

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.categories, COMPANY_CATEGORIES);
  });

  it('POST /api/companies creates a company and rejects invalid payloads', async () => {
    const badRes = await request(app)
      .post('/api/companies')
      .set('Cookie', signCookieFor(userAId))
      .send({ website: 'javascript:alert(1)' });
    assert.equal(badRes.status, 400);

    const badLinkedinRes = await request(app)
      .post('/api/companies')
      .set('Cookie', signCookieFor(userAId))
      .send({
        companyName: 'Brain Station 23',
        linkedinUrl: 'https://example.com/not-linkedin',
      });
    assert.equal(badLinkedinRes.status, 400);

    const okRes = await request(app)
      .post('/api/companies')
      .set('Cookie', signCookieFor(userAId))
      .send({
        companyName: 'Brain Station 23',
        website: 'brainstation-23.com',
        linkedinUrl: 'https://www.linkedin.com/company/brain-station-23/',
        category: 'IT Outsourcing',
        location: 'Dhaka, Bangladesh',
        notes: 'Check backend roles',
      });

    assert.equal(okRes.status, 201);
    assert.equal(okRes.body.company.companyName, 'Brain Station 23');
    assert.equal(okRes.body.company.website, 'https://brainstation-23.com/');
    assert.equal(okRes.body.company.isChecked, false);
    assert.equal(okRes.body.company.lastCheckedAt, null);
  });

  it('prevents duplicate companies by name, normalized website host, or LinkedIn slug per user', async () => {
    const cookieA = signCookieFor(userAId);
    const cookieB = signCookieFor(userBId);

    await request(app).post('/api/companies').set('Cookie', cookieA).send({
      companyName: 'Enosis Solutions',
      website: 'https://www.enosisbd.com',
      linkedinUrl: 'https://www.linkedin.com/company/enosis-solutions/',
    });

    const dupByWebsite = await request(app).post('/api/companies').set('Cookie', cookieA).send({
      companyName: 'Enosis Different Name',
      website: 'http://enosisbd.com/careers',
    });
    assert.equal(dupByWebsite.status, 409);

    const dupByLinkedIn = await request(app).post('/api/companies').set('Cookie', cookieA).send({
      companyName: 'Another Name',
      linkedinUrl: 'https://linkedin.com/company/ENOSIS-SOLUTIONS',
    });
    assert.equal(dupByLinkedIn.status, 409);

    const dupByName = await request(app).post('/api/companies').set('Cookie', cookieA).send({
      companyName: 'enosis solutions',
    });
    assert.equal(dupByName.status, 409);

    // Another user can add the same company privately
    const userBCreate = await request(app).post('/api/companies').set('Cookie', cookieB).send({
      companyName: 'Enosis Solutions',
      website: 'https://www.enosisbd.com',
    });
    assert.equal(userBCreate.status, 201);
  });

  it('enforces record ownership across GET, PATCH, favorite, check, and DELETE', async () => {
    const cookieA = signCookieFor(userAId);
    const cookieB = signCookieFor(userBId);

    const created = await request(app).post('/api/companies').set('Cookie', cookieA).send({
      companyName: 'TigerIT Bangladesh',
      category: 'Software Development',
    });
    const id = created.body.company.id;

    // Invalid ID -> 400
    const invalidIdRes = await request(app)
      .get('/api/companies/not-an-object-id')
      .set('Cookie', cookieA);
    assert.equal(invalidIdRes.status, 400);

    // User B cannot view, update, favorite, check, or delete User A's company
    assert.equal((await request(app).get(`/api/companies/${id}`).set('Cookie', cookieB)).status, 404);
    assert.equal(
      (
        await request(app)
          .patch(`/api/companies/${id}`)
          .set('Cookie', cookieB)
          .send({ notes: 'hacked' })
      ).status,
      404
    );
    assert.equal(
      (await request(app).patch(`/api/companies/${id}/favorite`).set('Cookie', cookieB)).status,
      404
    );
    assert.equal(
      (await request(app).patch(`/api/companies/${id}/check`).set('Cookie', cookieB)).status,
      404
    );
    assert.equal(
      (await request(app).delete(`/api/companies/${id}`).set('Cookie', cookieB)).status,
      404
    );
  });

  it('supports search, filters (category, location, favorite, checkStatus), sorting, pagination, favorite toggle, check tracking, update, and delete', async () => {
    const cookieA = signCookieFor(userAId);

    const c1 = (
      await request(app).post('/api/companies').set('Cookie', cookieA).send({
        companyName: 'Alpha Tech BD',
        category: 'SaaS',
        location: 'Dhaka, Bangladesh',
        isFavorite: true,
      })
    ).body.company;

    const c2 = (
      await request(app).post('/api/companies').set('Cookie', cookieA).send({
        companyName: 'Beta Web Studio',
        category: 'Web Development',
        location: 'Chattogram, Bangladesh',
        isFavorite: false,
      })
    ).body.company;

    // Mark Alpha Tech as checked now, and Beta Web as checked 30 days ago (stale)
    const checkAlpha = await request(app)
      .patch(`/api/companies/${c1.id}/check`)
      .set('Cookie', cookieA)
      .send({});
    assert.equal(checkAlpha.status, 200);
    assert.equal(checkAlpha.body.company.isChecked, true);

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const checkBeta = await request(app)
      .patch(`/api/companies/${c2.id}/check`)
      .set('Cookie', cookieA)
      .send({ lastCheckedAt: thirtyDaysAgo });
    assert.equal(checkBeta.status, 200);

    // Toggle favorite on Beta Web
    const favBeta = await request(app)
      .patch(`/api/companies/${c2.id}/favorite`)
      .set('Cookie', cookieA);
    assert.equal(favBeta.status, 200);
    assert.equal(favBeta.body.company.isFavorite, true);

    // Search by name
    const searchRes = await request(app)
      .get('/api/companies?q=alpha')
      .set('Cookie', cookieA);
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.companies.length, 1);
    assert.equal(searchRes.body.companies[0].companyName, 'Alpha Tech BD');

    // Filter by category and location
    const filterRes = await request(app)
      .get('/api/companies?category=Web+Development&location=chattogram')
      .set('Cookie', cookieA);
    assert.equal(filterRes.body.companies.length, 1);
    assert.equal(filterRes.body.companies[0].id, c2.id);

    // Filter stale (not checked within 14 days)
    const staleRes = await request(app)
      .get('/api/companies?checkStatus=stale&staleDays=14')
      .set('Cookie', cookieA);
    assert.equal(staleRes.body.companies.length, 1);
    assert.equal(staleRes.body.companies[0].id, c2.id);

    // Sort by companyName asc + pagination
    const pagedRes = await request(app)
      .get('/api/companies?sortBy=companyName&sortOrder=asc&page=1&limit=1')
      .set('Cookie', cookieA);
    assert.equal(pagedRes.body.companies.length, 1);
    assert.equal(pagedRes.body.companies[0].companyName, 'Alpha Tech BD');
    assert.equal(pagedRes.body.pagination.total, 2);
    assert.equal(pagedRes.body.pagination.totalPages, 2);

    // Update company
    const updateRes = await request(app)
      .patch(`/api/companies/${c1.id}`)
      .set('Cookie', cookieA)
      .send({ notes: 'Hiring Node.js devs' });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.company.notes, 'Hiring Node.js devs');

    // Reset check date to null
    const resetCheck = await request(app)
      .patch(`/api/companies/${c1.id}/check`)
      .set('Cookie', cookieA)
      .send({ lastCheckedAt: null });
    assert.equal(resetCheck.body.company.isChecked, false);

    // Delete company
    const deleteRes = await request(app)
      .delete(`/api/companies/${c1.id}`)
      .set('Cookie', cookieA);
    assert.equal(deleteRes.status, 200);
    assert.equal(deleteRes.body.deletedId, c1.id);

    const afterDelete = await request(app)
      .get('/api/companies')
      .set('Cookie', cookieA);
    assert.equal(afterDelete.body.pagination.total, 1);
  });
});
