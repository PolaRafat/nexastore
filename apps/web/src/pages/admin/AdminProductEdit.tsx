import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { useAdminBrands, useAdminCategories, useAdminProduct, useAdjustStock, useUpdateProduct, useUpdateVariant, useCanWriteAdmin } from '../../lib/admin';
import { AdminHeader } from './AdminLayout';
import { useToast } from '../../lib/toast';
import { assetUrl } from '../../lib/api';
import { Button, Input, Skeleton, cx } from '../../components/ui';
import { formatMoney } from '../../lib/money';
import { errorMessage } from '../../lib/queries';

export function AdminProductEdit() {
  const { productId } = useParams<{ productId: string }>();
  const { t, locale } = useI18n();
  const toast = useToast();
  const product = useAdminProduct(productId);
  const categories = useAdminCategories();
  const brands = useAdminBrands();
  const updateProduct = useUpdateProduct(productId ?? '');
  const updateVariant = useUpdateVariant(productId ?? '');
  const adjustStock = useAdjustStock(productId ?? '');
  const canWrite = useCanWriteAdmin();

  const [form, setForm] = useState({ name: '', description: '', categoryId: '', brandId: '', status: 'DRAFT', isFeatured: false });
  const [prices, setPrices] = useState<Record<string, { price: string; salePrice: string }>>({});

  useEffect(() => {
    if (!product.data) return;
    setForm({
      name: product.data.name,
      description: product.data.description,
      categoryId: product.data.category.id,
      brandId: product.data.brand.id,
      status: product.data.status,
      isFeatured: product.data.isFeatured,
    });
    setPrices(
      Object.fromEntries(
        product.data.variants.map((variant) => [
          variant.id,
          { price: variant.price, salePrice: variant.salePrice ?? '' },
        ]),
      ),
    );
  }, [product.data]);

  if (product.isLoading) {
    return (
      <div className="p-6">
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  if (!product.data) {
    return (
      <div className="p-6">
        <p className="text-[13px] text-ink-muted">{t('admin.products.notFound')}</p>
      </div>
    );
  }

  const item = product.data;

  function save() {
    updateProduct.mutate(
      {
        name: form.name.trim(),
        description: form.description.trim(),
        categoryId: form.categoryId,
        brandId: form.brandId,
        status: form.status as 'DRAFT' | 'ACTIVE' | 'ARCHIVED',
        isFeatured: form.isFeatured,
      },
      {
        onSuccess: () => toast.show(t('admin.products.saved')),
        onError: (error) => toast.show(errorMessage(error, t('error.unknown')), 'error'),
      },
    );
  }

  return (
    <div>
      <AdminHeader
        title={item.name}
        description={t('admin.products.editBody')}
        action={
          <div className="flex items-center gap-3">
            <Link to={`/product/${item.slug}`} className="text-[12.5px] text-ink-muted hover:text-ink">
              {t('admin.products.viewInStore')}
            </Link>
            <Link to="/admin/products" className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-muted hover:text-ink">
              <ArrowLeft size={14} className="rtl:hidden" />
              <ArrowLeft size={14} className="rotate-180 ltr:hidden" />
              {t('admin.products.back')}
            </Link>
          </div>
        }
      />

      {/* A reviewer reads this screen; a disabled fieldset turns off every input
          and button inside it in one place, and the API refuses the writes anyway. */}
      <fieldset disabled={!canWrite} className="grid gap-4 px-5 py-6 lg:grid-cols-[1.35fr_1fr] lg:px-8">
        <section className="rounded-xl border border-line bg-white p-4">
          <h2 className="text-[13px] font-semibold">{t('admin.products.details')}</h2>

          <div className="mt-3 space-y-3">
            <div>
              <label className="label" htmlFor="name">{t('admin.products.name')}</label>
              <Input id="name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
            </div>

            <div>
              <label className="label" htmlFor="description">{t('admin.products.description')}</label>
              <textarea
                id="description"
                rows={5}
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                className="field resize-y"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="category">{t('admin.products.category')}</label>
                <select
                  id="category"
                  value={form.categoryId}
                  onChange={(event) => setForm((current) => ({ ...current, categoryId: event.target.value }))}
                  className="field h-[46px]"
                >
                  {categories.data?.map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="brand">{t('admin.products.brand')}</label>
                <select
                  id="brand"
                  value={form.brandId}
                  onChange={(event) => setForm((current) => ({ ...current, brandId: event.target.value }))}
                  className="field h-[46px]"
                >
                  {brands.data?.map((brand) => (
                    <option key={brand.id} value={brand.id}>{brand.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="status">{t('admin.products.status')}</label>
                <select
                  id="status"
                  value={form.status}
                  onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))}
                  className="field h-[46px]"
                >
                  <option value="ACTIVE">{t('admin.products.state.ACTIVE')}</option>
                  <option value="DRAFT">{t('admin.products.state.DRAFT')}</option>
                  <option value="ARCHIVED">{t('admin.products.state.ARCHIVED')}</option>
                </select>
              </div>
              <label className="flex items-end gap-2 pb-3 text-[12.5px] text-ink-soft">
                <input
                  type="checkbox"
                  checked={form.isFeatured}
                  onChange={(event) => setForm((current) => ({ ...current, isFeatured: event.target.checked }))}
                  className="h-4 w-4 accent-[#315EF4]"
                />
                {t('admin.products.featured')}
              </label>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Button onClick={save} loading={updateProduct.isPending}>{t('common.save')}</Button>
              <span className="text-[11.5px] text-ink-faint">{t('admin.products.skuLabel')}: {item.sku}</span>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-line bg-white p-4">
          <h2 className="text-[13px] font-semibold">{t('admin.products.variants')}</h2>
          <p className="mt-1 text-[11.5px] leading-5 text-ink-faint">{t('admin.products.variantsHint')}</p>

          <ul className="mt-3 divide-y divide-line">
            {item.variants.map((variant) => {
              const draft = prices[variant.id] ?? { price: variant.price, salePrice: variant.salePrice ?? '' };
              return (
                <li key={variant.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-medium text-ink">{variant.label}</p>
                      <p className="text-[11px] text-ink-faint">{variant.sku}</p>
                    </div>
                    <span
                      className={cx(
                        'shrink-0 rounded-full px-2 py-0.5 text-[10.5px]',
                        variant.available > 0 ? 'bg-olive-light text-olive' : 'bg-red-50 text-danger',
                      )}
                    >
                      {t('admin.products.stockCount', { count: variant.available })}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      value={draft.price}
                      onChange={(event) =>
                        setPrices((current) => ({ ...current, [variant.id]: { ...draft, price: event.target.value } }))
                      }
                      className="h-9 w-24 rounded-lg border border-line px-2 text-[12px] tabular-nums focus:border-accent focus:outline-none"
                      aria-label={`${variant.label} ${t('admin.products.price')}`}
                    />
                    <input
                      value={draft.salePrice}
                      onChange={(event) =>
                        setPrices((current) => ({ ...current, [variant.id]: { ...draft, salePrice: event.target.value } }))
                      }
                      placeholder={t('admin.products.salePrice')}
                      className="h-9 w-24 rounded-lg border border-line px-2 text-[12px] tabular-nums focus:border-accent focus:outline-none"
                      aria-label={`${variant.label} ${t('admin.products.salePrice')}`}
                    />

                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        updateVariant.mutate(
                          {
                            variantId: variant.id,
                            price: Number(draft.price),
                            salePrice: draft.salePrice.trim() === '' ? null : Number(draft.salePrice),
                          },
                          {
                            onSuccess: () => toast.show(t('admin.products.saved')),
                            onError: (error) => toast.show(errorMessage(error, t('error.unknown')), 'error'),
                          },
                        )
                      }
                    >
                      {t('common.save')}
                    </Button>

                    <div className="ms-auto flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => adjustStock.mutate({ variantId: variant.id, delta: 5, reason: 'admin restock' })}
                        className="h-9 rounded-lg border border-line px-2.5 text-[12px] hover:border-ink/30"
                      >
                        +5
                      </button>
                      <button
                        type="button"
                        onClick={() => adjustStock.mutate({ variantId: variant.id, delta: -1, reason: 'admin correction' })}
                        className="h-9 rounded-lg border border-line px-2.5 text-[12px] hover:border-ink/30"
                        disabled={variant.available <= 0}
                      >
                        −1
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </fieldset>

      <div className="px-5 pb-8 lg:px-8">
        <section className="rounded-xl border border-line bg-white p-4">
          <h2 className="text-[13px] font-semibold">{t('admin.products.images')}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {item.images.map((image) => (
              <div key={image.id} className="h-20 w-20 overflow-hidden rounded-lg plate">
                <img src={assetUrl(image.url)} alt={image.alt} className="h-full w-full object-contain p-1.5" />
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11.5px] text-ink-faint">
            {t('admin.products.imagesHint', { price: formatMoney(item.price.min, locale, { decimals: false }) })}
          </p>
        </section>
      </div>
    </div>
  );
}
