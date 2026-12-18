import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { useAdminBrands, useAdminCategories, useCreateProduct, useCanWriteAdmin, type NewProductInput } from '../../lib/admin';
import { AdminHeader } from './AdminLayout';
import { useToast } from '../../lib/toast';
import { Button, Input, cx } from '../../components/ui';
import { errorMessage } from '../../lib/queries';

type OptionDraft = { name: string; values: string };

/**
 * New product. The API wants the full option matrix up front (one variant per
 * combination), so the form builds the combinations from what the admin types
 * and asks for a price and a stock count on each row.
 */
export function AdminProductNew() {
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const categories = useAdminCategories();
  const brands = useAdminBrands();
  const create = useCreateProduct();
  const canWrite = useCanWriteAdmin();

  const [form, setForm] = useState({
    name: '',
    description: '',
    sku: '',
    categoryId: '',
    brandId: '',
    status: 'DRAFT' as 'DRAFT' | 'ACTIVE',
    isFeatured: false,
  });
  const [options, setOptions] = useState<OptionDraft[]>([{ name: 'اللون', values: '' }]);
  const [prices, setPrices] = useState<Record<string, { price: string; stock: string }>>({});

  const parsedOptions = options
    .map((option) => ({
      name: option.name.trim(),
      values: option.values
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean),
    }))
    .filter((option) => option.name.length > 0 && option.values.length > 0);

  const combinations = useMemo(() => {
    let rows: Array<Record<string, string>> = [{}];
    for (const option of parsedOptions) {
      const next: Array<Record<string, string>> = [];
      for (const row of rows) for (const value of option.values) next.push({ ...row, [option.name]: value });
      rows = next;
    }
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(parsedOptions)]);

  function submit() {
    const variants = combinations.map((combination) => {
      const key = Object.values(combination).join('|');
      const draft = prices[key] ?? { price: '', stock: '' };
      return {
        sku: `${form.sku.trim()}-${Object.values(combination).join('-').replace(/\s+/g, '-')}`,
        price: Number(draft.price || 0),
        salePrice: null,
        stockOnHand: Number(draft.stock || 0),
        optionValues: combination,
      };
    });

    const payload: NewProductInput = {
      name: form.name.trim(),
      description: form.description.trim(),
      sku: form.sku.trim(),
      categoryId: form.categoryId || categories.data?.[0]?.id || '',
      brandId: form.brandId || brands.data?.[0]?.id || '',
      status: form.status,
      isFeatured: form.isFeatured,
      options: parsedOptions,
      variants,
    };

    create.mutate(payload, {
      onSuccess: (product) => {
        toast.show(t('admin.products.saved'));
        navigate(`/admin/products/${product.id}`);
      },
      onError: (error) => toast.show(errorMessage(error, t('error.unknown')), 'error'),
    });
  }

  const ready = form.name.trim().length > 1 && form.description.trim().length > 9 && form.sku.trim().length > 1 && parsedOptions.length > 0;

  return (
    <div>
      <AdminHeader
        title={t('admin.products.new')}
        description={t('admin.products.newBody')}
        action={
          <Link to="/admin/products" className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-muted hover:text-ink">
            <ArrowLeft size={14} className="rtl:hidden" />
            <ArrowLeft size={14} className="rotate-180 ltr:hidden" />
            {t('admin.products.back')}
          </Link>
        }
      />

      <fieldset disabled={!canWrite} className="grid gap-4 px-5 py-6 lg:grid-cols-[1.3fr_1fr] lg:px-8">
        <section className="rounded-xl border border-line bg-white p-4">
          <h2 className="text-[13px] font-semibold">{t('admin.products.details')}</h2>
          <div className="mt-3 space-y-3">
            <div>
              <label className="label" htmlFor="new-name">{t('admin.products.name')}</label>
              <Input id="new-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="new-desc">{t('admin.products.description')}</label>
              <textarea
                id="new-desc"
                rows={4}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                className="field resize-y"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="new-sku">{t('admin.products.skuLabel')}</label>
                <Input id="new-sku" value={form.sku} onChange={(event) => setForm({ ...form, sku: event.target.value.toUpperCase() })} placeholder="NX-NEW-001" />
              </div>
              <div>
                <label className="label" htmlFor="new-status">{t('admin.products.status')}</label>
                <select id="new-status" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as 'DRAFT' | 'ACTIVE' })} className="field h-[46px]">
                  <option value="DRAFT">{t('admin.products.state.DRAFT')}</option>
                  <option value="ACTIVE">{t('admin.products.state.ACTIVE')}</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="new-cat">{t('admin.products.category')}</label>
                <select id="new-cat" value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: event.target.value })} className="field h-[46px]">
                  {categories.data?.map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="new-brand">{t('admin.products.brand')}</label>
                <select id="new-brand" value={form.brandId} onChange={(event) => setForm({ ...form, brandId: event.target.value })} className="field h-[46px]">
                  {brands.data?.map((brand) => (
                    <option key={brand.id} value={brand.id}>{brand.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-[12.5px] text-ink-soft">
              <input type="checkbox" checked={form.isFeatured} onChange={(event) => setForm({ ...form, isFeatured: event.target.checked })} className="h-4 w-4 accent-[#315EF4]" />
              {t('admin.products.featured')}
            </label>
          </div>
        </section>

        <section className="rounded-xl border border-line bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] font-semibold">{t('admin.products.options')}</h2>
            {options.length < 2 ? (
              <button type="button" onClick={() => setOptions([...options, { name: '', values: '' }])} className="inline-flex items-center gap-1 text-[12px] text-accent">
                <Plus size={13} /> {t('admin.products.addOption')}
              </button>
            ) : null}
          </div>
          <p className="mt-1 text-[11.5px] leading-5 text-ink-faint">{t('admin.products.optionsHint')}</p>

          <div className="mt-3 space-y-2">
            {options.map((option, index) => (
              <div key={index} className="flex items-start gap-2">
                <Input
                  value={option.name}
                  placeholder={t('admin.products.optionName')}
                  onChange={(event) => setOptions(options.map((entry, i) => (i === index ? { ...entry, name: event.target.value } : entry)))}
                  className="h-10 w-28"
                />
                <Input
                  value={option.values}
                  placeholder={t('admin.products.optionValues')}
                  onChange={(event) => setOptions(options.map((entry, i) => (i === index ? { ...entry, values: event.target.value } : entry)))}
                  className="h-10 flex-1"
                />
                {options.length > 1 ? (
                  <button type="button" onClick={() => setOptions(options.filter((_, i) => i !== index))} className="mt-2 text-ink-faint hover:text-danger" aria-label={t('common.delete')}>
                    <Trash2 size={15} />
                  </button>
                ) : null}
              </div>
            ))}
          </div>

          <h3 className="mt-5 text-[12.5px] font-semibold">{t('admin.products.variants')}</h3>
          <ul className="mt-2 divide-y divide-line">
            {combinations.map((combination) => {
              const key = Object.values(combination).join('|');
              const draft = prices[key] ?? { price: '', stock: '' };
              return (
                <li key={key} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1 truncate text-[12px] text-ink">{Object.values(combination).join(' / ') || t('admin.products.singleVariant')}</span>
                  <input
                    value={draft.price}
                    onChange={(event) => setPrices({ ...prices, [key]: { ...draft, price: event.target.value } })}
                    placeholder={t('admin.products.price')}
                    className="h-9 w-20 rounded-lg border border-line px-2 text-[12px] tabular-nums focus:border-accent focus:outline-none"
                  />
                  <input
                    value={draft.stock}
                    onChange={(event) => setPrices({ ...prices, [key]: { ...draft, stock: event.target.value } })}
                    placeholder={t('admin.products.stock')}
                    className="h-9 w-16 rounded-lg border border-line px-2 text-[12px] tabular-nums focus:border-accent focus:outline-none"
                  />
                </li>
              );
            })}
          </ul>

          <Button className={cx('mt-4 w-full')} onClick={submit} loading={create.isPending} disabled={!ready}>
            {t('admin.products.create')}
          </Button>
          <p className="mt-2 text-[11px] leading-5 text-ink-faint">{t('admin.products.createHint')}</p>
        </section>
      </fieldset>
    </div>
  );
}
