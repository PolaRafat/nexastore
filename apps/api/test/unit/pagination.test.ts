import { describe, expect, it } from 'vitest';
import { MAX_PAGE_SIZE, pageOf, toPagination } from '../../src/shared/pagination.js';

describe('toPagination', () => {
  it('defaults to the first page', () => {
    expect(toPagination()).toEqual({ page: 1, limit: 20, skip: 0, take: 20 });
  });

  it('turns a page and a limit into a skip and a take', () => {
    expect(toPagination(3, 10)).toEqual({ page: 3, limit: 10, skip: 20, take: 10 });
  });

  it('refuses to page backwards', () => {
    expect(toPagination(0, 10).page).toBe(1);
    expect(toPagination(-4, 10).skip).toBe(0);
  });

  it('caps the limit so one request cannot ask for the whole catalog', () => {
    expect(toPagination(1, 5000).limit).toBe(MAX_PAGE_SIZE);
  });
});

describe('pageOf', () => {
  it('reports how many pages the total needs', () => {
    const page = pageOf(['a', 'b'], 5, toPagination(1, 2));
    expect(page).toMatchObject({ total: 5, totalPages: 3, page: 1, limit: 2 });
  });

  it('reports zero pages for an empty result instead of one empty page', () => {
    expect(pageOf([], 0, toPagination()).totalPages).toBe(0);
  });
});
