import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, ChevronLeft, Heart, Minus, Plus, RotateCcw, ShieldCheck, Truck } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { assetUrl } from '../lib/api';
import { useToast } from '../lib/toast';
import { useAddToCart, useCreateReview, useProduct, useProductReviews, useRelatedProducts, errorMessage } from '../lib/queries';
import { useWishlistToggle } from '../lib/wishlist';
import { useQuickAdd } from '../lib/quick-add';
import { ProductGrid, SectionHeading } from '../components/product/ProductGrid';
import { Button, EmptyState, ErrorState, FieldError, Input, Price, Skeleton, Spinner, Stars, cx } from '../components/ui';
import { discountPercent, formatDate, formatMoney } from '../lib/money';
import { contentFor } from '../lib/catalog-content';
import type { Variant } from '../lib/types';

const SWATCHES: Record<string, string> = {
  'أسود': '#171717',
  'أسود مطفي': '#1C1D20',
  'أبيض': '#FFFFFF',
  'أبيض لؤلؤي': '#F1F1EE',
  'رمادي فضائي': '#4A4E55',
  'رمادي حجري': '#6E7378',
  'رمادي': '#8A8F96',
  'فضي': '#C9CCD1',
  'أزرق': '#315EF4',
  'أزرق ليلي': '#1B2B57',
};

