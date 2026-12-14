import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Heart } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { assetUrl } from '../../lib/api';
import { formatMoney } from '../../lib/money';
import type { ProductCard as ProductCardType } from '../../lib/types';
import { cx } from '../ui';

export function ProductCard({
  product,
  onToggleWishlist,
  saved,
}: {
  product: ProductCardType;
  onToggleWishlist?: (product: ProductCardType) => void;
  saved?: boolean;
}) {
  const { t, locale } = useI18n();
  const onSale = product.price.onSale;
  const single = product.price.min === product.price.max;

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.3 }}
      className="group relative"
    >
      <Link to={`/product/${product.slug}`} className="block">
        <div className="relative overflow-hidden rounded-2xl bg-sand-100">
          <div className="aspect-square w-full">
            {product.primaryImage ? (
              <img
                src={assetUrl(product.primaryImage.url)}
                alt={product.primaryImage.alt || product.name}
                loading="lazy"
                width={product.primaryImage.width}
                height={product.primaryImage.height}
                className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[12px] text-ink-faint">
                {product.name}
              </div>
            )}
          </div>

          <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
            <div className="flex flex-col gap-1.5">
              {onSale ? (
                <span className="rounded-full bg-clay px-2.5 py-1 text-[10.5px] font-semibold tracking-wide text-white">
                  {t('product.onSale')}
                </span>
              ) : null}
              {!product.inStock ? (
                <span className="rounded-full bg-ink/85 px-2.5 py-1 text-[10.5px] font-medium text-sand-50">
                  {t('product.outOfStock')}
                </span>
              ) : null}
            </div>

            {onToggleWishlist ? (
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  onToggleWishlist(product);
                }}
                aria-label={saved ? t('product.wishlistRemove') : t('product.wishlistAdd')}
                className={cx(
                  'grid h-9 w-9 place-items-center rounded-full border border-white/60 bg-white/85 text-ink shadow-sm backdrop-blur transition hover:bg-white',
                  saved && 'text-clay',
                )}
              >
                <Heart size={16} fill={saved ? 'currentColor' : 'none'} />
              </button>
            ) : null}
          </div>
        </div>

        <div className="mt-3 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="line-clamp-1 text-[14px] font-medium text-ink">{product.name}</h3>
            <span className="shrink-0 text-[11px] uppercase tracking-wide text-ink-faint">{product.brand.name}</span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="whitespace-nowrap text-[14px] font-semibold text-ink">
              {single ? (
                <bdi>{formatMoney(product.price.min, locale)}</bdi>
              ) : (
                <>
                  <bdi>{formatMoney(product.price.min, locale)}</bdi>
                  <span className="px-1 text-ink-faint">–</span>
                  <bdi>{formatMoney(product.price.max, locale)}</bdi>
                </>
              )}
            </span>
            {product.rating.count > 0 ? (
              <span className="text-[11.5px] text-ink-faint">
                ★ {Number(product.rating.average).toFixed(1)} ({product.rating.count})
              </span>
            ) : null}
          </div>
        </div>
      </Link>
    </motion.article>
  );
}
