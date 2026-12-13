import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { prisma, resetDatabase } from '../helpers/db.js';
import {
  createTestApp,
  createUserDirectly,
  DEFAULT_PASSWORD,
  readRefreshCookie,
  registerUser,
  signIn,
} from '../helpers/app.js';

const app = createTestApp();

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /api/v1/auth/register', () => {
  it('creates a customer and never returns the password hash', async () => {
    const { response } = await registerUser(app.api, { email: 'Pola@Example.com' });

    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe('pola@example.com');
    expect(response.body.user.role).toBe('CUSTOMER');
    expect(response.body.user.status).toBe('ACTIVE');
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    expect(JSON.stringify(response.body)).not.toContain(DEFAULT_PASSWORD);
  });

  it('stores a bcrypt hash, not the password', async () => {
    const { email } = await registerUser(app.api);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });

    expect(user.passwordHash).toMatch(/^\$2[aby]\$\d{2}\$/);
    expect(user.passwordHash).not.toContain(DEFAULT_PASSWORD);
  });

  it('rejects a second account for the same email, whatever the letter case', async () => {
    await registerUser(app.api, { email: 'same@example.com' });
    const second = await app.api
      .post('/api/v1/auth/register')
      .send({ name: 'Someone Else', email: 'SAME@example.com', password: DEFAULT_PASSWORD });

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('EMAIL_TAKEN');
    expect(await prisma.user.count()).toBe(1);
  });

  it('rejects a short password with a per-field message', async () => {
    const { response } = await registerUser(app.api, { password: 'short1' });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_FAILED');
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'body.password' })]),
    );
    expect(await prisma.user.count()).toBe(0);
  });

  it('rejects an invalid email and an invalid phone', async () => {
    const response = await app.api.post('/api/v1/auth/register').send({
      name: 'Pola',
      email: 'not-an-email',
      password: DEFAULT_PASSWORD,
      phone: 'abc',
    });

    expect(response.status).toBe(422);
    const paths = (response.body.error.details as Array<{ path: string }>).map((d) => d.path);
    expect(paths).toContain('body.email');
    expect(paths).toContain('body.phone');
  });
});

