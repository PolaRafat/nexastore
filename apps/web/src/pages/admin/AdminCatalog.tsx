import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import {
  useAdminBrands,
  useAdminCategories,
  useAdminCoupons,
  useAdminReviews,
  useCreateBrand,
  useCreateCategory,
  useCreateCoupon,
  useDeleteBrand,
  useDeleteCategory,
  useDeleteCoupon,
  useCanWriteAdmin,
} from '../../lib/admin';
import { AdminHeader } from './AdminLayout';
import { useToast } from '../../lib/toast';
import { Button, Input, Skeleton } from '../../components/ui';
import { errorMessage } from '../../lib/queries';
import { formatMoney } from '../../lib/money';

function useReport() {
  const toast = useToast();
  const { t } = useI18n();
  return (error: unknown) => toast.show(errorMessage(error, t('error.unknown')), 'error');
}

export function AdminCatalog() {
  const { t } = useI18n();
  const toast = useToast();
  const report = useReport();
  const categories = useAdminCategories();
  const brands = useAdminBrands();
  const createCategory = useCreateCategory();
  const createBrand = useCreateBrand();
  const deleteCategory = useDeleteCategory();
  const deleteBrand = useDeleteBrand();
  const canWrite = useCanWriteAdmin();

  const [categoryName, setCategoryName] = useState('');
  const [categoryDescription, setCategoryDescription] = useState('');
  const [brandName, setBrandName] = useState('');

  return (
    <div>
      <AdminHeader title={t('admin.catalog.title')} description={t('admin.catalog.body')} />

      <div className="grid gap-4 px-5 py-6 lg:grid-cols-2 lg:px-8">
        <section className="rounded-xl border border-line bg-white">
          <h2 className="border-b border-line px-4 py-3 text-[13px] font-semibold">{t('admin.catalog.categories')}</h2>

          {canWrite ? (
          <form
            className="space-y-2 border-b border-line p-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (categoryName.trim().length < 2) return;
              createCategory.mutate(
                { name: categoryName.trim(), ...(categoryDescription.trim() ? { description: categoryDescription.trim() } : {}) },
                {
                  onSuccess: () => {
                    setCategoryName('');
                    setCategoryDescription('');
                    toast.show(t('admin.products.saved'));
                  },
                  onError: report,
                },
              );
            }}
          >
            <div className="flex gap-2">
              <Input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder={t('admin.catalog.categoryName')} className="h-10" />
              <Button type="submit" size="sm" loading={createCategory.isPending}>
                <Plus size={14} /> {t('common.add')}
              </Button>
            </div>
            <Input value={categoryDescription} onChange={(event) => setCategoryDescription(event.target.value)} placeholder={t('admin.catalog.categoryDescription')} className="h-10" />
          </form>
          ) : null}

          {categories.isLoading ? (
            <div className="space-y-2 p-4"><Skeleton className="h-9 w-full" /></div>
          ) : (
            <ul className="divide-y divide-line">
              {categories.data?.map((category) => (
                <li key={category.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[12.5px]">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">{category.name}</span>
                    <span className="text-[11px] text-ink-faint">{category.slug} · {category.productCount}</span>
                  </span>
                  {canWrite ? (
                    <button
                      type="button"
                      onClick={() => deleteCategory.mutate(category.id, { onError: report })}
                      className="text-ink-faint transition hover:text-danger"
                      aria-label={t('common.delete')}
                    >
                      <Trash2 size={14} />
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-line bg-white">
          <h2 className="border-b border-line px-4 py-3 text-[13px] font-semibold">{t('admin.catalog.brands')}</h2>

          {canWrite ? (
          <form
            className="flex gap-2 border-b border-line p-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (brandName.trim().length < 2) return;
              createBrand.mutate(
                { name: brandName.trim() },
                { onSuccess: () => { setBrandName(''); toast.show(t('admin.products.saved')); }, onError: report },
              );
            }}
          >
            <Input value={brandName} onChange={(event) => setBrandName(event.target.value)} placeholder={t('admin.catalog.brandName')} className="h-10" />
            <Button type="submit" size="sm" loading={createBrand.isPending}>
              <Plus size={14} /> {t('common.add')}
            </Button>
          </form>
          ) : null}

          {brands.isLoading ? (
            <div className="space-y-2 p-4"><Skeleton className="h-9 w-full" /></div>
          ) : (
            <ul className="divide-y divide-line">
              {brands.data?.map((brand) => (
                <li key={brand.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[12.5px]">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">{brand.name}</span>
                    <span className="text-[11px] text-ink-faint">{brand.slug} · {brand.productCount}</span>
                  </span>
                  {canWrite ? (
                    <button
                      type="button"
                      onClick={() => deleteBrand.mutate(brand.id, { onError: report })}
                      className="text-ink-faint transition hover:text-danger"
                      aria-label={t('common.delete')}
                    >
                      <Trash2 size={14} />
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

export function AdminCoupons() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const report = useReport();
  const coupons = useAdminCoupons();
  const create = useCreateCoupon();
  const remove = useDeleteCoupon();
  const canWrite = useCanWriteAdmin();

  const [form, setForm] = useState({ code: '', kind: 'PERCENT' as 'PERCENT' | 'FIXED', value: '', minSubtotal: '' });

  return (
    <div>
      <AdminHeader title={t('admin.coupons.title')} description={t('admin.coupons.body')} />

      <div className="px-5 py-6 lg:px-8">
        {canWrite ? (
        <form
          className="flex flex-wrap items-end gap-2 rounded-xl border border-line bg-white p-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (form.code.trim().length < 3 || !form.value) return;
            const amount = Number(form.value);
            create.mutate(
              {
                code: form.code.trim(),
                kind: form.kind,
                ...(form.kind === 'PERCENT' ? { percentBps: Math.round(amount * 100) } : { fixedAmount: amount }),
                minSubtotal: Number(form.minSubtotal || 0),
              },
              {
                onSuccess: () => {
                  setForm({ code: '', kind: 'PERCENT', value: '', minSubtotal: '' });
                  toast.show(t('admin.products.saved'));
                },
                onError: report,
              },
            );
          }}
        >
          <div>
            <label className="label" htmlFor="coupon-code">{t('admin.coupons.code')}</label>
            <Input id="coupon-code" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })} placeholder="WELCOME10" className="h-10 w-40" />
          </div>
          <div>
            <label className="label" htmlFor="coupon-kind">{t('admin.coupons.kind')}</label>
            <select id="coupon-kind" value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value as 'PERCENT' | 'FIXED' })} className="h-10 rounded-lg border border-line bg-white px-2 text-[12.5px]">
              <option value="PERCENT">{t('admin.coupons.percent')}</option>
              <option value="FIXED">{t('admin.coupons.fixed')}</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="coupon-value">{form.kind === 'PERCENT' ? t('admin.coupons.percentValue') : t('admin.coupons.fixedValue')}</label>
            <Input id="coupon-value" value={form.value} onChange={(event) => setForm({ ...form, value: event.target.value })} placeholder={form.kind === 'PERCENT' ? '10' : '100'} className="h-10 w-24" />
          </div>
          <div>
            <label className="label" htmlFor="coupon-min">{t('admin.coupons.minSubtotal')}</label>
            <Input id="coupon-min" value={form.minSubtotal} onChange={(event) => setForm({ ...form, minSubtotal: event.target.value })} placeholder="0" className="h-10 w-24" />
          </div>
          <Button type="submit" loading={create.isPending}>
            <Plus size={14} /> {t('common.add')}
          </Button>
        </form>
        ) : null}

        <div className="mt-4 overflow-hidden rounded-xl border border-line bg-white">
          {coupons.isLoading ? (
            <div className="space-y-2 p-4"><Skeleton className="h-10 w-full" /></div>
          ) : coupons.data && coupons.data.length > 0 ? (
            <table className="w-full text-[12.5px]">
              <thead className="bg-sand-50 text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 text-start font-medium">{t('admin.coupons.code')}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t('admin.coupons.value')}</th>
                  <th className="hidden px-4 py-2.5 text-start font-medium sm:table-cell">{t('admin.coupons.minSubtotal')}</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {coupons.data.map((coupon) => (
                  <tr key={coupon.id}>
                    <td className="px-4 py-2.5 font-medium text-ink">{coupon.code}</td>
                    <td className="px-4 py-2.5 tabular-nums">
                      {coupon.kind === 'PERCENT'
                        ? `${((coupon.percentBps ?? 0) / 100).toFixed(0)}%`
                        : formatMoney(coupon.fixedAmount ?? '0', locale)}
                    </td>
                    <td className="hidden px-4 py-2.5 tabular-nums text-ink-muted sm:table-cell">{formatMoney(coupon.minSubtotal, locale)}</td>
                    <td className="px-4 py-2.5 text-end">
                      {canWrite ? (
                        <button type="button" onClick={() => remove.mutate(coupon.id, { onError: report })} className="text-ink-faint hover:text-danger" aria-label={t('common.delete')}>
                          <Trash2 size={14} />
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="px-4 py-10 text-center text-[13px] text-ink-muted">{t('admin.coupons.empty')}</p>
          )}
        </div>
      </div>
    </div>
  );
}

export function AdminReviews() {
  const { t, locale } = useI18n();
  const reviews = useAdminReviews();

  return (
    <div>
      <AdminHeader title={t('admin.reviews.title')} description={t('admin.reviews.body')} />

      <div className="px-5 py-6 lg:px-8">
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          {reviews.isLoading ? (
            <div className="space-y-2 p-4"><Skeleton className="h-14 w-full" /></div>
          ) : reviews.data && reviews.data.length > 0 ? (
            <ul className="divide-y divide-line">
              {reviews.data.map((review) => (
                <li key={review.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-3 text-[12.5px]">
                    <span className="font-medium text-ink">{review.product?.name ?? '—'}</span>
                    <span className="text-ink-faint">
                      {review.author} · ★ {review.rating} · {new Date(review.createdAt).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB')}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[12.5px] leading-6 text-ink-soft">{review.body}</p>
                  <span className="mt-1 inline-flex rounded-full bg-sand-100 px-2 py-0.5 text-[10.5px] text-ink-muted">
                    {t(`admin.reviews.state.${review.state}` as 'admin.reviews.state.PUBLISHED')}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-10 text-center text-[13px] text-ink-muted">{t('admin.reviews.empty')}</p>
          )}
        </div>
        <p className="mt-3 text-[11.5px] text-ink-faint">{t('admin.reviews.readOnly')}</p>
      </div>
    </div>
  );
}