export function ProductPage() {
  const { slug } = useParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const product = useProduct(slug);
  const related = useRelatedProducts(slug);
  const reviews = useProductReviews(slug);
  const addToCart = useAddToCart();
  const createReview = useCreateReview(slug ?? '');
  const wishlist = useWishlistToggle();
  const quickAdd = useQuickAdd();

  const [selection, setSelection] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewBody, setReviewBody] = useState('');

  const options = product.data?.options ?? [];
  const content = contentFor(slug ?? '');

  // The first variant decides the opening selection, so the page is never blank.
  useEffect(() => {
    if (!product.data || Object.keys(selection).length > 0) return;
    const first = product.data.variants.find((variant) => variant.isActive) ?? product.data.variants[0];
    if (!first) return;
    setSelection(Object.fromEntries(first.optionValues.map((entry) => [entry.option, entry.value])));
  }, [product.data, selection]);

  useEffect(() => {
    setActiveImage(0);
    setQuantity(1);
  }, [slug]);

  const selectedVariant = useMemo<Variant | null>(() => {
    if (!product.data) return null;
    const chosen = Object.entries(selection);
    if (chosen.length !== options.length) return null;
    return (
      product.data.variants.find(
        (variant) =>
          variant.isActive &&
          chosen.every(([option, value]) => variant.optionValues.some((entry) => entry.option === option && entry.value === value)),
      ) ?? null
    );
  }, [product.data, selection, options.length]);

  function isValueAvailable(optionName: string, value: string): boolean {
    if (!product.data) return false;
    return product.data.variants.some(
      (variant) =>
        variant.isActive &&
        variant.inStock &&
        variant.optionValues.some((entry) => entry.option === optionName && entry.value === value) &&
        Object.entries(selection).every(
          ([option, chosen]) =>
            option === optionName || variant.optionValues.some((entry) => entry.option === option && entry.value === chosen),
        ),
    );
  }

  if (product.isLoading) {
    return (
      <div className="page-shell grid gap-10 py-10 lg:grid-cols-2">
        <Skeleton className="aspect-square w-full rounded-2xl" />
        <div className="space-y-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-12 w-1/2" />
        </div>
      </div>
    );
  }

  if (product.isError || !product.data) {
    return (
      <div className="page-shell py-16">
        <ErrorState title={t('shop.error.title')} body={t('shop.error.body')} onRetry={() => product.refetch()} />
      </div>
    );
  }

  const item = product.data;
  const images = item.images;
  const price = selectedVariant?.effectivePrice ?? item.price.min;
  const compareAt = selectedVariant?.salePrice ? selectedVariant.price : item.price.onSale ? item.price.max : null;
  const discount = selectedVariant ? discountPercent(selectedVariant.price, selectedVariant.effectivePrice) : null;
  const available = selectedVariant?.available ?? 0;
  const summary = reviews.data?.summary;

  function add(then?: () => void) {
    if (!selectedVariant) {
      toast.show(t('product.chooseFirst', { option: options[0]?.name ?? '' }), 'info');
      return;
    }
    addToCart.mutate(
      { variantId: selectedVariant.id, quantity },
      {
        onSuccess: () => {
          toast.show(t('toast.addedToCart'));
          then?.();
        },
        onError: (error) => toast.show(errorMessage(error, t('error.unknown')), 'error'),
      },
    );
  }

  return (
    <div>
      <div className="page-shell py-5 lg:py-7">
        <nav className="flex items-center gap-2 text-[12px] text-ink-faint">
          <Link to="/" className="hover:text-ink">
            {t('nav.home')}
          </Link>
          <ChevronLeft size={12} className="rtl:hidden" />
          <ChevronLeft size={12} className="rotate-180 ltr:hidden" />
          <Link to="/shop" className="hover:text-ink">
            {t('shop.title')}
          </Link>
          <ChevronLeft size={12} className="rtl:hidden" />
          <ChevronLeft size={12} className="rotate-180 ltr:hidden" />
          <Link to={`/shop?category=${item.category.slug}`} className="hover:text-ink">
            {item.category.name}
          </Link>
        </nav>
      </div>

      <div className="page-shell grid gap-8 pb-12 lg:grid-cols-[1.08fr_1fr] lg:gap-14">
        {/* gallery */}
        <div>
          <div
            className="relative overflow-hidden rounded-3xl plate"
            onMouseMove={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              setZoom({ x: ((event.clientX - box.left) / box.width) * 100, y: ((event.clientY - box.top) / box.height) * 100 });
            }}
            onMouseLeave={() => setZoom(null)}
          >
            <div className="aspect-square w-full">
              {images[activeImage] ? (
                <img
                  src={assetUrl(images[activeImage].url)}
                  alt={images[activeImage].alt || item.name}
                  className="h-full w-full object-contain p-4 transition-transform duration-300 ease-out"
                  style={
                    zoom
                      ? { transform: 'scale(1.65)', transformOrigin: `${zoom.x}% ${zoom.y}%` }
                      : { transform: 'scale(1)' }
                  }
                  width={images[activeImage].width}
                  height={images[activeImage].height}
                />
              ) : (
                <div className="aspect-square w-full" />
              )}
            </div>

            {discount ? (
              <span className="absolute start-4 top-4 rounded-full bg-accent px-3 py-1 text-[11px] font-semibold text-white">
                {t('product.savePercent', { percent: discount })}
              </span>
            ) : null}
          </div>

          {images.length > 1 ? (
            <div className="mt-3 flex gap-2.5">
              {images.map((image, index) => (
                <button
                  key={image.id}
                  type="button"
                  onClick={() => setActiveImage(index)}
                  className={cx(
                    'h-[74px] w-[74px] overflow-hidden rounded-xl border transition',
                    index === activeImage ? 'border-ink' : 'border-line hover:border-ink/30',
                  )}
                  aria-label={image.alt}
                >
                  <img src={assetUrl(image.url)} alt={image.alt} className="h-full w-full object-contain p-1.5" />
                </button>
              ))}
            </div>
          ) : null}

          <p className="mt-3 text-[11.5px] text-ink-faint">{t('product.zoomHint')}</p>
        </div>

        {/* buy box */}
        <div>
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[10.5px] font-medium uppercase tracking-[0.16em] text-ink-faint">{item.brand.name}</p>
              <h1 className="mt-1.5 font-display text-[26px] font-semibold leading-tight tracking-tightest text-ink lg:text-[32px]">
                {item.name}
              </h1>
              {content.tagline ? <p className="mt-1.5 text-[13.5px] text-ink-muted">{content.tagline}</p> : null}
            </div>
            <button
              type="button"
              onClick={() => wishlist.onToggle(item)}
              className={cx(
                'mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-white transition hover:border-ink/30',
                wishlist.savedIds.has(item.id) && 'text-accent',
              )}
              aria-label={wishlist.savedIds.has(item.id) ? t('product.wishlistRemove') : t('product.wishlistAdd')}
            >
              <Heart size={17} fill={wishlist.savedIds.has(item.id) ? 'currentColor' : 'none'} />
            </button>
          </div>

          <a href="#reviews" className="mt-3 flex w-fit items-center gap-2 text-[12.5px] text-ink-muted hover:text-ink">
            {item.rating.count > 0 ? (
              <>
                <Stars value={Number(item.rating.average)} showValue />
                <span>{t('product.reviewsCount', { count: item.rating.count })}</span>
              </>
            ) : (
              <span>{t('product.noReviews')}</span>
            )}
          </a>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Price value={price} compareAt={compareAt} size="lg" />
            {discount ? (
              <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[11.5px] font-semibold text-accent-ink">
                {t('product.savePercent', { percent: discount })}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-[11.5px] text-ink-faint">{t('product.priceNote')}</p>

          <p className="mt-5 text-[13.5px] leading-7 text-ink-soft">{item.description}</p>

          {content.highlights.length > 0 ? (
            <ul className="mt-5 space-y-2">
              {content.highlights.map((highlight) => (
                <li key={highlight} className="flex items-start gap-2 text-[13px] text-ink-soft">
                  <Check size={15} className="mt-0.5 shrink-0 text-accent" />
                  {highlight}
                </li>
              ))}
            </ul>
          ) : null}

          {/* options */}
          <div className="mt-7 space-y-5">
            {options.map((option) => (
              <div key={option.name}>
                <div className="flex items-baseline justify-between">
                  <span className="text-[12.5px] font-medium text-ink-soft">{t('product.selectOptions', { option: option.name })}</span>
                  <span className="text-[12px] text-ink-muted">{selection[option.name]}</span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {option.values.map((value) => {
                    const active = selection[option.name] === value;
                    const availableValue = isValueAvailable(option.name, value);
                    const swatch = SWATCHES[value];
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => {
                          setSelection((current) => ({ ...current, [option.name]: value }));
                          setQuantity(1);
                        }}
                        className={cx(
                          'flex items-center gap-2 rounded-lg border px-3 py-2 text-[13px] transition',
                          active ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:border-ink/40',
                          !availableValue && 'opacity-40',
                        )}
                        aria-pressed={active}
                      >
                        {swatch ? (
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-black/10"
                            style={{ backgroundColor: swatch }}
                            aria-hidden="true"
                          />
                        ) : null}
                        {value}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* stock + quantity */}
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <div className="inline-flex h-11 items-center rounded-lg border border-line bg-white">
              <button
                type="button"
                onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                className="grid h-full w-10 place-items-center text-ink-soft disabled:text-ink-faint"
                aria-label="decrease"
                disabled={quantity <= 1}
              >
                <Minus size={14} />
              </button>
              <span className="w-9 text-center text-sm font-medium tabular-nums">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((value) => Math.min(20, value + 1))}
                className="grid h-full w-10 place-items-center text-ink-soft"
                aria-label="increase"
              >
                <Plus size={14} />
              </button>
            </div>

            <span className={cx('text-[12.5px]', available > 0 ? 'text-ink-muted' : 'text-danger')}>
              {selectedVariant === null
                ? t('product.chooseFirst', { option: options[0]?.name ?? '' })
                : available > 0
                  ? available <= (selectedVariant.lowStockThreshold || 3)
                    ? t('product.lowStock', { count: available })
                    : t('product.inStock')
                  : t('product.outOfStock')}
            </span>
          </div>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <Button
              size="lg"
              className="flex-1"
              onClick={() => add()}
              loading={addToCart.isPending}
              disabled={!selectedVariant || available <= 0}
            >
              {addToCart.isPending ? t('product.adding') : t('product.addToCart')}
            </Button>
            <Button
              size="lg"
              variant="secondary"
              className="flex-1"
              onClick={() => add(() => navigate('/cart'))}
              disabled={!selectedVariant || available <= 0}
            >
              {t('product.buyNow')}
            </Button>
          </div>

          <ul className="mt-6 space-y-2.5 border-t border-line pt-5 text-[12.5px] text-ink-muted">
            <li className="flex items-center gap-2">
              <Truck size={15} className="text-ink-faint" /> {t('product.shipNote')}
            </li>
            <li className="flex items-center gap-2">
              <RotateCcw size={15} className="text-ink-faint" /> {t('home.service.returns.title')}
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck size={15} className="text-ink-faint" /> {t('product.warrantyNote')}
            </li>
            <li className="pt-1 text-[11.5px] text-ink-faint">
              {t('product.sku')}: {selectedVariant?.sku ?? item.sku}
            </li>
          </ul>
        </div>
      </div>

      {/* specs + description */}
      <section className="border-y border-line bg-white py-12">
        <div className="page-shell grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
          <div>
            <h2 className="font-display text-[20px] font-semibold tracking-tight">{t('product.specs')}</h2>
            <dl className="mt-4 divide-y divide-line border-y border-line text-[13px]">
              {content.specs.map(([label, value]) => (
                <div key={label} className="grid grid-cols-[38%_1fr] gap-4 py-2.5">
                  <dt className="text-ink-muted">{label}</dt>
                  <dd className="text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div>
            <h2 className="font-display text-[20px] font-semibold tracking-tight">{t('product.description')}</h2>
            <p className="mt-4 text-[13.5px] leading-7 text-ink-soft">{item.description}</p>
            <p className="mt-4 text-[13.5px] leading-7 text-ink-soft">{t('product.descriptionExtra')}</p>
            <div className="mt-6 rounded-2xl bg-sand-100 p-4 text-[12.5px] leading-6 text-ink-muted">
              {t('product.shippingInfo')}
            </div>
          </div>
        </div>
      </section>

      {/* reviews */}
      <section id="reviews" className="page-shell py-12">
        <div className="grid gap-10 lg:grid-cols-[280px_1fr] lg:gap-16">
          <div>
            <h2 className="font-display text-[20px] font-semibold tracking-tight">{t('product.reviews')}</h2>
            <div className="mt-4 flex items-end gap-3">
              <span className="text-[40px] font-semibold leading-none tracking-tightest">
                {Number(summary?.average ?? item.rating.average).toFixed(1)}
              </span>
              <div className="pb-1">
                <Stars value={Number(summary?.average ?? item.rating.average)} size={16} />
                <p className="mt-1 text-[12px] text-ink-faint">
                  {t('product.reviewsCount', { count: summary?.count ?? item.rating.count })}
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-2">
              {(['5', '4', '3', '2', '1'] as const).map((star) => {
                const count = summary?.distribution[star] ?? 0;
                const total = summary?.count || 1;
                return (
                  <div key={star} className="flex items-center gap-2 text-[12px] text-ink-muted">
                    <span className="w-3 tabular-nums">{star}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sand-200">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${(count / total) * 100}%` }} />
                    </div>
                    <span className="w-5 text-end tabular-nums">{count}</span>
                  </div>
                );
              })}
            </div>

            {user ? (
              <form
                className="mt-7 space-y-3 rounded-2xl border border-line p-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (reviewBody.trim().length < 10) return;
                  createReview.mutate(
                    { rating: reviewRating, body: reviewBody.trim() },
                    {
                      onSuccess: (result) => {
                        setReviewBody('');
                        toast.show(result.published ? t('product.reviewPosted') : t('product.reviewPending'));
                      },
                      onError: (error) => toast.show(errorMessage(error, t('error.unknown')), 'error'),
                    },
                  );
                }}
              >
                <p className="text-[12.5px] font-medium">{t('product.writeReview')}</p>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button key={value} type="button" onClick={() => setReviewRating(value)} aria-label={`${value}`}>
                      <Stars value={reviewRating >= value ? value : 0} size={18} />
                    </button>
                  ))}
                </div>
                <Input value={reviewBody} onChange={(event) => setReviewBody(event.target.value)} placeholder={t('product.reviewBody')} />
                <FieldError>{reviewBody.length > 0 && reviewBody.trim().length < 10 ? t('validation.reviewShort') : null}</FieldError>
                <Button type="submit" size="sm" variant="secondary" loading={createReview.isPending} disabled={reviewBody.trim().length < 10}>
                  {t('product.reviewSubmit')}
                </Button>
                <p className="text-[11.5px] leading-5 text-ink-faint">{t('product.reviewsNeedPurchase')}</p>
              </form>
            ) : (
              <p className="mt-6 text-[12px] leading-5 text-ink-faint">{t('product.reviewsNeedPurchase')}</p>
            )}
          </div>

          <div>
            {reviews.isLoading ? (
              <Spinner />
            ) : reviews.data && reviews.data.items.length > 0 ? (
              <ul className="divide-y divide-line border-y border-line">
                {reviews.data.items.map((review) => (
                  <li key={review.id} className="py-5 first:pt-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-8 w-8 place-items-center rounded-full bg-sand-200 text-[11.5px] font-semibold text-ink-soft">
                          {review.author.slice(0, 1)}
                        </span>
                        <div>
                          <p className="text-[13px] font-medium text-ink">
                            {review.author}
                            {review.verifiedPurchase ? (
                              <span className="ms-2 rounded-full bg-olive-light px-2 py-0.5 text-[10px] font-medium text-olive">
                                {t('product.verified')}
                              </span>
                            ) : null}
                          </p>
                          <p className="text-[11.5px] text-ink-faint">{formatDate(review.createdAt, locale)}</p>
                        </div>
                      </div>
                      <Stars value={review.rating} />
                    </div>
                    <p className="mt-2.5 text-[13.5px] leading-7 text-ink-soft">{review.body}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title={t('product.noReviews')} body={t('product.noReviewsBody')} />
            )}
          </div>
        </div>
      </section>

      {related.data && related.data.length > 0 ? (
        <section className="border-t border-line py-12">
          <div className="page-shell">
            <SectionHeading title={t('product.related')} href={`/shop?category=${item.category.slug}`} linkLabel={t('home.viewAll')} />
            <div className="mt-7">
              <ProductGrid
                products={related.data}
                onToggleWishlist={wishlist.onToggle}
                savedIds={wishlist.savedIds}
                onQuickAdd={quickAdd}
              />
            </div>
          </div>
        </section>
      ) : null}

      <div className="sr-only">{formatMoney(price, locale)}</div>
    </div>
  );
}
