import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { useAdminOrder, useSetOrderStatus, nextStatuses, useCanWriteAdmin } from '../../lib/admin';
import { AdminHeader } from './AdminLayout';
import { StatusChip } from './AdminDashboard';
import { useToast } from '../../lib/toast';
import { Button, Skeleton, cx } from '../../components/ui';
import { formatDate, formatMoney } from '../../lib/money';
import { errorMessage } from '../../lib/queries';

export function AdminOrderDetail() {
  const { orderId } = useParams<{ orderId: string }>();
  const { t, locale } = useI18n();
  const toast = useToast();
  const order = useAdminOrder(orderId);
  const setStatus = useSetOrderStatus();
  const canWrite = useCanWriteAdmin();

  if (order.isLoading) {
    return (
      <div className="p-6">
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (!order.data) {
    return (
      <div className="p-6">
        <p className="text-[13px] text-ink-muted">{t('admin.orders.notFound')}</p>
      </div>
    );
  }

  const item = order.data;
  const next = canWrite ? nextStatuses(item.status) : [];
  const canCancel = canWrite && ['PENDING', 'CONFIRMED', 'PROCESSING'].includes(item.status);

  function move(status: string) {
    setStatus.mutate(
      { orderId: item.id, status },
      {
        onSuccess: () => toast.show(t('admin.orders.moved')),
        onError: (error) => toast.show(errorMessage(error, t('error.unknown')), 'error'),
      },
    );
  }

  return (
    <div>
      <AdminHeader
        title={item.number}
        description={t('admin.orders.placedAt', { date: formatDate(item.placedAt, locale, true) })}
        action={
          <Link to="/admin/orders" className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-muted hover:text-ink">
            <ArrowLeft size={14} className="rtl:hidden" />
            <ArrowLeft size={14} className="rotate-180 ltr:hidden" />
            {t('admin.orders.back')}
          </Link>
        }
      />

      <div className="grid gap-4 px-5 py-6 lg:grid-cols-[1.5fr_1fr] lg:px-8">
        <div className="space-y-4">
          <section className="overflow-hidden rounded-xl border border-line bg-white">
            <h2 className="border-b border-line px-4 py-3 text-[13px] font-semibold">{t('admin.orders.items')}</h2>
            <ul className="divide-y divide-line">
              {item.items.map((line) => (
                <li key={line.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[12.5px]">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">{line.productName}</span>
                    <span className="text-ink-faint">
                      {line.variantLabel} · {line.sku} · ×{line.quantity}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums">{formatMoney(line.lineTotal, locale)}</span>
                </li>
              ))}
            </ul>
            <dl className="space-y-1.5 border-t border-line px-4 py-3 text-[12.5px]">
              <div className="flex justify-between">
                <dt className="text-ink-muted">{t('cart.subtotal')}</dt>
                <dd className="tabular-nums">{formatMoney(item.totals.subtotal, locale)}</dd>
              </div>
              {Number(item.totals.discount) > 0 ? (
                <div className="flex justify-between text-olive">
                  <dt>{t('cart.discount')}</dt>
                  <dd className="tabular-nums">−{formatMoney(item.totals.discount, locale)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-ink-muted">{t('cart.shipping')}</dt>
                <dd className="tabular-nums">{formatMoney(item.totals.shipping, locale)}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-[13.5px] font-semibold">
                <dt>{t('cart.total')}</dt>
                <dd className="tabular-nums">{formatMoney(item.totals.total, locale)}</dd>
              </div>
            </dl>
          </section>

          <section className="rounded-xl border border-line bg-white">
            <h2 className="border-b border-line px-4 py-3 text-[13px] font-semibold">{t('admin.orders.timeline')}</h2>
            <ol className="space-y-3 px-4 py-3">
              {item.timeline.map((event, index) => (
                <li key={`${event.status}-${index}`} className="flex items-start gap-3 text-[12.5px]">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <span>
                    <span className="font-medium text-ink">{t(`orders.status.${event.status}` as 'orders.status.PENDING')}</span>
                    <span className="ms-2 text-ink-faint">{formatDate(event.at, locale, true)}</span>
                    {event.reason ? <span className="block text-ink-muted">{event.reason}</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="space-y-4">
          <section className="rounded-xl border border-line bg-white p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-medium text-ink-muted">{t('admin.orders.status')}</span>
              <StatusChip status={item.status} label={t(`orders.status.${item.status}` as 'orders.status.PENDING')} />
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {next.map((status) => (
                <Button key={status} size="sm" onClick={() => move(status)} loading={setStatus.isPending}>
                  {t(`admin.orders.move.${status}` as 'admin.orders.move.CONFIRMED')}
                </Button>
              ))}
              {canCancel ? (
                <Button size="sm" variant="danger" onClick={() => move('CANCELLED')} loading={setStatus.isPending}>
                  {t('admin.orders.cancel')}
                </Button>
              ) : null}
              {next.length === 0 && !canCancel ? (
                <p className="text-[12px] text-ink-faint">
                  {canWrite ? t('admin.orders.noActions') : t('admin.readOnly.note')}
                </p>
              ) : null}
            </div>
          </section>

          <section className="rounded-xl border border-line bg-white p-4 text-[12.5px]">
            <h2 className="text-[11.5px] font-medium text-ink-muted">{t('checkout.address')}</h2>
            <p className="mt-2 leading-6 text-ink">
              {item.shippingAddress.recipient}
              <br />
              {item.customer.phone}
              <br />
              {item.shippingAddress.line1}
              {item.shippingAddress.line2 ? `, ${item.shippingAddress.line2}` : ''}
              <br />
              {item.shippingAddress.city}, {item.shippingAddress.region}
            </p>
            <div className="mt-3 border-t border-line pt-3 text-ink-muted">
              <p>{t('admin.orders.payment')}: {item.paymentMethod === 'COD' ? t('checkout.paymentCod') : t('checkout.paymentCard')}</p>
              <p className={cx('mt-1', item.paymentState === 'PAID' && 'text-olive')}>
                {item.paymentState ? t(`orders.payment.${item.paymentState}` as 'orders.payment.PAID') : '—'}
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
