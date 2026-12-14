import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useBrands, useCategories, useProducts, type ProductFilters } from '../lib/queries';
import { useWishlistToggle } from '../lib/wishlist';
import { ProductGrid } from '../components/product/ProductGrid';
import { Button, EmptyState, ErrorState, Pagination, cx } from '../components/ui';
import { formatMoney } from '../lib/money';

const SORTS: Array<NonNullable<ProductFilters['sort']>> = ['newest', 'price_asc', 'price_desc', 'rating', 'best_selling', 'name'];

export function ShopPage() {
  const { t, locale } = useI18n();
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const wishlist = useWishlistToggle();

  const filters = useMemo<ProductFilters>(() => {
    const page = Number(params.get('page') ?? '1');
    return {
      q: params.get('q') ?? undefined,
      category: params.get('category') ?? undefined,
      brand: params.get('brand') ?? undefined,
      minPrice: params.get('minPrice') ? Number(params.get('minPrice')) : undefined,
      maxPrice: params.get('maxPrice') ? Number(params.get('maxPrice')) : undefined,
      minRating: params.get('minRating') ? Number(params.get('minRating')) : undefined,
      inStock: params.get('inStock') === 'true' ? true : undefined,
      sort: (params.get('sort') as ProductFilters['sort']) ?? 'newest',
      page: Number.isFinite(page) && page > 0 ? page : 1,
      limit: 12,
    };
  }, [params]);

  const products = useProducts(filters);
  const categories = useCategories();
  const brands = useBrands();

  function update(next: Record<string, string | undefined>, resetPage = true) {
    const merged = new URLSearchParams(params);
    for (const [key, value] of Object.entries(next)) {
      if (value === undefined || value === '') merged.delete(key);
      else merged.set(key, value);
    }
    if (resetPage) merged.delete('page');
    setParams(merged, { replace: true });
  }

  const activeCount = ['category', 'brand', 'minPrice', 'maxPrice', 'minRating', 'inStock'].filter((key) =>
    params.get(key),
  ).length;

  const filterPanel = (
    <div className="space-y-6">
      <div>
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-faint">{t('shop.category')}</h3>
        <ul className="mt-3 space-y-1.5 text-[13.5px]">
          <li>
            <button
              type="button"
              onClick={() => update({ category: undefined })}
              className={cx('w-full rounded-lg px-2 py-1.5 text-start transition', !filters.category ? 'bg-sand-100 font-medium text-ink' : 'text-ink-soft hover:bg-sand-100')}
            >
              {t('shop.all')}
            </button>
          </li>
          {categories.data?.map((category) => (
            <li key={category.id}>
              <button
                type="button"
                onClick={() => update({ category: category.slug })}
                className={cx(
                  'flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-start transition',
                  filters.category === category.slug ? 'bg-sand-100 font-medium text-ink' : 'text-ink-soft hover:bg-sand-100',
                )}
              >
                <span>{category.name}</span>
                <span className="text-[11.5px] text-ink-faint">{category.productCount}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-faint">{t('shop.brand')}</h3>
        <ul className="mt-3 space-y-1.5 text-[13.5px]">
          <li>
            <button
              type="button"
              onClick={() => update({ brand: undefined })}
              className={cx('w-full rounded-lg px-2 py-1.5 text-start transition', !filters.brand ? 'bg-sand-100 font-medium text-ink' : 'text-ink-soft hover:bg-sand-100')}
            >
              {t('shop.all')}
            </button>
          </li>
          {brands.data?.map((brand) => (
            <li key={brand.id}>
              <button
                type="button"
                onClick={() => update({ brand: brand.slug })}
                className={cx(
                  'w-full rounded-lg px-2 py-1.5 text-start transition',
                  filters.brand === brand.slug ? 'bg-sand-100 font-medium text-ink' : 'text-ink-soft hover:bg-sand-100',
                )}
              >
                {brand.name}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-faint">{t('shop.price')}</h3>
        <div className="mt-3 flex items-center gap-2">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            placeholder={t('shop.priceFrom')}
            defaultValue={filters.minPrice ?? ''}
            onBlur={(event) => update({ minPrice: event.target.value || undefined })}
            className="h-10 w-full rounded-lg border border-sand-300 bg-white px-3 text-[13px]"
            aria-label={t('shop.priceFrom')}
          />
          <span className="text-ink-faint">—</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            placeholder={t('shop.priceTo')}
            defaultValue={filters.maxPrice ?? ''}
            onBlur={(event) => update({ maxPrice: event.target.value || undefined })}
            className="h-10 w-full rounded-lg border border-sand-300 bg-white px-3 text-[13px]"
            aria-label={t('shop.priceTo')}
          />
        </div>
        <p className="mt-2 text-[11.5px] text-ink-faint">
          {formatMoney(0, locale, { decimals: false })} — {formatMoney(3000, locale, { decimals: false })}
        </p>
      </div>

      <div className="space-y-2.5">
        <label className="flex items-center gap-2.5 text-[13.5px] text-ink-soft">
          <input
            type="checkbox"
            checked={filters.inStock === true}
            onChange={(event) => update({ inStock: event.target.checked ? 'true' : undefined })}
            className="h-4 w-4 rounded border-sand-300 text-ink"
          />
          {t('shop.inStockOnly')}
        </label>
        <label className="flex items-center gap-2.5 text-[13.5px] text-ink-soft">
          <input
            type="checkbox"
            checked={filters.minRating === 4}
            onChange={(event) => update({ minRating: event.target.checked ? '4' : undefined })}
            className="h-4 w-4 rounded border-sand-300 text-ink"
          />
          {t('shop.rating4')}
        </label>
      </div>

      {activeCount > 0 ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setParams(new URLSearchParams(params.get('q') ? { q: params.get('q') as string } : {}), { replace: true })}
        >
          {t('shop.filtersClear')}
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="page-shell py-8 lg:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-ink">
            {filters.q ? t('search.results', { query: filters.q }) : t('shop.title')}
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            {products.data ? t('shop.results', { count: products.data.total }) : ' '}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" className="lg:hidden" onClick={() => setFiltersOpen(true)}>
            <SlidersHorizontal size={15} />
            {t('shop.filters')}
            {activeCount > 0 ? <span className="rounded-full bg-ink px-1.5 text-[10px] text-sand-50">{activeCount}</span> : null}
          </Button>

          <label className="flex items-center gap-2 text-[12.5px] text-ink-muted">
            <span className="hidden sm:inline">{t('shop.sort')}</span>
            <select
              value={filters.sort}
              onChange={(event) => update({ sort: event.target.value })}
              className="h-9 rounded-lg border border-sand-300 bg-white px-2.5 text-[13px] text-ink"
            >
              {SORTS.map((sort) => (
                <option key={sort} value={sort}>
                  {t(`shop.sort.${sort}` as 'shop.sort.newest')}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="mt-7 grid gap-8 lg:grid-cols-[220px_1fr] lg:gap-10">
        <aside className="hidden lg:block">{filterPanel}</aside>

        <div>
          {products.isError ? (
            <ErrorState title={t('shop.error.title')} body={t('shop.error.body')} onRetry={() => products.refetch()} />
          ) : products.isLoading ? (
            <ProductGrid loading />
          ) : products.data && products.data.items.length === 0 ? (
            <EmptyState
              title={t('shop.empty.title')}
              body={t('shop.empty.body')}
              action={
                <Button variant="secondary" size="sm" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                  {t('shop.empty.action')}
                </Button>
              }
            />
          ) : (
            <>
              <ProductGrid products={products.data?.items} onToggleWishlist={wishlist.onToggle} savedIds={wishlist.savedIds} />
              <Pagination
                page={products.data?.page ?? 1}
                totalPages={products.data?.totalPages ?? 1}
                onChange={(page) => update({ page: String(page) }, false)}
              />
            </>
          )}
        </div>
      </div>

      {filtersOpen ? (
        <div className="fixed inset-0 z-50 bg-ink/30 lg:hidden" onClick={() => setFiltersOpen(false)}>
          <div
            className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-3xl bg-sand-50 p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-base font-semibold">{t('shop.filters')}</h2>
              <button type="button" onClick={() => setFiltersOpen(false)} aria-label={t('common.close')} className="rounded-lg p-2">
                <X size={20} />
              </button>
            </div>
            {filterPanel}
            <Button fullWidth className="mt-6" onClick={() => setFiltersOpen(false)}>
              {t('shop.apply')}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
