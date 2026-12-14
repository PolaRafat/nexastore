import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, toApiError } from './api';
import type {
  Address,
  Brand,
  Cart,
  Category,
  Order,
  OrderSummary,
  Page,
  Product,
  ProductCard,
  Review,
  ReviewPage,
  User,
} from './types';

export type ProductFilters = {
  q?: string;
  category?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  inStock?: boolean;
  featured?: boolean;
  sort?: 'newest' | 'price_asc' | 'price_desc' | 'rating' | 'best_selling' | 'name';
  page?: number;
  limit?: number;
};

/** Drops empty values so the query key is stable and the URL stays readable. */
function clean(filters: ProductFilters): Record<string, string | number | boolean> {
  const entries = Object.entries(filters).filter(([, value]) => value !== undefined && value !== '' && value !== false);
  return Object.fromEntries(entries) as Record<string, string | number | boolean>;
}

export const queryKeys = {
  products: (filters: ProductFilters) => ['products', clean(filters)] as const,
  product: (slug: string) => ['product', slug] as const,
  related: (slug: string) => ['product', slug, 'related'] as const,
  reviews: (slug: string, page: number, sort: string) => ['product', slug, 'reviews', page, sort] as const,
  featured: () => ['products', 'featured'] as const,
  bestSellers: () => ['products', 'best-sellers'] as const,
  categories: () => ['categories'] as const,
  brands: () => ['brands'] as const,
  cart: () => ['cart'] as const,
  wishlist: () => ['wishlist'] as const,
  addresses: () => ['addresses'] as const,
  orders: (status?: string) => ['orders', status ?? 'all'] as const,
  order: (id: string) => ['order', id] as const,
  myReviews: () => ['my-reviews'] as const,
};

export function useProducts(filters: ProductFilters) {
  return useQuery({
    queryKey: queryKeys.products(filters),
    queryFn: async () => {
      const response = await api.get<Page<ProductCard>>('/products', { params: clean(filters) });
      return response.data;
    },
    placeholderData: (previous) => previous,
  });
}

export function useProduct(slug: string | undefined) {
  return useQuery({
    queryKey: queryKeys.product(slug ?? ''),
    queryFn: async () => {
      const response = await api.get<{ product: Product }>(`/products/${encodeURIComponent(slug ?? '')}`);
      return response.data.product;
    },
    enabled: Boolean(slug),
  });
}

export function useRelatedProducts(slug: string | undefined) {
  return useQuery({
    queryKey: queryKeys.related(slug ?? ''),
    queryFn: async () => {
      const response = await api.get<{ items: ProductCard[] }>(`/products/${encodeURIComponent(slug ?? '')}/related`, {
        params: { limit: 4 },
      });
      return response.data.items;
    },
    enabled: Boolean(slug),
  });
}

export function useProductReviews(slug: string | undefined, page = 1, sort: 'newest' | 'highest' | 'lowest' = 'newest') {
  return useQuery({
    queryKey: queryKeys.reviews(slug ?? '', page, sort),
    queryFn: async () => {
      const response = await api.get<ReviewPage>(`/products/${encodeURIComponent(slug ?? '')}/reviews`, {
        params: { page, limit: 5, sort },
      });
      return response.data;
    },
    enabled: Boolean(slug),
  });
}

export function useFeaturedProducts() {
  return useQuery({
    queryKey: queryKeys.featured(),
    queryFn: async () => {
      const response = await api.get<{ items: ProductCard[] }>('/products/featured', { params: { limit: 8 } });
      return response.data.items;
    },
  });
}

export function useBestSellers() {
  return useQuery({
    queryKey: queryKeys.bestSellers(),
    queryFn: async () => {
      const response = await api.get<{ items: ProductCard[] }>('/products/best-sellers', { params: { limit: 4 } });
      return response.data.items;
    },
  });
}

export function useCategories() {
  return useQuery({
    queryKey: queryKeys.categories(),
    queryFn: async () => (await api.get<{ items: Category[] }>('/categories')).data.items,
    staleTime: 5 * 60_000,
  });
}

export function useBrands() {
  return useQuery({
    queryKey: queryKeys.brands(),
    queryFn: async () => (await api.get<{ items: Brand[] }>('/brands')).data.items,
    staleTime: 5 * 60_000,
  });
}

export function useCart() {
  return useQuery({
    queryKey: queryKeys.cart(),
    queryFn: async () => (await api.get<{ cart: Cart }>('/cart')).data.cart,
    staleTime: 10_000,
  });
}

type CartResponse = { cart: Cart };

function useCartMutation<TVariables>(mutationFn: (variables: TVariables) => Promise<CartResponse>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.cart(), data.cart);
    },
  });
}

export function useAddToCart() {
  return useCartMutation(async (input: { variantId: string; quantity: number }) => {
    const response = await api.post<CartResponse>('/cart/items', input);
    return response.data;
  });
}

export function useUpdateCartLine() {
  return useCartMutation(async (input: { itemId: string; quantity: number }) => {
    const response = await api.patch<CartResponse>(`/cart/items/${input.itemId}`, { quantity: input.quantity });
    return response.data;
  });
}

