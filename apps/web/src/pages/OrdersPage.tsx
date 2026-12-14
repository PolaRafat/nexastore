import { Link } from 'react-router-dom';
import { Package } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { useOrders } from '../lib/queries';
import { EmptyState, LinkButton, Skeleton } from '../components/ui';
import { formatDate, formatMoney } from '../lib/money';
import { StatusPill } from '../components/order/StatusPill';

export function OrdersPage() {
  const { t, locale } = useI18n();
  const { user, loading } = useAuth();
  const orders = useOrders();

  if (!loading && !user) {
    return (
      <div className="page-shell py-16">
        <EmptyState title={t('orders.empty.title')} action={<LinkButton to="/login">{t('nav.login')}</LinkButton>} />
      </div>
    );
  }

  return (
    <div className="page-shell py-8 lg:py-10">
      <h1 className="text-[26px] font-bold tracking-tight">{t('orders.title')}</h1>

      <div className="mt-7 space-y-3">
        {orders.isLoading ? (
          Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-24 w-full rounded-2xl" />)
        ) : (orders.data?.items.length ?? 0) === 0 ? (
          <EmptyState
            icon={<Package size={26} />}
            title={t('orders.empty.title')}
            body={t('orders.empty.body')}
            action={<LinkButton to="/shop">{t('orders.empty.action')}</LinkButton>}
          />
        ) : (
          orders.data?.items.map((order) => (
            <Link
              key={order.id}
              to={`/orders/${order.id}`}
              className="card flex flex-col gap-3 p-4 transition hover:border-ink/25 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-[14px] font-semibold text-ink">{t('orders.number', { number: order.number })}</p>
                <p className="mt-1 text-[12.5px] text-ink-muted">
                  {t('orders.placedAt', { date: formatDate(order.placedAt, locale) })} · {t('orders.items', { count: order.itemCount })}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <StatusPill status={order.status} />
                <span className="text-[14px] font-semibold">{formatMoney(order.total, locale)}</span>
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
