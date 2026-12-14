import type { ProductCard as ProductCardType } from '../../lib/types';
import { ProductCard } from './ProductCard';
import { ProductCardSkeleton } from '../ui';

export function ProductGrid({
  products,
  loading,
  skeletonCount = 8,
  onToggleWishlist,
  savedIds,
}: {
  products?: ProductCardType[];
  loading?: boolean;
  skeletonCount?: number;
  onToggleWishlist?: (product: ProductCardType) => void;
  savedIds?: Set<string>;
}) {
  if (loading) {
    return (
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: skeletonCount }).map((_, index) => (
          <ProductCardSkeleton key={index} />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
      {products?.map((product) => (
        <ProductCard
          key={product.id}
          product={product}
          onToggleWishlist={onToggleWishlist}
          saved={savedIds?.has(product.id)}
        />
      ))}
    </div>
  );
}
