import type { PrismaClient } from '@prisma/client';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import { uniqueSlug } from '../../shared/slug.js';

export type CategoriesService = ReturnType<typeof createCategoriesService>;

export type CategoryInput = {
  name: string;
  slug?: string;
  description?: string | null;
  isActive?: boolean;
};

type CategoryRow = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count?: { products: number };
};

function toCategoryView(category: CategoryRow) {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description,
    isActive: category.isActive,
    productCount: category._count?.products ?? 0,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
  };
}

export function createCategoriesService(prisma: PrismaClient) {
  /**
   * A slug the admin typed must be free, and a generated one must become free.
   * Those are different answers: an explicit duplicate is an error, an automatic
   * one gets a number.
   */
  async function resolveSlug(
    explicit: string | undefined,
    name: string,
    ignoreId: string | null,
  ): Promise<string> {
    const notSelf = ignoreId ? { id: { not: ignoreId } } : {};

    if (explicit) {
      const taken = await prisma.category.findFirst({
        where: { slug: explicit, ...notSelf },
        select: { id: true },
      });
      if (taken) {
        throw AppError.conflict(ERROR_CODES.SLUG_TAKEN, 'That slug already belongs to a category.');
      }
      return explicit;
    }

    return uniqueSlug(name, async (candidate) => {
      const count = await prisma.category.count({ where: { slug: candidate, ...notSelf } });
      return count > 0;
    }, 'category');
  }

  async function list(options: { includeInactive?: boolean } = {}) {
    const categories = await prisma.category.findMany({
      where: options.includeInactive ? {} : { isActive: true },
      orderBy: [{ name: 'asc' }],
      include: {
        _count: { select: { products: { where: { status: 'ACTIVE' } } } },
      },
    });

    return categories.map(toCategoryView);
  }

  async function getBySlug(slug: string) {
    const category = await prisma.category.findFirst({
      where: { slug, isActive: true },
      include: { _count: { select: { products: { where: { status: 'ACTIVE' } } } } },
    });

    if (!category) throw AppError.notFound('That category does not exist.');
    return toCategoryView(category);
  }

  async function create(input: CategoryInput) {
    const slug = await resolveSlug(input.slug, input.name, null);

    const category = await prisma.category.create({
      data: {
        name: input.name,
        slug,
        description: input.description ?? null,
        isActive: input.isActive ?? true,
      },
      include: { _count: { select: { products: { where: { status: 'ACTIVE' } } } } },
    });

    return toCategoryView(category);
  }

  async function update(id: string, input: Partial<CategoryInput>) {
    const existing = await prisma.category.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw AppError.notFound('That category does not exist.');

    const slug = input.slug === undefined ? undefined : await resolveSlug(input.slug, input.name ?? '', id);

    const category = await prisma.category.update({
      where: { id },
      data: {
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(slug === undefined ? {} : { slug }),
        ...(input.description === undefined ? {} : { description: input.description }),
        ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
      },
      include: { _count: { select: { products: { where: { status: 'ACTIVE' } } } } },
    });

    return toCategoryView(category);
  }

  /**
   * Categories are switched off, not deleted: products point at them, and a
   * deleted row would take the product's category with it.
   */
  async function deactivate(id: string) {
    return update(id, { isActive: false });
  }

  return { list, getBySlug, create, update, deactivate };
}
