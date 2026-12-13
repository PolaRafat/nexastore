import type { Address, PrismaClient } from '@prisma/client';
import { AppError } from '../../shared/errors/app-error.js';
import type { AddressInput, UpdateAddressInput } from './addresses.validators.js';

export type AddressesService = ReturnType<typeof createAddressesService>;

function toAddress(address: Address) {
  return {
    id: address.id,
    label: address.label,
    recipient: address.recipient,
    phone: address.phone,
    country: address.country,
    region: address.region,
    city: address.city,
    line1: address.line1,
    line2: address.line2,
    postalCode: address.postalCode,
    isDefault: address.isDefault,
    createdAt: address.createdAt.toISOString(),
    updatedAt: address.updatedAt.toISOString(),
  };
}

/**
 * A customer's delivery addresses. Exactly one may be the default, which the
 * database enforces with a partial unique index; every write that could produce
 * a second default clears the old one first, inside the same transaction.
 */
export function createAddressesService(prisma: PrismaClient) {
  async function list(userId: string) {
    const addresses = await prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    return { items: addresses.map(toAddress) };
  }

  async function create(userId: string, input: AddressInput) {
    const address = await prisma.$transaction(async (tx) => {
      // The first address a customer saves is their default, whether they said so or not.
      const count = await tx.address.count({ where: { userId } });
      const isDefault = input.isDefault || count === 0;

      if (isDefault) {
        await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
      }

      return tx.address.create({
        data: {
          userId,
          label: input.label,
          recipient: input.recipient,
          phone: input.phone,
          country: input.country,
          region: input.region,
          city: input.city,
          line1: input.line1,
          line2: input.line2 ?? null,
          postalCode: input.postalCode ?? null,
          isDefault,
        },
      });
    });

    return toAddress(address);
  }

  async function update(userId: string, addressId: string, input: UpdateAddressInput) {
    const address = await prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({ where: { id: addressId, userId } });
      if (!existing) throw AppError.notFound('That address does not exist.');

      if (input.isDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true, id: { not: addressId } },
          data: { isDefault: false },
        });
      }

      return tx.address.update({
        where: { id: addressId },
        data: {
          ...(input.label === undefined ? {} : { label: input.label }),
          ...(input.recipient === undefined ? {} : { recipient: input.recipient }),
          ...(input.phone === undefined ? {} : { phone: input.phone }),
          ...(input.country === undefined ? {} : { country: input.country }),
          ...(input.region === undefined ? {} : { region: input.region }),
          ...(input.city === undefined ? {} : { city: input.city }),
          ...(input.line1 === undefined ? {} : { line1: input.line1 }),
          ...(input.line2 === undefined ? {} : { line2: input.line2 }),
          ...(input.postalCode === undefined ? {} : { postalCode: input.postalCode }),
          ...(input.isDefault === undefined ? {} : { isDefault: input.isDefault }),
        },
      });
    });

    return toAddress(address);
  }

  /** The default moves to the next address instead of leaving the account without one. */
  async function remove(userId: string, addressId: string) {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({ where: { id: addressId, userId } });
      if (!existing) throw AppError.notFound('That address does not exist.');

      await tx.address.delete({ where: { id: addressId } });

      if (existing.isDefault) {
        const next = await tx.address.findFirst({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        });
        if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    });

    return list(userId);
  }

  async function setDefault(userId: string, addressId: string) {
    const address = await prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({ where: { id: addressId, userId } });
      if (!existing) throw AppError.notFound('That address does not exist.');

      await tx.address.updateMany({
        where: { userId, isDefault: true, id: { not: addressId } },
        data: { isDefault: false },
      });

      return tx.address.update({ where: { id: addressId }, data: { isDefault: true } });
    });

    return toAddress(address);
  }

  return { list, create, update, remove, setDefault };
}
