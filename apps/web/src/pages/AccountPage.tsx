import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import {
  useAddressMutations,
  useChangePassword,
  useDeleteReview,
  useAddresses,
  useMyReviews,
  useUpdateProfile,
  errorMessage,
} from '../lib/queries';
import { Button, EmptyState, FieldError, Input, LinkButton, Skeleton } from '../components/ui';
import { formatDate } from '../lib/money';

type Tab = 'profile' | 'addresses' | 'reviews' | 'security';

export function AccountPage() {
  const { t, locale } = useI18n();
  const { user, loading, signOut, reload } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('profile');

  const addresses = useAddresses(Boolean(user));
  const reviews = useMyReviews();
  const profile = useUpdateProfile();
  const password = useChangePassword();
  const addressMutations = useAddressMutations();
  const deleteReview = useDeleteReview();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newAddress, setNewAddress] = useState({ label: 'البيت', recipient: '', phone: '', region: 'القاهرة', city: 'القاهرة', line1: '' });
  const [showAddressForm, setShowAddressForm] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setPhone(user.phone ?? '');
    }
  }, [user]);

  if (loading) {
    return <div className="page-shell py-10"><Skeleton className="h-64 w-full rounded-2xl" /></div>;
  }

  if (!user) {
    return (
      <div className="page-shell py-16">
        <EmptyState title={t('nav.account')} body={t('checkout.loginFirst')} action={<LinkButton to="/login">{t('nav.login')}</LinkButton>} />
      </div>
    );
  }

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'profile', label: t('account.profile') },
    { id: 'addresses', label: t('account.addresses') },
    { id: 'reviews', label: t('account.reviews') },
    { id: 'security', label: t('account.security') },
  ];

  return (
    <div className="page-shell py-8 lg:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight">{t('account.title')}</h1>
          <p className="mt-1 text-[13px] text-ink-muted">{user.email}</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={async () => {
            await signOut();
            navigate('/');
          }}
        >
          <LogOut size={15} /> {t('nav.logout')}
        </Button>
      </div>

      <div className="mt-6 flex gap-1 overflow-x-auto border-b border-sand-200 no-scrollbar">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={
              tab === item.id
                ? 'border-b-2 border-ink px-4 py-2.5 text-[13.5px] font-semibold text-ink'
                : 'border-b-2 border-transparent px-4 py-2.5 text-[13.5px] text-ink-muted hover:text-ink'
            }
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-6 max-w-2xl">
        {tab === 'profile' ? (
          <form
            className="card space-y-4 p-5"
            onSubmit={(event) => {
              event.preventDefault();
              profile.mutate(
                { name: name.trim(), phone: phone.trim() || null },
                {
                  onSuccess: async () => {
                    toast.show(t('account.saved'));
                    await reload();
                  },
                  onError: (error) => toast.show(errorMessage(error, t('error.unknown')), 'error'),
                },
              );
            }}
          >
            <div>
              <label className="label" htmlFor="name">{t('account.name')}</label>
              <Input id="name" value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="email">{t('account.email')}</label>
              <Input id="email" value={user.email} disabled />
            </div>
            <div>
              <label className="label" htmlFor="phone">{t('account.phone')}</label>
              <Input id="phone" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+201012345678" />
            </div>
            <Button type="submit" loading={profile.isPending}>{t('common.save')}</Button>
          </form>
        ) : null}

        {tab === 'addresses' ? (
          <div className="space-y-3">
            {addresses.data?.map((address) => (
              <div key={address.id} className="card flex items-start justify-between gap-3 p-4">
                <div className="text-[13px] leading-6">
                  <p className="font-medium text-ink">
                    {address.label}
                    {address.isDefault ? <span className="ms-2 rounded-full bg-sand-200 px-2 py-0.5 text-[10.5px]">{t('account.defaultAddress')}</span> : null}
                  </p>
                  <p className="text-ink-muted">
                    {address.recipient} · {address.phone}
                    <br />
                    {address.line1} — {address.city}, {address.region}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  {!address.isDefault ? (
                    <button type="button" className="text-[12px] text-ink-muted underline" onClick={() => addressMutations.setDefault.mutate(address.id)}>
                      {t('account.makeDefault')}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="text-[12px] text-danger underline"
                    onClick={() => addressMutations.remove.mutate(address.id)}
                  >
                    {t('common.delete')}
                  </button>
                </div>
              </div>
            ))}

            {(addresses.data?.length ?? 0) === 0 ? <p className="text-[13px] text-ink-muted">{t('account.noAddresses')}</p> : null}

            {showAddressForm ? (
              <form
                className="card space-y-3 p-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  addressMutations.create.mutate(
                    { ...newAddress, country: 'EG' },
                    {
                      onSuccess: () => {
                        toast.show(t('account.saved'));
                        setShowAddressForm(false);
                      },
                      onError: (error) => toast.show(errorMessage(error, t('error.unknown')), 'error'),
                    },
                  );
                }}
              >
                {(['label', 'recipient', 'phone', 'region', 'city', 'line1'] as const).map((key) => (
                  <div key={key}>
                    <label className="label" htmlFor={key}>{t(`checkout.${key === 'line1' ? 'line1' : key}` as 'checkout.label')}</label>
                    <Input id={key} value={newAddress[key]} onChange={(event) => setNewAddress((current) => ({ ...current, [key]: event.target.value }))} />
                  </div>
                ))}
                <FieldError />
                <Button type="submit" loading={addressMutations.create.isPending}>{t('common.save')}</Button>
              </form>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => setShowAddressForm(true)}>{t('account.addAddress')}</Button>
            )}
          </div>
        ) : null}

        {tab === 'reviews' ? (
          <div className="space-y-3">
            {(reviews.data?.length ?? 0) === 0 ? (
              <p className="text-[13px] text-ink-muted">{t('account.noReviews')}</p>
            ) : (
              reviews.data?.map((review) => (
                <div key={review.id} className="card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[13px] font-medium text-ink">{review.product?.name ?? '—'}</p>
                      <p className="mt-0.5 text-[11.5px] text-ink-faint">{formatDate(review.createdAt, locale)} · {review.rating}/5</p>
                    </div>
                    <button type="button" className="text-[12px] text-danger underline" onClick={() => deleteReview.mutate(review.id)}>
                      {t('account.deleteReview')}
                    </button>
                  </div>
                  <p className="mt-2 text-[13px] leading-6 text-ink-soft">{review.body}</p>
                </div>
              ))
            )}
          </div>
        ) : null}

        {tab === 'security' ? (
          <form
            className="card space-y-4 p-5"
            onSubmit={(event) => {
              event.preventDefault();
              password.mutate(
                { currentPassword, newPassword },
                {
                  onSuccess: async () => {
                    toast.show(t('account.passwordChanged'));
                    await signOut();
                    navigate('/login');
                  },
                  onError: (error) => toast.show(errorMessage(error, t('error.unknown')), 'error'),
                },
              );
            }}
          >
            <div>
              <label className="label" htmlFor="current">{t('account.currentPassword')}</label>
              <Input id="current" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="new">{t('account.newPassword')}</label>
              <Input id="new" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
            </div>
            <p className="text-[12px] text-ink-faint">{t('account.passwordHint')}</p>
            <Button type="submit" loading={password.isPending}>{t('account.changePassword')}</Button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
