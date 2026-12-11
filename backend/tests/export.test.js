process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-only-for-automated-tests-32chars';

import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import * as XLSX from 'xlsx';

import { createApp } from '../src/app.js';
import User from '../src/models/User.js';
import Company from '../src/models/Company.js';
import { AUTH_COOKIE_NAME } from '../src/config/constants.js';
import { buildCompaniesWorkbookBuffer } from '../src/services/excelExportService.js';

const binaryParser = (res, callback) => {
  const chunks = [];
  res.on('data', (chunk) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
};

const matchesFilter = (doc, filter) => {
  for (const [key, condition] of Object.entries(filter)) {
    const val = doc[key];
    if (condition && typeof condition === 'object' && !(condition instanceof mongoose.Types.ObjectId)) {
      if (condition.$regex !== undefined) {
        const regex = new RegExp(condition.$regex, condition.$options || '');
        if (!regex.test(String(val || ''))) return false;
      }
      if ('$ne' in condition && val === condition.$ne) return false;
    } else if (condition === null) {
      if (val !== null && val !== undefined) return false;
    } else if (String(val) !== String(condition)) {
      return false;
    }
  }
  return true;
};

describe('Excel Export Service & GET /api/companies/export', () => {
  let app;
  let companiesStore;

  const userAId = new mongoose.Types.ObjectId('507f1f77bcf86cd799439011');
  const userBId = new mongoose.Types.ObjectId('507f1f77bcf86cd799439022');
  const originalUserFindById = User.findById;
  const originalCompanyFind = Company.find;

  const authCookie = (uid) => {
    const token = jwt.sign({ sub: uid.toString() }, process.env.JWT_SECRET, {
      expiresIn: '1d',
    });
    return `${AUTH_COOKIE_NAME}=${token}`;
  };

  beforeEach(() => {
    app = createApp();
    companiesStore = [
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userAId,
        companyName: 'Brain Station 23',
        website: 'https://brainstation-23.com',
        linkedinUrl: 'https://www.linkedin.com/company/brain-station-23/',
        category: 'IT Outsourcing',
        location: 'Dhaka, Bangladesh',
        isFavorite: true,
        lastCheckedAt: new Date('2026-12-01T10:00:00.000Z'),
        notes: 'Large engineering team',
        createdAt: new Date('2026-11-15T08:00:00.000Z'),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userAId,
        companyName: 'Acme SaaS BD',
        website: 'https://acmesaas.bd',
        linkedinUrl: '',
        category: 'SaaS',
        location: 'Dhaka, Bangladesh',
        isFavorite: false,
        lastCheckedAt: null,
        notes: '',
        createdAt: new Date('2026-11-20T08:00:00.000Z'),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userBId,
        companyName: 'Private User B Co',
        website: 'https://private-b.example.com',
        linkedinUrl: '',
        category: 'SaaS',
        location: 'Sylhet',
        isFavorite: true,
        lastCheckedAt: null,
        notes: 'Should never appear in User A export',
        createdAt: new Date('2026-11-25T08:00:00.000Z'),
      },
    ];

    User.findById = async (id) =>
      id.toString() === userAId.toString()
        ? { _id: userAId, name: 'User A', email: 'a@example.com' }
        : null;

    Company.find = (filter = {}) => {
      const matched = companiesStore.filter((doc) => matchesFilter(doc, filter));
      let result = [...matched];
      const chain = {
        sort: () => chain,
        then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
      };
      return chain;
    };
  });

  afterEach(() => {
    User.findById = originalUserFindById;
    Company.find = originalCompanyFind;
  });

  it('requires authentication', async () => {
    const res = await request(app).get('/api/companies/export');
    assert.equal(res.status, 401);
  });

  it('builds valid .xlsx workbook even with zero companies', () => {
    const buffer = buildCompaniesWorkbookBuffer([]);
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    assert.deepEqual(workbook.SheetNames, ['Companies']);
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets.Companies, { header: 1 });
    assert.equal(rows.length, 1); // Headers only
    assert.equal(rows[0][0], 'Company Name');
    assert.equal(rows[0][9], 'Date Added');
  });

  it('exports all owned companies to .xlsx with expected columns and values', async () => {
    const res = await request(app)
      .get('/api/companies/export')
      .set('Cookie', authCookie(userAId))
      .buffer(true)
      .parse(binaryParser);

    assert.equal(res.status, 200);
    assert.equal(
      res.headers['content-type'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    assert.match(
      res.headers['content-disposition'],
      /^attachment; filename="devcompany-bd-companies-\d{4}-\d{2}-\d{2}\.xlsx"$/
    );

    const workbook = XLSX.read(res.body, { type: 'buffer' });
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets.Companies);
    assert.equal(rows.length, 2);
    assert.equal(rows[0]['Company Name'], 'Brain Station 23');
    assert.equal(rows[0].Favorite, 'Yes');
    assert.equal(rows[0]['Check Status'], 'Checked');
    assert.equal(rows[0]['Last Checked'], '2026-12-01');
    assert.equal(rows[0]['Date Added'], '2026-11-15');
    assert.equal(rows[1]['Company Name'], 'Acme SaaS BD');
    assert.equal(rows[1].Favorite, 'No');
    assert.equal(rows[1]['Check Status'], 'Not Checked');
  });

  it('exports only filtered companies when query filters are provided', async () => {
    const res = await request(app)
      .get('/api/companies/export?category=SaaS')
      .set('Cookie', authCookie(userAId))
      .buffer(true)
      .parse(binaryParser);

    assert.equal(res.status, 200);
    const workbook = XLSX.read(res.body, { type: 'buffer' });
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets.Companies);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]['Company Name'], 'Acme SaaS BD');
  });
});
