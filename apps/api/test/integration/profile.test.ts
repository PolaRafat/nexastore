import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma, resetDatabase } from '../helpers/db.js';
import { createTestApp } from '../helpers/app.js';
import { cookiePair, signInAsNewCustomer } from '../helpers/storefront.js';

const app = createTestApp();

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase();
});

describe('the profile', () => {
  it('changes the name and the phone, and shows the change on /me', async () => {
    const customer = await signInAsNewCustomer(app.api);

    const updated = await app.api
      .patch('/api/v1/me')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ name: 'عميل تجريبي', phone: '+201000000000' });

    expect(updated.status).toBe(200);
    expect(updated.body.user).toMatchObject({ name: 'عميل تجريبي', phone: '+201000000000' });

    const me = await app.api.get('/api/v1/me').set('Authorization', `Bearer ${customer.token}`);
    expect(me.body.user.name).toBe('عميل تجريبي');
  });

  it('clears the phone when asked for null', async () => {
    const customer = await signInAsNewCustomer(app.api);

    const updated = await app.api
      .patch('/api/v1/me')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ phone: null });

    expect(updated.body.user.phone).toBeNull();
  });

  it('refuses an empty change and a phone that is not a phone', async () => {
    const customer = await signInAsNewCustomer(app.api);

    expect(
      (await app.api.patch('/api/v1/me').set('Authorization', `Bearer ${customer.token}`).send({})).status,
    ).toBe(422);

    expect(
      (
        await app.api
          .patch('/api/v1/me')
          .set('Authorization', `Bearer ${customer.token}`)
          .send({ phone: 'not a number' })
      ).status,
    ).toBe(422);
  });

  it('never lets a customer promote themselves through the profile', async () => {
    const customer = await signInAsNewCustomer(app.api);

    const updated = await app.api
      .patch('/api/v1/me')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ name: 'عميل', role: 'ADMIN', status: 'ACTIVE' });

    expect(updated.body.user.role).toBe('CUSTOMER');
  });

  it('needs a session', async () => {
    expect((await app.api.patch('/api/v1/me').send({ name: 'x' })).status).toBe(401);
  });
});

describe('changing the password', () => {
  it('refuses a current password that is wrong', async () => {
    const customer = await signInAsNewCustomer(app.api);

    const response = await app.api
      .post('/api/v1/me/password')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ currentPassword: 'wrong-password', newPassword: 'BrandNew!2345' });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('changes it, ends every session, and only the new password signs in', async () => {
    const customer = await signInAsNewCustomer(app.api);
    const login = await app.api
      .post('/api/v1/auth/login')
      .send({ email: customer.email, password: customer.password });
    const refreshCookie = cookiePair(login, 'nx_refresh');

    const changed = await app.api
      .post('/api/v1/me/password')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ currentPassword: customer.password, newPassword: 'BrandNew!2345' });

    expect(changed.status).toBe(204);

    const oldRefresh = await app.api.post('/api/v1/auth/refresh').set('Cookie', refreshCookie);
    expect(oldRefresh.status).toBe(401);

    const oldPassword = await app.api
      .post('/api/v1/auth/login')
      .send({ email: customer.email, password: customer.password });
    expect(oldPassword.status).toBe(401);

    const newPassword = await app.api
      .post('/api/v1/auth/login')
      .send({ email: customer.email, password: 'BrandNew!2345' });
    expect(newPassword.status).toBe(200);
  });

  it('refuses a new password that is the same or too short', async () => {
    const customer = await signInAsNewCustomer(app.api);

    const same = await app.api
      .post('/api/v1/me/password')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ currentPassword: customer.password, newPassword: customer.password });
    expect(same.status).toBe(422);

    const short = await app.api
      .post('/api/v1/me/password')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ currentPassword: customer.password, newPassword: 'short' });
    expect(short.status).toBe(422);
  });
});
