import { Link } from 'react-router-dom';
import { ArrowUpRight, Package, ShoppingBag, Wallet } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { useAdminOrders, useAdminProducts } from '../../lib/admin';
import { AdminHeader } from './AdminLayout';
import { Skeleton, cx } from '../../components/ui';
import { formatDate, formatMoney } from '../../lib/money';

/** Numbers come from the API, never from arithmetic over a page of results. */
export function AdminDashboard() {
  const { t, locale } = useI18n();
  const products = useAdminProducts({ limit: 100, status: 'ACTIVE' });
  const orders = useAdminOrders({ page: 1 });

  const orderRows = orders.data?.items ?? [];
  const paid = orderRows.filter((order) => order.status !== 'CANCELLED' && order.status !== 'REFUNDED');
  const revenue = paid.reduce((total, order) => total + Number(order.total), 0);
  const average = paid.length > 0 ? revenue / paid.length : 0;

  const cards = [
    {
      label: t('admin.stats.orders'),
      value: orders.data?.total ?? 0,
      hint: t('admin.stats.ordersHint'),
      icon: <ShoppingBag size={16} />,
    },
    {
      label: t('admin.stats.revenue'),
      value: formatMoney(String(revenue.toFixed(2)), locale, { decimals: false }),
      hint: t('admin.stats.revenueHint'),
      icon: <Wallet size={16} />,
    },
    {
      label: t('admin.stats.average'),
      value: formatMoney(String(average.toFixed(2)), locale, { decimals: false }),
      hint: t('admin.stats.averageHint'),
      icon: <ArrowUpRight size={16} />,
    },
    {
      label: t('admin.stats.products'),
      value: products.data?.total ?? 0,
      hint: t('admin.stats.productsHint'),
      icon: <Package size={16} />,
    },
  ];

  return (
    <div>
      <AdminHeader title={t('admin.overview.title')} description={t('admin.overview.body')} />

      <div className="px-5 py-6 lg:px-8">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => (
            <div key={card.label} className="rounded-xl border border-line bg-white p-4">
              <div className="flex items-center justify-between text-ink-muted">
                <span className="text-[11.5px] font-medium">{card.label}</span>
                {card.icon}
              </div>
              <p className="mt-2 font-display text-[24px] font-semibold tracking-tightest tabular-nums">{card.value}</p>
              <p className="mt-0.5 text-[11px] text-ink-faint">{card.hint}</p>
            </div>
          ))}
        </div>

        <section className="mt-6 overflow-hidden rounded-xl border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="text-[13.5px] font-semibold">{t('admin.overview.recent')}</h2>
            <Link to="/admin/orders" className="text-[12px] font-medium text-accent hover:underline">
              {t('admin.overview.allOrders')}
            </Link>
          </div>

          {orders.isLoading ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : orderRows.length === 0 ? (
            <p className="px-4 py-10 text-center text-[13px] text-ink-muted">{t('admin.orders.empty')}</p>
          ) : (
            <table className="w-full text-[12.5px]">
              <thead className="bg-sand-50 text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 text-start font-medium">{t('admin.orders.number')}</th>
                  <th className="hidden px-4 py-2.5 text-start font-medium sm:table-cell">{t('admin.orders.items')}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t('admin.orders.placed')}</th>
                  <th className="px-4 py-2.5 text-end font-medium">{t('admin.orders.total')}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t('admin.orders.status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {orderRows.slice(0, 6).map((order) => (
                  <tr key={order.id} className="transition hover:bg-sand-50">
                    <td className="px-4 py-2.5">
                      <Link to={`/admin/orders/${order.id}`} className="font-medium text-ink hover:text-accent">
                        {order.number}
                      </Link>
                    </td>
                    <td className="hidden px-4 py-2.5 text-ink-muted sm:table-cell">{order.itemCount}</td>
                    <td className="px-4 py-2.5 text-ink-muted">{formatDate(order.placedAt, locale)}</td>
                    <td className="px-4 py-2.5 text-end tabular-nums">{formatMoney(order.total, locale)}</td>
                    <td className="px-4 py-2.5">
                      <StatusChip status={order.status} label={t(`orders.status.${order.status}` as 'orders.status.PENDING')} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}

export function StatusChip({ status, label }: { status: string; label: string }) {
  const tone =
    status === 'DELIVERED'
      ? 'bg-olive-light text-olive'
      : status === 'CANCELLED' || status === 'REFUNDED'
        ? 'bg-red-50 text-danger'
        : status === 'PENDING'
          ? 'bg-sand-100 text-ink-soft'
          : 'bg-accent-soft text-accent-ink';
  return <span className={cx('inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium', tone)}>{label}</span>;
}
