import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Banknote, CreditCard, Lock } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { useAddresses, useCart, useCheckout, errorMessage } from '../lib/queries';
import { Button, EmptyState, FieldError, Input, LinkButton, Skeleton, cx } from '../components/ui';
import { formatMoney } from '../lib/money';

type AddressForm = {
  label: string;
  recipient: string;
  phone: string;
  region: string;
  city: string;
  line1: string;
  line2: string;
};

const emptyAddress: AddressForm = { label: 'البيت', recipient: '', phone: '', region: 'القاهرة', city: 'القاهرة', line1: '', line2: '' };

export function CheckoutPage() {
  const { t, locale } = useI18n();
  const { user, loading } = useAuth();
  const cart = useCart();
  const addresses = useAddresses(Boolean(user));
  const checkout = useCheckout();
  const toast = useToast();
  const navigate = useNavigate();

  const [addressId, setAddressId] = useState<string | null>(null);
  const [form, setForm] = useState<AddressForm>(emptyAddress);
  const [method, setMethod] = useState<'COD' | 'STRIPE'>('COD');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setForm((current) => ({
      ...current,
      recipient: current.recipient || user.name,
      phone: current.phone || user.phone || '',
    }));
  }, [user]);

  useEffect(() => {
    const preferred = addresses.data?.find((address) => address.isDefault) ?? addresses.data?.[0];
    if (preferred && !addressId) setAddressId(preferred.id);
  }, [addresses.data, addressId]);

  if (loading) return <div className="page-shell py-10"><Skeleton className="h-72 w-full rounded-2xl" /></div>;

  if (!user) {
    return (
      <div className="page-shell py-16">
        <EmptyState
          title={t('checkout.loginFirst')}
          action={<LinkButton to="/login" state={{ from: '/checkout' }}>{t('nav.login')}</LinkButton>}
        />
      </div>
    );
  }

  const data = cart.data;
  if (!cart.isLoading && (data?.items.length ?? 0) === 0) {
    return (
      <div className="page-shell py-16">
        <EmptyState title={t('checkout.empty')} action={<LinkButton to="/shop">{t('cart.empty.action')}</LinkButton>} />
      </div>
    );
  }

  const useNewAddress = addressId === null;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const payload = useNewAddress
      ? {
          paymentMethod: method,
          address: {
            recipient: form.recipient.trim(),
            phone: form.phone.trim(),
            country: 'EG',
            region: form.region.trim(),
            city: form.city.trim(),
            line1: form.line1.trim(),
            ...(form.line2.trim() ? { line2: form.line2.trim() } : {}),
          },
          customerName: form.recipient.trim(),
          phone: form.phone.trim(),
        }
      : { paymentMethod: method, addressId: addressId as string };

    checkout.mutate(payload, {
      onSuccess: (order) => {
        if (order.redirectUrl) {
          window.location.assign(order.redirectUrl);
          return;
        }
        toast.show(t('checkout.success'));
        navigate(`/orders/${order.id}`, { replace: true });
      },
      onError: (caught) => {
        const message = errorMessage(caught, t('error.unknown'));
        setError(message);
        toast.show(message, 'error');
      },
    });
  }

  const field = (key: keyof AddressForm, label: string, placeholder?: string, required = true) => (
    <div>
      <label className="label" htmlFor={key}>{label}</label>
      <Input
        id={key}
        value={form[key]}
        placeholder={placeholder}
        required={required}
        onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
      />
    </div>
  );

  return (
    <form onSubmit={submit} className="page-shell py-8 lg:py-10">
      <h1 className="text-[26px] font-bold tracking-tight">{t('checkout.title')}</h1>

      <div className="mt-7 grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:gap-12">
        <div className="space-y-6">
          {/* Address */}
          <section className="card p-5">
            <h2 className="text-[15px] font-semibold">{t('checkout.address')}</h2>

            {addresses.data && addresses.data.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {addresses.data.map((address) => (
                  <label
                    key={address.id}
                    className={cx(
                      'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition',
                      addressId === address.id ? 'border-ink bg-sand-50' : 'border-sand-300 hover:border-ink/30',
                    )}
                  >
                    <input
                      type="radio"
                      name="address"
                      className="mt-1"
                      checked={addressId === address.id}
                      onChange={() => setAddressId(address.id)}
                    />
                    <span className="text-[13px] leading-6">
                      <span className="font-medium text-ink">{address.label}</span>
                      {address.isDefault ? <span className="ms-2 rounded-full bg-sand-200 px-2 py-0.5 text-[10.5px]">{t('account.defaultAddress')}</span> : null}
                      <span className="mt-1 block text-ink-muted">
                        {address.recipient} · {address.phone}
                        <br />
                        {address.line1}
                        {address.line2 ? `, ${address.line2}` : ''} — {address.city}, {address.region}
                      </span>
                    </span>
                  </label>
                ))}
                <button type="button" onClick={() => setAddressId(null)} className="text-[12.5px] text-ink-muted underline">
                  {t('checkout.newAddress')}
                </button>
              </div>
            ) : null}

            {useNewAddress ? (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {field('recipient', t('checkout.name'))}
                {field('phone', t('checkout.phone'), '+201012345678')}
                {field('region', t('checkout.region'))}
                {field('city', t('checkout.city'))}
                <div className="sm:col-span-2">{field('line1', t('checkout.line1'))}</div>
                <div className="sm:col-span-2">{field('line2', t('checkout.line2'), '', false)}</div>
              </div>
            ) : null}
          </section>

          {/* Payment */}
          <section className="card p-5">
            <h2 className="text-[15px] font-semibold">{t('checkout.payment')}</h2>
            <div className="mt-4 space-y-2.5">
              <label className={cx('flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition', method === 'COD' ? 'border-ink bg-sand-50' : 'border-sand-300 hover:border-ink/30')}>
                <input type="radio" name="payment" className="mt-1" checked={method === 'COD'} onChange={() => setMethod('COD')} />
                <span>
                  <span className="flex items-center gap-2 text-[13.5px] font-medium text-ink"><Banknote size={16} /> {t('checkout.paymentCod')}</span>
                  <span className="mt-1 block text-[12px] leading-5 text-ink-muted">{t('checkout.paymentCodHint')}</span>
                </span>
              </label>

              <label className={cx('flex cursor-not-allowed items-start gap-3 rounded-xl border border-sand-300 p-3.5 opacity-60')}>
                <input type="radio" name="payment" className="mt-1" disabled />
                <span>
                  <span className="flex items-center gap-2 text-[13.5px] font-medium text-ink"><CreditCard size={16} /> {t('checkout.paymentCard')}</span>
                  <span className="mt-1 block text-[12px] leading-5 text-ink-muted">{t('checkout.paymentCardOff')}</span>
                </span>
              </label>
            </div>
          </section>
        </div>

        {/* Summary */}
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="card p-5">
            <h2 className="text-[15px] font-semibold">{t('checkout.summary')}</h2>
            <ul className="mt-4 space-y-3">
              {data?.items.map((line) => (
                <li key={line.id} className="flex justify-between gap-3 text-[13px]">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">{line.product.name}</span>
                    <span className="text-[11.5px] text-ink-faint">{line.variant.label} × {line.quantity}</span>
                  </span>
                  <span className="shrink-0 font-medium">{formatMoney(line.lineTotal, locale)}</span>
                </li>
              ))}
            </ul>

            <dl className="mt-4 space-y-2 border-t border-sand-200 pt-4 text-[13.5px]">
              <div className="flex justify-between"><dt className="text-ink-muted">{t('cart.subtotal')}</dt><dd>{formatMoney(data?.totals.subtotal ?? '0', locale)}</dd></div>
              {Number(data?.totals.discount ?? 0) > 0 ? (
                <div className="flex justify-between text-olive"><dt>{t('cart.discount')}</dt><dd>−{formatMoney(data?.totals.discount ?? '0', locale)}</dd></div>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-ink-muted">{t('cart.shipping')}</dt>
                <dd className={cx(data?.totals.freeShipping && 'text-olive')}>
                  {data?.totals.freeShipping ? t('cart.shippingFree') : formatMoney(data?.totals.shipping ?? '0', locale)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-sand-200 pt-3 text-[15px]">
                <dt className="font-semibold">{t('cart.total')}</dt>
                <dd className="font-bold">{formatMoney(data?.totals.total ?? '0', locale)}</dd>
              </div>
            </dl>

            {error ? <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-danger">{error}</p> : null}

            <Button type="submit" fullWidth size="lg" className="mt-5" loading={checkout.isPending}>
              {checkout.isPending ? t('checkout.placing') : t('checkout.placeOrder')}
            </Button>

            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11.5px] text-ink-faint">
              <Lock size={12} /> {t('checkout.paymentCodHint')}
            </p>
          </div>
        </aside>
      </div>

      <Link to="/cart" className="mt-6 inline-block text-[12.5px] text-ink-muted hover:text-ink">{t('common.back')}</Link>
      <FieldError />
    </form>
  );
}