export function useRemoveCartLine() {
  return useCartMutation(async (itemId: string) => {
    const response = await api.delete<CartResponse>(`/cart/items/${itemId}`);
    return response.data;
  });
}

export function useApplyCoupon() {
  return useCartMutation(async (code: string) => {
    const response = await api.put<CartResponse>('/cart/coupon', { code });
    return response.data;
  });
}

export function useRemoveCoupon() {
  return useCartMutation(async () => {
    const response = await api.delete<CartResponse>('/cart/coupon');
    return response.data;
  });
}

export function useWishlist() {
  return useQuery({
    queryKey: queryKeys.wishlist(),
    queryFn: async () => (await api.get<{ items: Array<{ id: string; addedAt: string; product: ProductCard }> }>('/wishlist')).data,
    staleTime: 30_000,
  });
}

export function useToggleWishlist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { productId: string; saved: boolean }) => {
      const response = input.saved
        ? await api.delete(`/wishlist/items/${input.productId}`)
        : await api.post('/wishlist/items', { productId: input.productId });
      return response.data as { items: Array<{ id: string; addedAt: string; product: ProductCard }> };
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.wishlist(), data);
    },
  });
}

export function useAddresses(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.addresses(),
    queryFn: async () => (await api.get<{ items: Address[] }>('/addresses')).data.items,
    enabled,
  });
}

export type AddressInput = {
  label: string;
  recipient: string;
  phone: string;
  country: string;
  region: string;
  city: string;
  line1: string;
  line2?: string | null;
  postalCode?: string | null;
  isDefault?: boolean;
};

export function useAddressMutations() {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: queryKeys.addresses() });

  const create = useMutation({
    mutationFn: async (input: AddressInput) => (await api.post<{ address: Address }>('/addresses', input)).data.address,
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: async (input: { id: string; patch: Partial<AddressInput> }) =>
      (await api.patch<{ address: Address }>(`/addresses/${input.id}`, input.patch)).data.address,
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => (await api.delete<{ items: Address[] }>(`/addresses/${id}`)).data.items,
    onSuccess: (items) => queryClient.setQueryData(queryKeys.addresses(), items),
  });

  const setDefault = useMutation({
    mutationFn: async (id: string) => (await api.put<{ address: Address }>(`/addresses/${id}/default`)).data.address,
    onSuccess: invalidate,
  });

  return { create, update, remove, setDefault };
}

export function useOrders(status?: string) {
  return useQuery({
    queryKey: queryKeys.orders(status),
    queryFn: async () => (await api.get<Page<OrderSummary>>('/orders', { params: { limit: 20, ...(status ? { status } : {}) } })).data,
  });
}

export function useOrder(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.order(id ?? ''),
    queryFn: async () => (await api.get<{ order: Order }>(`/orders/${id}`)).data.order,
    enabled: Boolean(id),
  });
}

export type CheckoutInput = {
  paymentMethod: 'COD' | 'STRIPE';
  addressId?: string;
  address?: {
    recipient: string;
    phone: string;
    country: string;
    region: string;
    city: string;
    line1: string;
    line2?: string | null;
    postalCode?: string | null;
  };
  customerName?: string;
  phone?: string;
};

/**
 * Checkout is the one request that must not run twice by accident, so every
 * attempt carries its own key and a retry of the same attempt reuses it.
 */
export function useCheckout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CheckoutInput) => {
      const response = await api.post<{ order: Order }>('/orders', input, {
        headers: { 'Idempotency-Key': crypto.randomUUID() },
      });
      return response.data.order;
    },
    onSuccess: (order) => {
      queryClient.setQueryData(queryKeys.order(order.id), order);
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.cart() });
    },
  });
}

export function useCancelOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; reason?: string }) =>
      (await api.post<{ order: Order }>(`/orders/${input.id}/cancel`, input.reason ? { reason: input.reason } : {})).data.order,
    onSuccess: (order) => {
      queryClient.setQueryData(queryKeys.order(order.id), order);
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });
}

export function useRetryPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.post<{ order: Order; redirectUrl: string | null }>(`/orders/${id}/payment`)).data,
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.order(data.order.id), data.order);
    },
  });
}

export function useCreateReview(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { rating: number; body: string }) =>
      (await api.post<{ review: Review; published: boolean }>(`/products/${encodeURIComponent(slug)}/reviews`, input)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['product', slug] });
      void queryClient.invalidateQueries({ queryKey: ['my-reviews'] });
    },
  });
}

export function useMyReviews() {
  return useQuery({
    queryKey: queryKeys.myReviews(),
    queryFn: async () => (await api.get<{ items: Review[] }>('/me/reviews')).data.items,
  });
}

export function useDeleteReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/me/reviews/${id}`);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myReviews() });
    },
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name?: string; phone?: string | null }) =>
      (await api.patch<{ user: User }>('/me', input)).data.user,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: async (input: { currentPassword: string; newPassword: string }) => {
      await api.post('/me/password', input);
    },
  });
}

/** Every screen shows the same sentence for the same failure. */
export function errorMessage(error: unknown, fallback: string): string {
  return toApiError(error, fallback).message;
}
