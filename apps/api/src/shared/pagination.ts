export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 60;

export type Pagination = {
  page: number;
  limit: number;
  skip: number;
  take: number;
};

/**
 * Clamps what the client asked for into something the database can answer:
 * page 0 is page 1, and a limit of 5000 is a limit of 60.
 */
export function toPagination(page = 1, limit = DEFAULT_PAGE_SIZE): Pagination {
  const safePage = Math.max(1, Math.trunc(page) || 1);
  const safeLimit = Math.min(Math.max(1, Math.trunc(limit) || DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE);

  return { page: safePage, limit: safeLimit, skip: (safePage - 1) * safeLimit, take: safeLimit };
}

export type Page<T> = {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export function pageOf<T>(items: T[], total: number, pagination: Pagination): Page<T> {
  return {
    items,
    page: pagination.page,
    limit: pagination.limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / pagination.limit),
  };
}
