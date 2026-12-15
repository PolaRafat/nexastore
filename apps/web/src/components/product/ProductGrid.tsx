import { Link } from 'react-router-dom';
import type { ProductCard as ProductCardType } from '../../lib/types';
import { ProductCard } from './ProductCard';
import { ProductCardSkeleton } from '../ui';

export function ProductGrid({
  products,
  loading,
  skeletonCount = 8,
  onToggleWishlist,
  savedIds,
  onQuickAdd,
  columns = 4,
}: {
  products?: ProductCardType[];
  loading?: boolean;
  skeletonCount?: number;
  onToggleWishlist?: (product: ProductCardType) => void;
  savedIds?: Set<string>;
  onQuickAdd?: (product: ProductCardType) => void;
  columns?: 3 | 4;
}) {
  const grid = columns === 3 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-3 lg:grid-cols-4';

  if (loading) {
    return (
      <div className={`grid grid-cols-2 gap-x-4 gap-y-9 ${grid}`}>
        {Array.from({ length: skeletonCount }).map((_, index) => (
          <ProductCardSkeleton key={index} />
        ))}
      </div>
    );
  }

  return (
    <div className={`grid grid-cols-2 gap-x-4 gap-y-9 ${grid}`}>
      {products?.map((product) => (
        <ProductCard
          key={product.id}
          product={product}
          onToggleWishlist={onToggleWishlist}
          saved={savedIds?.has(product.id)}
          onQuickAdd={onQuickAdd}
        />
      ))}
    </div>
  );
}

export function SectionHeading({
  title,
  subtitle,
  href,
  linkLabel,
}: {
  title: string;
  subtitle?: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="flex items-end justify-between gap-6">
      <div>
        <h2 className="font-display text-[26px] font-semibold leading-tight tracking-tightest text-ink sm:text-[30px]">{title}</h2>
        {subtitle ? <p className="mt-1.5 max-w-xl text-[13.5px] leading-6 text-ink-muted">{subtitle}</p> : null}
      </div>
      {href && linkLabel ? (
        <Link to={href} className="link-underline hidden shrink-0 text-[13px] font-medium text-ink-soft sm:block">
          {linkLabel}
        </Link>
      ) : null}
    </div>
  );
}