describe('POST /api/v1/auth/login', () => {
  it('returns an access token and an httpOnly refresh cookie', async () => {
    const { email } = await registerUser(app.api);
    const { response, setCookieHeader, accessToken } = await signIn(app.api, email);

    expect(response.status).toBe(200);
    expect(accessToken).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(response.body.expiresIn).toBe(900);
    expect(setCookieHeader).toContain('HttpOnly');
    expect(setCookieHeader).toContain('Path=/api/v1/auth');
    expect(setCookieHeader).toContain('SameSite=Lax');
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
  });

  it('stores only the SHA-256 hash of the refresh token', async () => {
    const { email } = await registerUser(app.api);
    const { refreshToken } = await signIn(app.api, email);

    const stored = await prisma.refreshToken.findMany();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.tokenHash).not.toBe(refreshToken);
    expect(stored[0]?.tokenHash).toBe(createHash('sha256').update(refreshToken).digest('hex'));
  });

  it('rejects a wrong password', async () => {
    const { email } = await registerUser(app.api);
    const { response } = await signIn(app.api, email, 'WrongPassword1');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('answers an unknown email exactly like a wrong password', async () => {
    const { email } = await registerUser(app.api);
    const known = await signIn(app.api, email, 'WrongPassword1');
    const unknown = await signIn(app.api, 'nobody@example.com', 'WrongPassword1');

    expect(unknown.response.status).toBe(known.response.status);
    expect(unknown.response.body.error.code).toBe(known.response.body.error.code);
    expect(unknown.response.body.error.message).toBe(known.response.body.error.message);
  });

  it('refuses a suspended account', async () => {
    await createUserDirectly({
      email: 'suspended@example.com',
      password: DEFAULT_PASSWORD,
      status: 'SUSPENDED',
    });

    const { response } = await signIn(app.api, 'suspended@example.com');
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('requires a verified email when that setting is on', async () => {
    const strict = createTestApp({ REQUIRE_EMAIL_VERIFICATION: 'true' });
    await createUserDirectly({ email: 'unverified@example.com', password: DEFAULT_PASSWORD });

    const blocked = await signIn(strict.api, 'unverified@example.com');
    expect(blocked.response.status).toBe(403);
    expect(blocked.response.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    await prisma.user.update({
      where: { email: 'unverified@example.com' },
      data: { emailVerifiedAt: new Date() },
    });

    const allowed = await signIn(strict.api, 'unverified@example.com');
    expect(allowed.response.status).toBe(200);
  });
});

describe('POST /api/v1/auth/refresh', () => {
  it('rotates the refresh token and links the new one to the old one', async () => {
    const { email } = await registerUser(app.api);
    const first = await signIn(app.api, email);

    const refreshed = await app.api
      .post('/api/v1/auth/refresh')
      .set('Cookie', first.cookiePair);

    expect(refreshed.status).toBe(200);
    expect(refreshed.body.accessToken).toBeTruthy();

    const secondCookie = readRefreshCookie(refreshed).cookiePair;
    expect(secondCookie).not.toBe(first.cookiePair);

    const rows = await prisma.refreshToken.findMany({ orderBy: { createdAt: 'asc' } });
    expect(rows).toHaveLength(2);
    expect(rows[0]?.usedAt).not.toBeNull();
    expect(rows[1]?.usedAt).toBeNull();
    expect(rows[1]?.parentId).toBe(rows[0]?.id);
    expect(rows[0]?.familyId).toBe(rows[1]?.familyId);
  });

  it('treats a reused token as a leak and ends the whole session', async () => {
    const { email } = await registerUser(app.api);
    const first = await signIn(app.api, email);

    const rotated = await app.api.post('/api/v1/auth/refresh').set('Cookie', first.cookiePair);
    const secondCookie = readRefreshCookie(rotated).cookiePair;

    const replay = await app.api.post('/api/v1/auth/refresh').set('Cookie', first.cookiePair);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    // The token that was legitimately issued is dead too: that is the point.
    const afterReplay = await app.api
      .post('/api/v1/auth/refresh')
      .set('Cookie', secondCookie);
    expect(afterReplay.status).toBe(401);

    const live = await prisma.refreshToken.count({ where: { revokedAt: null } });
    expect(live).toBe(0);
  });

  it('rejects a missing, unknown or expired refresh token', async () => {
    const missing = await app.api.post('/api/v1/auth/refresh');
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe('INVALID_REFRESH_TOKEN');

    const unknown = await app.api
      .post('/api/v1/auth/refresh')
      .set('Cookie', 'nx_refresh=not-a-real-token');
    expect(unknown.status).toBe(401);

    const { email } = await registerUser(app.api);
    const session = await signIn(app.api, email);
    await prisma.refreshToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1_000) } });

    const expired = await app.api
      .post('/api/v1/auth/refresh')
      .set('Cookie', session.cookiePair);
    expect(expired.status).toBe(401);
    expect(expired.body.error.code).toBe('INVALID_REFRESH_TOKEN');
  });
});

describe('POST /api/v1/auth/logout', () => {
  it('ends the session, clears the cookie and makes the refresh token useless', async () => {
    const { email } = await registerUser(app.api);
    const session = await signIn(app.api, email);

    const logout = await app.api.post('/api/v1/auth/logout').set('Cookie', session.cookiePair);
    expect(logout.status).toBe(204);
    expect(readRefreshCookie(logout).setCookieHeader).toMatch(/nx_refresh=;|nx_refresh=$/);

    const afterLogout = await app.api
      .post('/api/v1/auth/refresh')
      .set('Cookie', session.cookiePair);
    expect(afterLogout.status).toBe(401);
  });

  it('succeeds even with no cookie at all', async () => {
    const logout = await app.api.post('/api/v1/auth/logout');
    expect(logout.status).toBe(204);
  });
});

