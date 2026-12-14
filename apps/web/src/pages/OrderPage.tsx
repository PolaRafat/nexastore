import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Circle, Package, Truck } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import { useCancelOrder, useOrder, useRetryPayment, errorMessage } from '../lib/queries';
import { Button, EmptyState, ErrorState, Skeleton, cx } from '../components/ui';
import { StatusPill } from '../components/order/StatusPill';
import { formatDate, formatMoney } from '../lib/money';
import type { OrderStatus } from '../lib/types';

const JOURNEY: OrderStatus[] = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED'];

export function OrderPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { t, locale } = useI18n();
  const toast = useToast();
  const order = useOrder(orderId);
  const cancel = useCancelOrder();
  const retry = useRetryPayment();
  const [reason, setReason] = useState('');

  if (order.isLoading) {
    return (
      <div className="page-shell space-y-4 py-10">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (order.isError || !order.data) {
    return (
      <div className="page-shell py-16">
        <ErrorState title={t('orders.notFound.title')} body={t('orders.notFound.body')} onRetry={() => order.refetch()} />
      </div>
    );
  }

  const data = order.data;
  const journeyIndex = JOURNEY.indexOf(data.status);
  const cancellable = (data.status === 'PENDING' || data.status === 'CONFIRMED') && data.paymentState !== 'PAID';

  return (
    <div className="page-shell py-8 lg:py-10">
      <Link to="/orders" className="text-[12.5px] text-ink-muted hover:text-ink">{t('orders.title')}</Link>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight">{t('orders.number', { number: data.number })}</h1>
          <p className="mt-1 text-[12.5px] text-ink-muted">{t('orders.placedAt', { date: formatDate(data.placedAt, locale, true) })}</p>
        </div>
        <StatusPill status={data.status} />
      </div>

      {data.status === 'PENDING' && data.paymentMethod === 'COD' ? (
        <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-[13px] leading-6 text-amber-900">
          {t('checkout.codNote', { phone: data.customer.phone })}
        </p>
      ) : null}

      {/* Journey */}
      {data.status !== 'CANCELLED' && data.status !== 'REFUNDED' ? (
        <div className="card mt-6 p-5">
          <h2 className="text-[14px] font-semibold">{t('orders.timeline')}</h2>
          <ol className="mt-5 grid gap-4 sm:grid-cols-5">
            {JOURNEY.map((step, index) => {
              const done = index <= journeyIndex;
              return (
                <li key={step} className="flex items-start gap-2.5 sm:flex-col sm:gap-2">
                  <span className={cx('mt-0.5 shrink-0', done ? 'text-olive' : 'text-sand-300')}>
                    {done ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                  </span>
                  <span>
                    <span className={cx('block text-[12.5px] font-medium', done ? 'text-ink' : 'text-ink-faint')}>
                      {t(`orders.status.${step}` as 'orders.status.PENDING')}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>

          {data.tracking ? (
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-sand-100 px-4 py-3 text-[12.5px]">
              <span className="flex items-center gap-2 font-medium text-ink"><Truck size={15} /> {t('orders.tracking')}</span>
              <span className="text-ink-muted">{t('orders.trackingCarrier')}: <span className="text-ink">{data.tracking.carrier}</span></span>
              <span className="text-ink-muted">{t('orders.trackingNumber')}: <span className="font-mono text-ink">{data.tracking.number}</span></span>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        {/* Items */}
        <div className="card p-5">
          <h2 className="flex items-center gap-2 text-[14px] font-semibold"><Package size={16} /> {t('orders.details')}</h2>
          <ul className="mt-4 divide-y divide-sand-200">
            {data.items.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                <div>
                  {item.productSlug ? (
                    <Link to={`/product/${item.productSlug}`} className="text-[13.5px] font-medium text-ink hover:underline">
                      {item.productName}
                    </Link>
                  ) : (
                    <span className="text-[13.5px] font-medium text-ink">{item.productName}</span>
                  )}
                  <p className="mt-1 text-[12px] text-ink-muted">{item.variantLabel} · {item.sku} · × {item.quantity}</p>
                  {item.reviewable && item.productSlug ? (
                    <Link to={`/product/${item.productSlug}#reviews`} className="mt-1 inline-block text-[11.5px] text-clay underline">
                      {t('orders.reviewItem')}
                    </Link>
                  ) : null}
                </div>
                <span className="shrink-0 text-[13.5px] font-medium">{formatMoney(item.lineTotal, locale)}</span>
              </li>
            ))}
          </ul>

          <dl className="mt-2 space-y-2 border-t border-sand-200 pt-4 text-[13px]">
            <div className="flex justify-between"><dt className="text-ink-muted">{t('cart.subtotal')}</dt><dd>{formatMoney(data.totals.subtotal, locale)}</dd></div>
            {Number(data.totals.discount) > 0 ? (
              <div className="flex justify-between text-olive"><dt>{t('cart.discount')} {data.couponCode ? `(${data.couponCode})` : ''}</dt><dd>−{formatMoney(data.totals.discount, locale)}</dd></div>
            ) : null}
            <div className="flex justify-between"><dt className="text-ink-muted">{t('cart.shipping')}</dt><dd>{Number(data.totals.shipping) === 0 ? t('cart.shippingFree') : formatMoney(data.totals.shipping, locale)}</dd></div>
            <div className="flex justify-between border-t border-sand-200 pt-2 text-[14.5px] font-semibold"><dt>{t('cart.total')}</dt><dd>{formatMoney(data.totals.total, locale)}</dd></div>
          </dl>

          {cancellable ? (
            <div className="mt-5 border-t border-sand-200 pt-4">
              <label className="label" htmlFor="cancel-reason">{t('orders.cancelReason')}</label>
              <div className="flex gap-2">
                <input id="cancel-reason" value={reason} onChange={(event) => setReason(event.target.value)} className="field h-11" placeholder={t('common.optional')} />
                <Button
                  variant="danger"
                  loading={cancel.isPending}
                  onClick={() =>
                    cancel.mutate(
                      { id: data.id, reason: reason.trim() || undefined },
                      {
                        onSuccess: () => toast.show(t('orders.cancelled')),
                        onError: (error) => toast.show(errorMessage(error, t('error.unknown')), 'error'),
                      },
                    )
                  }
                >
                  {t('orders.cancel')}
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Delivery + payment */}
        <div className="space-y-4">
          <div className="card p-5">
            <h2 className="text-[14px] font-semibold">{t('orders.shippingAddress')}</h2>
            <p className="mt-3 text-[13px] leading-6 text-ink-soft">
              {data.shippingAddress.recipient}
              <br />
              {data.shippingAddress.line1}
              {data.shippingAddress.line2 ? <>, {data.shippingAddress.line2}</> : null}
              <br />
              {data.shippingAddress.city}, {data.shippingAddress.region}
              <br />
              {data.shippingAddress.phone}
            </p>
          </div>

          <div className="card p-5">
            <h2 className="text-[14px] font-semibold">{t('orders.paymentMethod')}</h2>
            <p className="mt-3 text-[13px] text-ink-soft">
              {data.paymentMethod === 'COD' ? t('orders.cod') : t('orders.card')}
            </p>
            <p className="mt-1 text-[12.5px] text-ink-muted">
              {data.paymentState ? t(`orders.payment.${data.paymentState}` as 'orders.payment.PENDING') : ''}
            </p>

            {data.paymentMethod === 'STRIPE' && data.paymentState !== 'PAID' && data.status === 'PENDING' ? (
              <Button
                className="mt-4"
                size="sm"
                loading={retry.isPending}
                onClick={() =>
                  retry.mutate(data.id, {
                    onSuccess: (result) => {
                      if (result.redirectUrl) window.location.assign(result.redirectUrl);
                      else toast.show(t('toast.updated'));
                    },
                    onError: (error) => toast.show(errorMessage(error, t('error.unknown')), 'error'),
                  })
                }
              >
                {t('orders.payNow')}
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {data.timeline.length > 0 ? (
        <div className="mt-6">
          <h2 className="text-[13px] font-semibold text-ink-soft">{t('orders.timeline')}</h2>
          <ul className="mt-3 space-y-2">
            {data.timeline.map((event, index) => (
              <li key={`${event.status}-${index}`} className="flex items-center gap-3 text-[12.5px] text-ink-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-sand-300" />
                <span className="text-ink">{t(`orders.status.${event.status}` as 'orders.status.PENDING')}</span>
                <span>{formatDate(event.at, locale, true)}</span>
                {event.reason ? <span className="text-ink-faint">— {event.reason}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {data.items.length === 0 ? <EmptyState title={t('orders.empty.title')} /> : null}
    </div>
  );
}
