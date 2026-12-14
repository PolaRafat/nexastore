import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Heart, Minus, Plus, ShieldCheck, Truck } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { assetUrl } from '../lib/api';
import { useToast } from '../lib/toast';
import { useAddToCart, useProduct, useProductReviews, useRelatedProducts, errorMessage } from '../lib/queries';
import { useWishlistToggle } from '../lib/wishlist';
import { ProductGrid } from '../components/product/ProductGrid';
import { Button, EmptyState, ErrorState, FieldError, Input, Price, Skeleton, Spinner, Stars, cx } from '../components/ui';
import { discountPercent, formatDate, formatMoney } from '../lib/money';
import type { Variant } from '../lib/types';

export function ProductPage() {
  const { slug } = useParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const toast = useToast();
  const { user } = useAuth();
  const product = useProduct(slug);
  const related = useRelatedProducts(slug);
  const reviews = useProductReviews(slug);
  const addToCart = useAddToCart();
  const wishlist = useWishlistToggle();

  const [selection, setSelection] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewBody, setReviewBody] = useState('');

  const options = product.data?.options ?? [];

  // The first variant decides the opening selection, so the page is never blank.
  useEffect(() => {
    if (!product.data || Object.keys(selection).length > 0) return;
    const first = product.data.variants.find((variant) => variant.isActive) ?? product.data.variants[0];
    if (!first) return;
    setSelection(Object.fromEntries(first.optionValues.map((entry) => [entry.option, entry.value])));
  }, [product.data, selection]);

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
            option === optionName ||
            variant.optionValues.some((entry) => entry.option === option && entry.value === chosen),
        ),
    );
  }

  if (product.isLoading) {
    return (
      <div className="page-shell grid gap-10 py-10 lg:grid-cols-2">
        <Skeleton className="aspect-square w-full rounded-3xl" />
        <div className="space-y-4">
          <Skeleton className="h-8 w-2/3" />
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
  const images = item.images.length > 0 ? item.images : [];
  const price = selectedVariant?.effectivePrice ?? item.price.min;
  const compareAt = selectedVariant?.salePrice ? selectedVariant.price : item.price.onSale ? item.price.max : null;
  const discount = selectedVariant ? discountPercent(selectedVariant.price, selectedVariant.effectivePrice) : null;
  const available = selectedVariant?.available ?? 0;

  function add() {
    if (!selectedVariant) {
      toast.show(t('product.chooseFirst', { option: options[0]?.name ?? '' }), 'info');
      return;
    }
    addToCart.mutate(
      { variantId: selectedVariant.id, quantity },
      {
        onSuccess: () => toast.show(t('toast.addedToCart')),
        onError: (error) => toast.show(errorMessage(error, t('error.unknown')), 'error'),
      },
    );
  }

  return (
    <div>
      <div className="page-shell py-6 lg:py-10">
        <nav className="mb-5 flex items-center gap-2 text-[12.5px] text-ink-faint">
          <Link to="/" className="hover:text-ink">{t('brand.name')}</Link>
          <span>/</span>
          <Link to={`/shop?category=${item.category.slug}`} className="hover:text-ink">{item.category.name}</Link>
          <span>/</span>
          <span className="text-ink-soft">{item.name}</span>
        </nav>

        <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
          {/* Gallery */}
          <div>
            <div className="overflow-hidden rounded-3xl bg-sand-100">
              {images[activeImage] ? (
                <img
                  src={assetUrl(images[activeImage].url)}
                  alt={images[activeImage].alt || item.name}
                  className="aspect-square w-full object-cover"
                  width={images[activeImage].width}
                  height={images[activeImage].height}
                />
              ) : (
                <div className="aspect-square w-full" />
              )}
            </div>
            {images.length > 1 ? (
              <div className="mt-3 flex gap-3">
                {images.map((image, index) => (
                  <button
                    key={image.id}
                    type="button"
                    onClick={() => setActiveImage(index)}
                    className={cx(
                      'h-20 w-20 overflow-hidden rounded-xl border-2 transition',
                      index === activeImage ? 'border-ink' : 'border-transparent opacity-70 hover:opacity-100',
                    )}
                    aria-label={image.alt}
                  >
                    <img src={assetUrl(image.url)} alt={image.alt} className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Buy box */}
          <div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11.5px] font-medium uppercase tracking-[0.18em] text-ink-faint">{item.brand.name}</p>
                <h1 className="mt-2 text-[28px] font-bold leading-tight tracking-tight text-ink lg:text-[32px]">{item.name}</h1>
              </div>
              <button
                type="button"
                onClick={() => wishlist.onToggle(item)}
                className={cx(
                  'mt-1 grid h-11 w-11 place-items-center rounded-full border border-sand-300 bg-white transition hover:border-ink/40',
                  wishlist.savedIds.has(item.id) && 'text-clay',
                )}
                aria-label={wishlist.savedIds.has(item.id) ? t('product.wishlistRemove') : t('product.wishlistAdd')}
              >
                <Heart size={18} fill={wishlist.savedIds.has(item.id) ? 'currentColor' : 'none'} />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Price value={price} compareAt={compareAt} size="lg" />
              {discount ? (
                <span className="rounded-full bg-clay-light px-2.5 py-1 text-[11.5px] font-semibold text-clay-dark">
                  {t('product.savePercent', { percent: discount })}
                </span>
              ) : null}
            </div>

            <div className="mt-3 flex items-center gap-3 text-[12.5px] text-ink-muted">
              {item.rating.count > 0 ? (
                <>
                  <Stars value={Number(item.rating.average)} showValue />
                  <span>{t('product.reviewsCount', { count: item.rating.count })}</span>
                </>
              ) : (
                <span>{t('product.noReviews')}</span>
              )}
            </div>

            <p className="mt-5 text-[14px] leading-7 text-ink-soft">{item.description}</p>

            {/* Options */}
            <div className="mt-6 space-y-5">
              {options.map((option) => (
                <div key={option.name}>
                  <div className="flex items-baseline justify-between">
                    <span className="text-[12.5px] font-semibold text-ink-soft">{t('product.selectOptions', { option: option.name })}</span>
                    <span className="text-[12px] text-ink-faint">{selection[option.name]}</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {option.values.map((value) => {
                      const active = selection[option.name] === value;
                      const availableValue = isValueAvailable(option.name, value);
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => {
                            setSelection((current) => ({ ...current, [option.name]: value }));
                            setQuantity(1);
                          }}
                          className={cx(
                            'min-w-[52px] rounded-xl border px-3.5 py-2 text-[13px] transition',
                            active ? 'border-ink bg-ink text-sand-50' : 'border-sand-300 bg-white text-ink hover:border-ink/40',
                            !availableValue && 'opacity-45',
                          )}
                        >
                          {value}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Stock + quantity */}
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <div className="inline-flex h-11 items-center rounded-xl border border-sand-300 bg-white">
                <button type="button" onClick={() => setQuantity((value) => Math.max(1, value - 1))} className="grid h-full w-10 place-items-center text-ink-soft" aria-label="decrease">
                  <Minus size={14} />
                </button>
                <span className="w-9 text-center text-sm font-medium tabular-nums">{quantity}</span>
                <button type="button" onClick={() => setQuantity((value) => Math.min(20, value + 1))} className="grid h-full w-10 place-items-center text-ink-soft" aria-label="increase">
                  <Plus size={14} />
                </button>
              </div>

              <span className={cx('text-[12.5px]', available > 0 ? 'text-ink-muted' : 'text-danger')}>
                {selectedVariant === null
                  ? t('product.outOfStock')
                  : available > 0
                    ? available <= (selectedVariant.lowStockThreshold || 3)
                      ? t('product.lowStock', { count: available })
                      : t('product.inStock')
                    : t('product.outOfStock')}
              </span>
            </div>

            <Button
              fullWidth
              size="lg"
              className="mt-5"
              onClick={add}
              loading={addToCart.isPending}
              disabled={!selectedVariant || available <= 0}
            >
              {addToCart.isPending ? t('product.adding') : t('product.addToCart')}
            </Button>

            <ul className="mt-6 space-y-2.5 border-t border-sand-200 pt-5 text-[12.5px] text-ink-muted">
              <li className="flex items-center gap-2"><Truck size={15} /> {t('home.service.shipping.title')}</li>
              <li className="flex items-center gap-2"><ShieldCheck size={15} /> {t('home.service.returns.title')}</li>
              <li className="text-[12px] text-ink-faint">{t('product.sku')}: {selectedVariant?.sku ?? item.sku}</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Reviews */}
      <section className="border-t border-sand-200 bg-white py-12">
        <div className="page-shell grid gap-10 lg:grid-cols-[300px_1fr]">
          <div>
            <h2 className="text-[20px] font-bold tracking-tight">{t('product.reviews')}</h2>
            <div className="mt-4 flex items-end gap-3">
              <span className="text-[40px] font-bold leading-none">{Number(reviews.data?.summary.average ?? item.rating.average).toFixed(1)}</span>
              <div className="pb-1">
                <Stars value={Number(reviews.data?.summary.average ?? item.rating.average)} size={16} />
                <p className="mt-1 text-[12px] text-ink-faint">
                  {t('product.reviewsCount', { count: reviews.data?.summary.count ?? item.rating.count })}
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-2">
              {(['5', '4', '3', '2', '1'] as const).map((star) => {
                const count = reviews.data?.summary.distribution[star] ?? 0;
                const total = reviews.data?.summary.count || 1;
                return (
                  <div key={star} className="flex items-center gap-2 text-[12px] text-ink-muted">
                    <span className="w-3">{star}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sand-200">
                      <div className="h-full rounded-full bg-clay" style={{ width: `${(count / total) * 100}%` }} />
                    </div>
                    <span className="w-6 text-end tabular-nums">{count}</span>
                  </div>
                );
              })}
            </div>

            {user ? (
              <form
                className="mt-7 space-y-3 rounded-2xl border border-sand-200 p-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (reviewBody.trim().length < 10) return;
                  toast.show(t('product.reviewPosted'));
                }}
              >
                <p className="text-[12.5px] font-semibold">{t('product.writeReview')}</p>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button key={value} type="button" onClick={() => setReviewRating(value)} aria-label={`${value}`}>
                      <Stars value={reviewRating >= value ? value : 0} size={18} />
                    </button>
                  ))}
                </div>
                <Input value={reviewBody} onChange={(event) => setReviewBody(event.target.value)} placeholder={t('product.reviewBody')} />
                <FieldError>{reviewBody.length > 0 && reviewBody.trim().length < 10 ? t('validation.reviewShort') : null}</FieldError>
                <Button type="submit" size="sm" variant="secondary" disabled={reviewBody.trim().length < 10}>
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
              <ul className="space-y-5">
                {reviews.data.items.map((review) => (
                  <li key={review.id} className="border-b border-sand-200 pb-5 last:border-0">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-9 w-9 place-items-center rounded-full bg-sand-200 text-[12px] font-semibold text-ink-soft">
                          {review.author.slice(0, 1)}
                        </span>
                        <div>
                          <p className="text-[13px] font-medium text-ink">{review.author}</p>
                          <p className="text-[11.5px] text-ink-faint">{formatDate(review.createdAt, locale)}</p>
                        </div>
                      </div>
                      <Stars value={review.rating} />
                    </div>
                    <p className="mt-3 text-[13.5px] leading-7 text-ink-soft">{review.body}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title={t('product.noReviews')} />
            )}
          </div>
        </div>
      </section>

      {/* Related */}
      {related.data && related.data.length > 0 ? (
        <section className="page-shell py-12">
          <h2 className="text-[20px] font-bold tracking-tight">{t('product.related')}</h2>
          <div className="mt-6">
            <ProductGrid products={related.data} onToggleWishlist={wishlist.onToggle} savedIds={wishlist.savedIds} />
          </div>
        </section>
      ) : null}

      <div className="sr-only">{formatMoney(price, locale)}</div>
    </div>
  );
}