describe('POST /api/v1/auth/logout-all', () => {
  it('ends every session of that user and nobody else', async () => {
    const first = await registerUser(app.api, { email: 'one@example.com' });
    const other = await registerUser(app.api, { email: 'two@example.com' });

    const sessionA = await signIn(app.api, first.email);
    const sessionB = await signIn(app.api, first.email);
    const sessionOther = await signIn(app.api, other.email);

    const response = await app.api
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${sessionA.accessToken}`);
    expect(response.status).toBe(204);

    for (const session of [sessionA, sessionB]) {
      const attempt = await app.api
        .post('/api/v1/auth/refresh')
        .set('Cookie', session.cookiePair);
      expect(attempt.status).toBe(401);
    }

    const untouched = await app.api
      .post('/api/v1/auth/refresh')
      .set('Cookie', sessionOther.cookiePair);
    expect(untouched.status).toBe(200);
  });
});

describe('GET /api/v1/me', () => {
  it('returns the signed-in user', async () => {
    const { email } = await registerUser(app.api);
    const session = await signIn(app.api, email);

    const response = await app.api
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${session.accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.user.email).toBe(email);
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
  });

  it('refuses a missing, tampered or expired access token', async () => {
    const { email } = await registerUser(app.api);
    const session = await signIn(app.api, email);

    const missing = await app.api.get('/api/v1/me');
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe('UNAUTHENTICATED');

    const token = session.accessToken ?? '';
    const tampered = `${token.slice(0, -2)}${token.endsWith('aa') ? 'bb' : 'aa'}`;
    const bad = await app.api.get('/api/v1/me').set('Authorization', `Bearer ${tampered}`);
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('INVALID_TOKEN');

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const expired = jwt.sign(
      { role: 'CUSTOMER', sid: randomUUID() },
      process.env.JWT_ACCESS_SECRET ?? '',
      {
        subject: user.id,
        issuer: 'nexastore-api',
        audience: 'nexastore-clients',
        algorithm: 'HS256',
        expiresIn: -60,
      },
    );
    const expiredResponse = await app.api
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${expired}`);
    expect(expiredResponse.status).toBe(401);
    expect(expiredResponse.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('stops working as soon as the account is suspended', async () => {
    const { email } = await registerUser(app.api);
    const session = await signIn(app.api, email);

    await prisma.user.update({ where: { email }, data: { status: 'SUSPENDED' } });

    const response = await app.api
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${session.accessToken}`);
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });
});

describe('cross-cutting behaviour', () => {
  it('answers an unknown route with the shared error envelope', async () => {
    const response = await app.api.get('/api/v1/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(response.body.requestId).toBe(response.headers['x-request-id']);
  });

  it('reports malformed JSON as a client error, not a crash', async () => {
    const response = await app.api
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": ');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('MALFORMED_JSON');
  });

  it('rate limits repeated sign-in attempts', async () => {
    const limited = createTestApp({ AUTH_RATE_LIMIT_MAX: '3' });
    await createUserDirectly({ email: 'limit@example.com', password: DEFAULT_PASSWORD });

    const statuses: number[] = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await limited.api
        .post('/api/v1/auth/login')
        .send({ email: 'limit@example.com', password: 'WrongPassword1' });
      statuses.push(response.status);
    }

    expect(statuses.slice(0, 3)).toEqual([401, 401, 401]);
    expect(statuses[3]).toBe(429);
  });

  it('sets security headers and answers CORS only for known origins', async () => {
    const allowed = await app.api
      .get('/health/live')
      .set('Origin', 'http://localhost:5173');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(allowed.headers['x-content-type-options']).toBe('nosniff');

    const denied = await app.api.get('/health/live').set('Origin', 'https://evil.example');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('reports readiness from a real database query', async () => {
    const response = await app.api.get('/health/ready');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ready' });
  });
});
