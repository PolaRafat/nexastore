import { useCallback } from 'react';
import { useI18n } from './i18n';
import { useToast } from './toast';
import { api, toApiError } from './api';
import { useAddToCart } from './queries';
import type { Product, ProductCard } from './types';

/**
 * Quick add: the card does not carry variants, so one request fetches the buy
 * box and the first variant with stock goes into the cart. If every variant is
 * gone the shopper is told, not left guessing why nothing happened.
 */
export function useQuickAdd() {
  const addToCart = useAddToCart();
  const toast = useToast();
  const { t } = useI18n();

  return useCallback(
    async (product: ProductCard) => {
      try {
        const response = await api.get<{ product: Product }>(`/products/${encodeURIComponent(product.slug)}`);
        const variant = response.data.product.variants.find((entry) => entry.isActive && entry.available > 0);
        if (!variant) {
          toast.show(t('product.outOfStock'), 'error');
          return;
        }
        await addToCart.mutateAsync({ variantId: variant.id, quantity: 1 });
        toast.show(t('toast.addedToCart'));
      } catch (error) {
        toast.show(toApiError(error, t('error.unknown')).message, 'error');
      }
    },
    [addToCart, toast, t],
  );
}
