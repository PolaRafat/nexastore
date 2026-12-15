import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Heart, Plus } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { assetUrl } from '../../lib/api';
import { formatMoney } from '../../lib/money';
import type { ProductCard as ProductCardType } from '../../lib/types';
import { cx } from '../ui';

/**
 * One card, one link. The whole card is the target, so a thumb on a phone never
 * misses; the two controls sit above that link instead of nesting inside it,
 * because a button inside an anchor is not valid HTML and swallows the tap.
 */
export function ProductCard({
  product,
  onToggleWishlist,
  saved,
  onQuickAdd,
}: {
  product: ProductCardType;
  onToggleWishlist?: (product: ProductCardType) => void;
  saved?: boolean;
  onQuickAdd?: (product: ProductCardType) => void;
}) {
  const { t, locale } = useI18n();
  const single = product.price.min === product.price.max;

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className="group relative"
    >
      <div className="relative">
        <div className="overflow-hidden rounded-2xl plate">
          <div className="aspect-[4/5] w-full">
            {product.primaryImage ? (
              <img
                src={assetUrl(product.primaryImage.url)}
                alt={product.primaryImage.alt || product.name}
                loading="lazy"
                width={product.primaryImage.width}
                height={product.primaryImage.height}
                className="h-full w-full object-contain p-4 transition-transform duration-500 ease-out group-hover:scale-[1.04] sm:p-6"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center px-4 text-center text-[12px] text-ink-faint">
                {product.name}
              </div>
            )}
          </div>
        </div>

        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1.5">
            {product.price.onSale ? (
              <span className="rounded-full bg-accent px-2.5 py-1 text-[10.5px] font-semibold tracking-wide text-white">
                {t('product.onSale')}
              </span>
            ) : null}
            {!product.inStock ? (
              <span className="rounded-full bg-ink px-2.5 py-1 text-[10.5px] font-medium text-white">
                {t('product.outOfStock')}
              </span>
            ) : null}
          </div>

          {onToggleWishlist ? (
            <button
              type="button"
              onClick={() => onToggleWishlist(product)}
              aria-label={saved ? t('product.wishlistRemove') : t('product.wishlistAdd')}
              className={cx(
                'pointer-events-auto grid h-9 w-9 place-items-center rounded-full bg-white/85 text-ink shadow-sm backdrop-blur transition hover:bg-white',
                saved && 'text-accent',
              )}
            >
              <Heart size={16} fill={saved ? 'currentColor' : 'none'} />
            </button>
          ) : null}
        </div>

        {onQuickAdd && product.inStock ? (
          <button
            type="button"
            onClick={() => onQuickAdd(product)}
            aria-label={t('product.quickAdd')}
            className="absolute bottom-3 end-3 z-20 flex h-9 w-9 items-center justify-center gap-1.5 rounded-full bg-ink/90 text-[12.5px] font-medium text-white backdrop-blur transition-all duration-200 hover:bg-ink sm:inset-x-3 sm:h-10 sm:w-auto sm:rounded-lg sm:opacity-0 sm:group-hover:opacity-100"
          >
            <Plus size={15} />
            <span className="hidden sm:inline">{t('product.quickAdd')}</span>
          </button>
        ) : null}
      </div>

      <div className="mt-3">
        <p className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-ink-faint">{product.brand.name}</p>
        <h3 className="mt-1 line-clamp-1 text-[14px] font-medium text-ink">{product.name}</h3>

        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="whitespace-nowrap text-[14.5px] font-semibold text-ink">
            {single ? (
              <bdi>{formatMoney(product.price.min, locale)}</bdi>
            ) : (
              <>
                <bdi>{formatMoney(product.price.min, locale)}</bdi>
                <span className="px-1 font-normal text-ink-faint">–</span>
                <bdi>{formatMoney(product.price.max, locale)}</bdi>
              </>
            )}
          </span>
        </div>
        {product.rating.count > 0 ? (
          <p className="mt-0.5 whitespace-nowrap text-[11.5px] text-ink-muted">
            ★ {Number(product.rating.average).toFixed(1)} ({product.rating.count})
          </p>
        ) : null}
      </div>

      <Link to={`/product/${product.slug}`} className="absolute inset-0 z-10 rounded-2xl" aria-label={product.name} />
    </motion.article>
  );
}
