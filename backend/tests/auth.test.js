process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-only-for-automated-tests-32chars';

import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcryptjs';

import appDefault, { createApp } from '../src/app.js';
import User from '../src/models/User.js';
import { AUTH_COOKIE_NAME } from '../src/config/constants.js';

const makeUserDoc = ({ id = '507f1f77bcf86cd799439011', name, email, passwordHash }) => {
  const now = new Date();
  return {
    _id: id,
    name,
    email,
    passwordHash,
    createdAt: now,
    updatedAt: now,
  };
};

describe('Health and Authentication API', () => {
  let app;
  let usersStore;
  const originalFindOne = User.findOne;
  const originalCreate = User.create;
  const originalFindById = User.findById;

  beforeEach(() => {
    app = createApp();
    usersStore = [];

    User.findOne = (query) => {
      const match = usersStore.find((u) => u.email === query.email) || null;
      return {
        select: () => Promise.resolve(match),
        then: (resolve, reject) => Promise.resolve(match).then(resolve, reject),
      };
    };

    User.create = async (doc) => {
      const created = makeUserDoc({
        id: `507f1f77bcf86cd79943901${usersStore.length + 1}`,
        name: doc.name,
        email: doc.email,
        passwordHash: doc.passwordHash,
      });
      usersStore.push(created);
      return created;
    };

    User.findById = async (id) =>
      usersStore.find((u) => u._id.toString() === id.toString()) || null;
  });

  afterEach(() => {
    User.findOne = originalFindOne;
    User.create = originalCreate;
    User.findById = originalFindById;
  });

  it('exports default Express app function and responds on GET / and GET /api/health', async () => {
    assert.equal(typeof appDefault, 'function');

    const rootRes = await request(appDefault).get('/');
    assert.equal(rootRes.status, 200);
    assert.equal(rootRes.body.status, 'ok');

    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.service, 'devcompany-bd-backend');
  });

  it('POST /api/auth/register creates user, hashes password, and sets HttpOnly cookie', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Saiful Islam',
      email: 'Saiful@Example.com',
      password: 'Password123!',
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.user.email, 'saiful@example.com');
    assert.equal(res.body.user.passwordHash, undefined);
    assert.equal(usersStore.length, 1);
    assert.notEqual(usersStore[0].passwordHash, 'Password123!');
    assert.equal(await bcrypt.compare('Password123!', usersStore[0].passwordHash), true);

    const setCookie = res.headers['set-cookie'] || [];
    assert.ok(setCookie.some((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`) && c.includes('HttpOnly')));
  });

  it('POST /api/auth/register rejects duplicate email and invalid input', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'User One',
      email: 'dup@example.com',
      password: 'Password123!',
    });

    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'User Two',
      email: 'dup@example.com',
      password: 'Password123!',
    });
    assert.equal(dupRes.status, 409);

    const badRes = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });
    assert.equal(badRes.status, 400);
  });

  it('POST /api/auth/login verifies credentials, GET /api/auth/me returns user, and POST /api/auth/logout clears cookie', async () => {
    const agent = request.agent(app);

    await agent.post('/api/auth/register').send({
      name: 'Dev User',
      email: 'dev@example.com',
      password: 'StrongPassword99',
    });

    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'dev@example.com',
      password: 'WrongPassword',
    });
    assert.equal(badLogin.status, 401);

    const loginRes = await agent.post('/api/auth/login').send({
      email: 'dev@example.com',
      password: 'StrongPassword99',
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.user.email, 'dev@example.com');

    const meRes = await agent.get('/api/auth/me');
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.name, 'Dev User');

    const logoutRes = await agent.post('/api/auth/logout');
    assert.equal(logoutRes.status, 200);

    const unauthMe = await agent.get('/api/auth/me');
    assert.equal(unauthMe.status, 401);
  });

  it('GET /api/auth/me rejects missing or invalid token and returns CORS headers for allowed origin', async () => {
    const missingRes = await request(app)
      .get('/api/auth/me')
      .set('Origin', 'https://dev-company-bd-15rs.vercel.app');
    assert.equal(missingRes.status, 401);
    assert.equal(
      missingRes.headers['access-control-allow-origin'],
      'https://dev-company-bd-15rs.vercel.app'
    );
    assert.equal(missingRes.headers['access-control-allow-credentials'], 'true');

    const preflightRes = await request(app)
      .options('/api/auth/login')
      .set('Origin', 'https://dev-company-bd-15rs.vercel.app')
      .set('Access-Control-Request-Method', 'POST');
    assert.equal(preflightRes.status, 204);
    assert.equal(
      preflightRes.headers['access-control-allow-origin'],
      'https://dev-company-bd-15rs.vercel.app'
    );

    const badTokenRes = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `${AUTH_COOKIE_NAME}=invalid.jwt.token`);
    assert.equal(badTokenRes.status, 401);
  });
});
