import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma, resetDatabase } from '../helpers/db.js';
import { createTestApp } from '../helpers/app.js';
import { signInAsNewCustomer } from '../helpers/storefront.js';

const app = createTestApp();

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDatabase();
});

const cairo = {
  label: 'البيت',
  recipient: 'عميل تجريبي',
  phone: '+201000000000',
  country: 'EG',
  region: 'القاهرة',
  city: 'مدينة نصر',
  line1: 'شارع عباس العقاد ١٢',
};

function createAddress(token: string, body: Record<string, unknown>) {
  return app.api.post('/api/v1/addresses').set('Authorization', `Bearer ${token}`).send(body);
}

describe('addresses', () => {
  it('are closed to guests', async () => {
    expect((await app.api.get('/api/v1/addresses')).status).toBe(401);
  });

  it('make the first address the default without being asked', async () => {
    const customer = await signInAsNewCustomer(app.api);

    const response = await createAddress(customer.token, cairo);

    expect(response.status).toBe(201);
    expect(response.body.address).toMatchObject({ ...cairo, isDefault: true, country: 'EG' });
  });

  it('moves the default when a new address asks for it', async () => {
    const customer = await signInAsNewCustomer(app.api);
    const first = await createAddress(customer.token, cairo);
    const second = await createAddress(customer.token, { ...cairo, label: 'الشغل', isDefault: true });

    const list = await app.api.get('/api/v1/addresses').set('Authorization', `Bearer ${customer.token}`);

    expect(list.body.items).toHaveLength(2);
    expect(list.body.items[0]).toMatchObject({ id: second.body.address.id, isDefault: true });
    expect(list.body.items.find((item: { id: string }) => item.id === first.body.address.id).isDefault).toBe(false);
  });

  it('moves the default on request, and keeps exactly one', async () => {
    const customer = await signInAsNewCustomer(app.api);
    const first = await createAddress(customer.token, cairo);
    await createAddress(customer.token, { ...cairo, label: 'الشغل', isDefault: true });

    await app.api
      .put(`/api/v1/addresses/${first.body.address.id}/default`)
      .set('Authorization', `Bearer ${customer.token}`);

    const defaults = await prisma.address.count({ where: { userId: customer.userId, isDefault: true } });
    expect(defaults).toBe(1);
  });

  it('updates the fields that were sent and leaves the rest alone', async () => {
    const customer = await signInAsNewCustomer(app.api);
    const created = await createAddress(customer.token, cairo);

    const updated = await app.api
      .patch(`/api/v1/addresses/${created.body.address.id}`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ city: 'المعادي', line2: 'الدور الثالث' });

    expect(updated.body.address).toMatchObject({ city: 'المعادي', line2: 'الدور الثالث', label: 'البيت' });
  });

  it('promotes the next address when the default is deleted', async () => {
    const customer = await signInAsNewCustomer(app.api);
    const first = await createAddress(customer.token, cairo);
    const second = await createAddress(customer.token, { ...cairo, label: 'الشغل' });

    const remaining = await app.api
      .delete(`/api/v1/addresses/${first.body.address.id}`)
      .set('Authorization', `Bearer ${customer.token}`);

    expect(remaining.body.items).toHaveLength(1);
    expect(remaining.body.items[0]).toMatchObject({ id: second.body.address.id, isDefault: true });
  });

  it('keeps one customer’s addresses away from another', async () => {
    const owner = await signInAsNewCustomer(app.api);
    const other = await signInAsNewCustomer(app.api);
    const created = await createAddress(owner.token, cairo);

    const list = await app.api.get('/api/v1/addresses').set('Authorization', `Bearer ${other.token}`);
    expect(list.body.items).toEqual([]);

    const patched = await app.api
      .patch(`/api/v1/addresses/${created.body.address.id}`)
      .set('Authorization', `Bearer ${other.token}`)
      .send({ city: 'الإسكندرية' });
    expect(patched.status).toBe(404);

    const deleted = await app.api
      .delete(`/api/v1/addresses/${created.body.address.id}`)
      .set('Authorization', `Bearer ${other.token}`);
    expect(deleted.status).toBe(404);
  });

  it('validates the fields a delivery needs', async () => {
    const customer = await signInAsNewCustomer(app.api);

    const badPhone = await createAddress(customer.token, { ...cairo, phone: 'call me' });
    expect(badPhone.status).toBe(422);
    expect(badPhone.body.error.code).toBe('VALIDATION_FAILED');

    const noCity = await createAddress(customer.token, { ...cairo, city: undefined });
    expect(noCity.status).toBe(422);

    const emptyPatch = await app.api
      .patch(`/api/v1/addresses/${(await createAddress(customer.token, cairo)).body.address.id}`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({});
    expect(emptyPatch.status).toBe(422);
  });
});
