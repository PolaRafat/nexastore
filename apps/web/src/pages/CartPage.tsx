import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ShoppingBag, Trash2 } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { useApplyCoupon, useCart, useRemoveCartLine, useRemoveCoupon, useUpdateCartLine, errorMessage } from '../lib/queries';
import { assetUrl } from '../lib/api';
import { Button, EmptyState, Input, LinkButton, Skeleton, cx } from '../components/ui';
import { formatMoney } from '../lib/money';
import type { CartLine } from '../lib/types';

export function CartPage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const cart = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const updateLine = useUpdateCartLine();
  const removeLine = useRemoveCartLine();
  const applyCoupon = useApplyCoupon();
  const removeCoupon = useRemoveCoupon();
  const [code, setCode] = useState('');

  if (cart.isLoading) {
    return (
      <div className="page-shell grid gap-8 py-10 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
        </div>
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  const data = cart.data;
  const lines = data?.items ?? [];

  if (lines.length === 0) {
    return (
      <div className="page-shell py-16">
        <EmptyState
          icon={<ShoppingBag size={28} />}
          title={t('cart.empty.title')}
          body={t('cart.empty.body')}
          action={<LinkButton to="/shop">{t('cart.empty.action')}</LinkButton>}
        />
      </div>
    );
  }

  function issueText(line: CartLine): string | null {
    if (!line.issue) return null;
    if (line.issue === 'INSUFFICIENT_STOCK') return t('cart.issue.INSUFFICIENT_STOCK', { count: line.available });
    return t(`cart.issue.${line.issue}` as 'cart.issue.OUT_OF_STOCK');
  }

  return (
    <div className="page-shell py-8 lg:py-10">
      <h1 className="text-[26px] font-bold tracking-tight">
        {t('cart.title')} <span className="text-[15px] font-normal text-ink-faint">({t('cart.items', { count: data?.totals.itemCount ?? 0 })})</span>
      </h1>

      <div className="mt-7 grid gap-8 lg:grid-cols-[1.5fr_1fr] lg:gap-12">
        <ul className="space-y-4">
          {lines.map((line) => {
            const issue = issueText(line);
            return (
              <li key={line.id} className="card flex gap-4 p-3 sm:p-4">
                <Link to={`/product/${line.product.slug}`} className="shrink-0">
                  <div className="h-24 w-24 overflow-hidden rounded-xl bg-sand-100 sm:h-28 sm:w-28">
                    {line.image ? (
                      <img src={assetUrl(line.image.url)} alt={line.image.alt || line.product.name} className="h-full w-full object-cover" />
                    ) : null}
                  </div>
                </Link>

                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link to={`/product/${line.product.slug}`} className="block truncate text-[14.5px] font-medium text-ink hover:underline">
                        {line.product.name}
                      </Link>
                      <p className="mt-1 text-[12.5px] text-ink-muted">{line.variant.label}</p>
                      <p className="mt-1 text-[11.5px] text-ink-faint">{line.variant.sku}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLine.mutate(line.id)}
                      className="rounded-lg p-2 text-ink-faint transition hover:bg-sand-100 hover:text-danger"
                      aria-label={t('cart.remove')}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>

                  {issue ? (
                    <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[12px] text-amber-800">
                      <AlertCircle size={13} /> {issue}
                    </p>
                  ) : null}

                  <div className="mt-auto flex items-end justify-between gap-3 pt-3">
                    <div className="inline-flex h-9 items-center rounded-lg border border-sand-300 bg-white">
                      <button
                        type="button"
                        className="grid h-full w-8 place-items-center text-ink-soft disabled:text-ink-faint"
                        onClick={() => updateLine.mutate({ itemId: line.id, quantity: line.quantity - 1 })}
                        disabled={line.quantity <= 1}
                        aria-label="decrease"
                      >
                        −
                      </button>
                      <span className="w-7 text-center text-[13px] tabular-nums">{line.quantity}</span>
                      <button
                        type="button"
                        className="grid h-full w-8 place-items-center text-ink-soft"
                        onClick={() => updateLine.mutate({ itemId: line.id, quantity: line.quantity + 1 })}
                        aria-label="increase"
                      >
                        +
                      </button>
                    </div>

                    <div className="text-end">
                      <p className="text-[14px] font-semibold text-ink">{formatMoney(line.lineTotal, locale)}</p>
                      {line.unitPrice !== line.listPrice ? (
                        <p className="text-[11.5px] text-ink-faint line-through">{formatMoney(line.listPrice, locale)}</p>
                      ) : null}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="card p-5">
            <h2 className="text-[15px] font-semibold">{t('checkout.summary')}</h2>

            <dl className="mt-4 space-y-2.5 text-[13.5px]">
              <div className="flex justify-between">
                <dt className="text-ink-muted">{t('cart.subtotal')}</dt>
                <dd className="font-medium">{formatMoney(data?.totals.subtotal ?? '0', locale)}</dd>
              </div>
              {Number(data?.totals.discount ?? 0) > 0 ? (
                <div className="flex justify-between text-olive">
                  <dt>{t('cart.discount')} {data?.coupon ? `(${data.coupon.code})` : ''}</dt>
                  <dd className="font-medium">−{formatMoney(data?.totals.discount ?? '0', locale)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-ink-muted">{t('cart.shipping')}</dt>
                <dd className={cx('font-medium', data?.totals.freeShipping && 'text-olive')}>
                  {data?.totals.freeShipping ? t('cart.shippingFree') : formatMoney(data?.totals.shipping ?? '0', locale)}
                </dd>
              </div>
              {!data?.totals.freeShipping && data?.totals.freeShippingThreshold ? (
                <p className="rounded-lg bg-olive-light px-2.5 py-2 text-[11.5px] text-olive">
                  {t('cart.shippingAdd', {
                    amount: formatMoney(
                      Math.max(0, Number(data.totals.freeShippingThreshold) - (Number(data.totals.subtotal) - Number(data.totals.discount))),
                      locale,
                    ),
                  })}
                </p>
              ) : null}
              <div className="flex justify-between border-t border-sand-200 pt-3 text-[15px]">
                <dt className="font-semibold">{t('cart.total')}</dt>
                <dd className="font-bold">{formatMoney(data?.totals.total ?? '0', locale)}</dd>
              </div>
            </dl>

            {/* Coupon */}
            <div className="mt-5 border-t border-sand-200 pt-4">
              {data?.coupon ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-sand-100 px-3 py-2.5">
                  <div>
                    <p className="text-[12.5px] font-semibold text-ink">{data.coupon.code}</p>
                    <p className={cx('text-[11.5px]', data.coupon.applicable ? 'text-olive' : 'text-danger')}>
                      {data.coupon.applicable ? t('cart.couponApplied') : data.coupon.reason ?? t('cart.couponNotApplied')}
                    </p>
                  </div>
                  <button type="button" onClick={() => removeCoupon.mutate()} className="text-[12px] text-ink-muted underline">
                    {t('cart.couponRemove')}
                  </button>
                </div>
              ) : (
                <form
                  className="flex gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!code.trim()) return;
                    applyCoupon.mutate(code.trim(), {
                      onSuccess: (result) => {
                        const applied = result.cart.coupon;
                        toast.show(
                          applied?.applicable ? t('cart.couponApplied') : applied?.reason ?? t('cart.couponNotApplied'),
                          applied?.applicable ? 'success' : 'error',
                        );
                        setCode('');
                      },
                      onError: (error) => toast.show(errorMessage(error, t('cart.couponNotApplied')), 'error'),
                    });
                  }}
                >
                  <Input value={code} onChange={(event) => setCode(event.target.value)} placeholder={t('cart.couponPlaceholder')} className="h-11" />
                  <Button type="submit" variant="secondary" loading={applyCoupon.isPending}>
                    {t('cart.couponApply')}
                  </Button>
                </form>
              )}
            </div>

            <Button
              fullWidth
              size="lg"
              className="mt-5"
              onClick={() => navigate(user ? '/checkout' : '/login', { state: { from: '/checkout' } })}
            >
              {user ? t('cart.checkout') : t('cart.needsLogin')}
            </Button>

            <Link to="/shop" className="mt-3 block text-center text-[12.5px] text-ink-muted hover:text-ink">
              {t('cart.continue')}
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
