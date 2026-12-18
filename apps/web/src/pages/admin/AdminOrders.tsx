import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { useAdminOrders } from '../../lib/admin';
import { AdminHeader } from './AdminLayout';
import { StatusChip } from './AdminDashboard';
import { Button, Pagination, Skeleton, cx } from '../../components/ui';
import { formatDate, formatMoney } from '../../lib/money';

const STATUSES = ['', 'PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'] as const;

export function AdminOrders() {
  const { t, locale } = useI18n();
  const [status, setStatus] = useState<string>('');
  const [term, setTerm] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const orders = useAdminOrders({ status: status || undefined, q: search || undefined, page });

  return (
    <div>
      <AdminHeader title={t('admin.orders.title')} description={t('admin.orders.body')} />

      <div className="px-5 py-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-2">
          {STATUSES.map((value) => (
            <button
              key={value || 'all'}
              type="button"
              onClick={() => {
                setStatus(value);
                setPage(1);
              }}
              className={cx(
                'rounded-full border px-3 py-1.5 text-[12px] font-medium transition',
                status === value ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink-soft hover:border-ink/30',
              )}
            >
              {value ? t(`orders.status.${value}` as 'orders.status.PENDING') : t('admin.orders.all')}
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
                placeholder={t('admin.orders.search')}
                className="h-9 w-56 rounded-lg border border-line bg-white ps-8 pe-3 text-[12.5px] focus:border-accent focus:outline-none"
              />
            </div>
            <Button type="submit" size="sm" variant="secondary">
              {t('search.label')}
            </Button>
          </form>
        </div>

        <div className="mt-4 overflow-hidden rounded-xl border border-line bg-white">
          {orders.isLoading ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : orders.data && orders.data.items.length > 0 ? (
            <table className="w-full text-[12.5px]">
              <thead className="bg-sand-50 text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 text-start font-medium">{t('admin.orders.number')}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t('admin.orders.placed')}</th>
                  <th className="hidden px-4 py-2.5 text-start font-medium sm:table-cell">{t('admin.orders.items')}</th>
                  <th className="px-4 py-2.5 text-end font-medium">{t('admin.orders.total')}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t('admin.orders.status')}</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {orders.data.items.map((order) => (
                  <tr key={order.id} className="transition hover:bg-sand-50">
                    <td className="px-4 py-3">
                      <Link to={`/admin/orders/${order.id}`} className="font-medium text-ink hover:text-accent">
                        {order.number}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{formatDate(order.placedAt, locale, true)}</td>
                    <td className="hidden px-4 py-3 text-ink-muted sm:table-cell">{order.itemCount}</td>
                    <td className="px-4 py-3 text-end tabular-nums">{formatMoney(order.total, locale)}</td>
                    <td className="px-4 py-3">
                      <StatusChip status={order.status} label={t(`orders.status.${order.status}` as 'orders.status.PENDING')} />
                    </td>
                    <td className="px-4 py-3 text-end">
                      <Link to={`/admin/orders/${order.id}`} className="text-[12px] font-medium text-accent hover:underline">
                        {t('admin.orders.open')}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="px-4 py-12 text-center text-[13px] text-ink-muted">{t('admin.orders.empty')}</p>
          )}
        </div>

        <Pagination page={orders.data?.page ?? 1} totalPages={orders.data?.totalPages ?? 1} onChange={setPage} />
      </div>
    </div>
  );
}
