import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './auth';
import { useI18n } from './i18n';
import { useToast } from './toast';
import { useToggleWishlist, useWishlist, errorMessage } from './queries';
import type { ProductCard } from './types';

/**
 * Saving a product is one gesture everywhere it appears: the heart on a card, the
 * button on a product page, the list on the wishlist page. A guest is sent to sign
 * in instead of being told "no".
 */
export function useWishlistToggle() {
  const { user } = useAuth();
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const wishlist = useWishlist();
  const toggle = useToggleWishlist();

  const savedIds = new Set((wishlist.data?.items ?? []).map((item) => item.product.id));

  const onToggle = useCallback(
    (product: ProductCard) => {
      if (!user) {
        toast.show(t('product.wishlistNeedsLogin'), 'info');
        navigate('/login');
        return;
      }

      const saved = savedIds.has(product.id);
      toggle.mutate(
        { productId: product.id, saved },
        {
          onSuccess: () => toast.show(saved ? t('toast.removedFromWishlist') : t('toast.addedToWishlist')),
          onError: (error) => toast.show(errorMessage(error, t('error.unknown')), 'error'),
        },
      );
    },
    [user, savedIds, toggle, toast, t, navigate],
  );

  return { onToggle, savedIds };
}
