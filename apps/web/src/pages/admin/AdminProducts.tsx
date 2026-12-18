import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Plus } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { useAdminProducts, useCanWriteAdmin } from '../../lib/admin';
import { AdminHeader } from './AdminLayout';
import { assetUrl } from '../../lib/api';
import { Button, Pagination, Skeleton, cx } from '../../components/ui';
import { formatMoney } from '../../lib/money';

const FILTERS = [
  { value: '', label: 'admin.products.all' },
  { value: 'ACTIVE', label: 'admin.products.active' },
  { value: 'DRAFT', label: 'admin.products.draft' },
  { value: 'ARCHIVED', label: 'admin.products.archived' },
] as const;

export function AdminProducts() {
  const { t, locale } = useI18n();
  const [status, setStatus] = useState<string>('');
  const [term, setTerm] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const canWrite = useCanWriteAdmin();

  const products = useAdminProducts({
    status: (status || undefined) as 'ACTIVE' | 'DRAFT' | 'ARCHIVED' | undefined,
    q: search || undefined,
    page,
    limit: 20,
  });

  return (
    <div>
      <AdminHeader
        title={t('admin.products.title')}
        description={t('admin.products.body')}
        action={
          canWrite ? (
            <Link to="/admin/products/new" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-[12.5px] font-medium text-white transition hover:bg-accent-ink">
              <Plus size={14} />
              {t('admin.products.addProduct')}
            </Link>
          ) : undefined
        }
      />

      <div className="px-5 py-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map((filter) => (
            <button
              key={filter.value || 'all'}
              type="button"
              onClick={() => {
                setStatus(filter.value);
                setPage(1);
              }}
              className={cx(
                'rounded-full border px-3 py-1.5 text-[12px] font-medium transition',
                status === filter.value ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink-soft hover:border-ink/30',
              )}
            >
              {t(filter.label)}
            </button>
          ))}

          <form
            className="ms-auto flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setSearch(term.trim());
              setPage(1);
            }}
          >
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-ink-faint ltr:left-3 rtl:right-3" />
              <input
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder={t('admin.products.search')}
                className="h-9 w-56 rounded-lg border border-line bg-white ps-8 pe-3 text-[12.5px] focus:border-accent focus:outline-none"
              />
            </div>
            <Button type="submit" size="sm" variant="secondary">
              {t('search.label')}
            </Button>
          </form>
        </div>

        <div className="mt-4 overflow-hidden rounded-xl border border-line bg-white">
          {products.isLoading ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : products.data && products.data.items.length > 0 ? (
            <table className="w-full text-[12.5px]">
              <thead className="bg-sand-50 text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 text-start font-medium">{t('admin.products.product')}</th>
                  <th className="hidden px-4 py-2.5 text-start font-medium md:table-cell">{t('admin.products.category')}</th>
                  <th className="px-4 py-2.5 text-end font-medium">{t('admin.products.price')}</th>
                  <th className="hidden px-4 py-2.5 text-start font-medium sm:table-cell">{t('admin.products.stock')}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t('admin.products.status')}</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {products.data.items.map((product) => (
                  <tr key={product.id} className="transition hover:bg-sand-50">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-3">
                        <span className="h-10 w-10 shrink-0 overflow-hidden rounded-lg plate">
                          {product.primaryImage ? (
                            <img src={assetUrl(product.primaryImage.url)} alt="" className="h-full w-full object-contain p-1" />
                          ) : null}
                        </span>
                        <span className="min-w-0">
                          <Link to={`/admin/products/${product.id}`} className="block truncate font-medium text-ink hover:text-accent">
                            {product.name}
                          </Link>
                          <span className="block text-[11px] text-ink-faint">{product.brand.name} · {product.sku}</span>
                        </span>
                      </div>
                    </td>
                    <td className="hidden px-4 py-2.5 text-ink-muted md:table-cell">{product.category.name}</td>
                    <td className="px-4 py-2.5 text-end tabular-nums">
                      {product.price.min === product.price.max
                        ? formatMoney(product.price.min, locale)
                        : `${formatMoney(product.price.min, locale, { decimals: false })} – ${formatMoney(product.price.max, locale, { decimals: false })}`}
                    </td>
                    <td className="hidden px-4 py-2.5 sm:table-cell">
                      <span className={cx('text-[11.5px]', product.inStock ? 'text-olive' : 'text-danger')}>
                        {product.inStock ? t('product.inStock') : t('product.outOfStock')}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={cx(
                          'rounded-full px-2 py-0.5 text-[11px] font-medium',
                          product.status === 'ACTIVE'
                            ? 'bg-olive-light text-olive'
                            : product.status === 'ARCHIVED'
                              ? 'bg-sand-100 text-ink-muted'
                              : 'bg-amber-50 text-amber-700',
                        )}
                      >
                        {t(`admin.products.state.${product.status}` as 'admin.products.state.ACTIVE')}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-end">
                      <Link to={`/admin/products/${product.id}`} className="text-[12px] font-medium text-accent hover:underline">
                        {t('common.edit')}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="px-4 py-12 text-center text-[13px] text-ink-muted">{t('admin.products.empty')}</p>
          )}
        </div>

        <Pagination page={products.data?.page ?? 1} totalPages={products.data?.totalPages ?? 1} onChange={setPage} />
      </div>
    </div>
  );
}
