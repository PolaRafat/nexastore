import type { PrismaClient } from '@prisma/client';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import { uniqueSlug } from '../../shared/slug.js';

export type BrandsService = ReturnType<typeof createBrandsService>;

export type BrandInput = {
  name: string;
  slug?: string;
  isActive?: boolean;
};

type BrandRow = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count?: { products: number };
};

function toBrandView(brand: BrandRow) {
  return {
    id: brand.id,
    name: brand.name,
    slug: brand.slug,
    isActive: brand.isActive,
    productCount: brand._count?.products ?? 0,
    createdAt: brand.createdAt.toISOString(),
    updatedAt: brand.updatedAt.toISOString(),
  };
}

export function createBrandsService(prisma: PrismaClient) {
  async function resolveSlug(
    explicit: string | undefined,
    name: string,
    ignoreId: string | null,
  ): Promise<string> {
    const notSelf = ignoreId ? { id: { not: ignoreId } } : {};

    if (explicit) {
      const taken = await prisma.brand.findFirst({
        where: { slug: explicit, ...notSelf },
        select: { id: true },
      });
      if (taken) {
        throw AppError.conflict(ERROR_CODES.SLUG_TAKEN, 'That slug already belongs to a brand.');
      }
      return explicit;
    }

    return uniqueSlug(name, async (candidate) => {
      const count = await prisma.brand.count({ where: { slug: candidate, ...notSelf } });
      return count > 0;
    }, 'brand');
  }

  async function list(options: { includeInactive?: boolean } = {}) {
    const brands = await prisma.brand.findMany({
      where: options.includeInactive ? {} : { isActive: true },
      orderBy: [{ name: 'asc' }],
      include: { _count: { select: { products: { where: { status: 'ACTIVE' } } } } },
    });

    return brands.map(toBrandView);
  }

  async function getBySlug(slug: string) {
    const brand = await prisma.brand.findFirst({
      where: { slug, isActive: true },
      include: { _count: { select: { products: { where: { status: 'ACTIVE' } } } } },
    });

    if (!brand) throw AppError.notFound('That brand does not exist.');
    return toBrandView(brand);
  }

  async function create(input: BrandInput) {
    const slug = await resolveSlug(input.slug, input.name, null);

    const brand = await prisma.brand.create({
      data: { name: input.name, slug, isActive: input.isActive ?? true },
      include: { _count: { select: { products: { where: { status: 'ACTIVE' } } } } },
    });

    return toBrandView(brand);
  }

  async function update(id: string, input: Partial<BrandInput>) {
    const existing = await prisma.brand.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw AppError.notFound('That brand does not exist.');

    const slug = input.slug === undefined ? undefined : await resolveSlug(input.slug, input.name ?? '', id);

    const brand = await prisma.brand.update({
      where: { id },
      data: {
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(slug === undefined ? {} : { slug }),
        ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
      },
      include: { _count: { select: { products: { where: { status: 'ACTIVE' } } } } },
    });

    return toBrandView(brand);
  }

  async function deactivate(id: string) {
    return update(id, { isActive: false });
  }

  return { list, getBySlug, create, update, deactivate };
}
