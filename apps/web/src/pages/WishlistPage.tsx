import { Heart } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { useWishlist } from '../lib/queries';
import { useWishlistToggle } from '../lib/wishlist';
import { ProductGrid } from '../components/product/ProductGrid';
import { EmptyState, LinkButton } from '../components/ui';

export function WishlistPage() {
  const { t } = useI18n();
  const { user, loading } = useAuth();
  const wishlist = useWishlist();
  const toggle = useWishlistToggle();

  if (!loading && !user) {
    return (
      <div className="page-shell py-16">
        <EmptyState
          icon={<Heart size={26} />}
          title={t('wishlist.empty.title')}
          body={t('product.wishlistNeedsLogin')}
          action={<LinkButton to="/login">{t('nav.login')}</LinkButton>}
        />
      </div>
    );
  }

  const products = (wishlist.data?.items ?? []).map((item) => item.product);

  return (
    <div className="page-shell py-8 lg:py-10">
      <h1 className="text-[26px] font-bold tracking-tight">{t('wishlist.title')}</h1>

      <div className="mt-7">
        {wishlist.isLoading ? (
          <ProductGrid loading skeletonCount={4} />
        ) : products.length === 0 ? (
          <EmptyState
            icon={<Heart size={26} />}
            title={t('wishlist.empty.title')}
            body={t('wishlist.empty.body')}
            action={<LinkButton to="/shop">{t('wishlist.empty.action')}</LinkButton>}
          />
        ) : (
          <ProductGrid products={products} onToggleWishlist={toggle.onToggle} savedIds={toggle.savedIds} />
        )}
      </div>
    </div>
  );
}
