import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import { useAuth } from './auth';
import type { Brand, Category, Order, OrderSummary, Page, Product, ProductCard } from './types';

/**
 * The admin surface, on top of the endpoints that already exist under
 * /api/v1/admin (products, orders, categories, brands, coupons). Reading is open
 * to an ADMIN and to a REVIEWER; every write is an ADMIN's alone, and the API
 * rejects the rest with 403 whatever the screen shows.
 */

/**
 * Whether the signed-in account may change anything. A REVIEWER opens the panel
 * to look, so the controls it could only fail to use are hidden or disabled.
 */
export function useCanWriteAdmin(): boolean {
  const { user } = useAuth();
  return user?.role === 'ADMIN';
}
export type AdminProductFilters = {
  q?: string;
  status?: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  category?: string;
  brand?: string;
  page?: number;
  limit?: number;
  sort?: string;
};

function clean(filters: Record<string, unknown>): Record<string, string | number> {
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== undefined && value !== '' && value !== false),
  ) as Record<string, string | number>;
}

export const adminKeys = {
  products: (filters: AdminProductFilters) => ['admin', 'products', clean(filters)] as const,
  product: (id: string) => ['admin', 'product', id] as const,
  orders: (filters: { status?: string; q?: string; page?: number }) => ['admin', 'orders', clean(filters)] as const,
  order: (id: string) => ['admin', 'order', id] as const,
  categories: () => ['admin', 'categories'] as const,
  brands: () => ['admin', 'brands'] as const,
};

export function useAdminProducts(filters: AdminProductFilters) {
  return useQuery({
    queryKey: adminKeys.products(filters),
    queryFn: async () => (await api.get<Page<ProductCard>>('/admin/products', { params: clean(filters) })).data,
    placeholderData: (previous) => previous,
  });
}

export function useAdminProduct(id: string | undefined) {
  return useQuery({
    queryKey: adminKeys.product(id ?? ''),
    queryFn: async () => (await api.get<{ product: Product }>(`/admin/products/${id}`)).data.product,
    enabled: Boolean(id),
  });
}

export function useAdminOrders(filters: { status?: string; q?: string; page?: number }) {
  return useQuery({
    queryKey: adminKeys.orders(filters),
    queryFn: async () =>
      (await api.get<Page<OrderSummary>>('/admin/orders', { params: clean({ limit: 20, ...filters }) })).data,
    placeholderData: (previous) => previous,
  });
}

export function useAdminOrder(id: string | undefined) {
  return useQuery({
    queryKey: adminKeys.order(id ?? ''),
    queryFn: async () => (await api.get<{ order: Order }>(`/admin/orders/${id}`)).data.order,
    enabled: Boolean(id),
  });
}

export function useAdminCategories() {
  return useQuery({
    queryKey: adminKeys.categories(),
    queryFn: async () => (await api.get<{ items: Category[] }>('/admin/categories')).data.items,
    staleTime: 60_000,
  });
}

export function useAdminBrands() {
  return useQuery({
    queryKey: adminKeys.brands(),
    queryFn: async () => (await api.get<{ items: Brand[] }>('/admin/brands')).data.items,
    staleTime: 60_000,
  });
}

function useAdminMutation<TInput, TResult>(fn: (input: TInput) => Promise<TResult>, invalidate: string[][]) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      for (const key of invalidate) void queryClient.invalidateQueries({ queryKey: key });
    },
  });
}

export type ProductPatch = {
  name?: string;
  description?: string;
  categoryId?: string;
  brandId?: string;
  status?: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  isFeatured?: boolean;
};

export function useUpdateProduct(id: string) {
  return useAdminMutation(async (patch: ProductPatch) => {
    await api.patch(`/admin/products/${id}`, patch);
    return true;
  }, [['admin', 'products'], ['admin', 'product', id]]);
}

export function useUpdateVariant(productId: string) {
  return useAdminMutation(
    async (input: { variantId: string; price?: number; salePrice?: number | null; isActive?: boolean }) => {
      const { variantId, ...body } = input;
      await api.patch(`/admin/products/${productId}/variants/${variantId}`, body);
      return true;
    },
    [['admin', 'product', productId], ['admin', 'products']],
  );
}

export function useAdjustStock(productId: string) {
  return useAdminMutation(
    async (input: { variantId: string; delta: number; reason?: string }) => {
      await api.post(`/admin/products/${productId}/variants/${input.variantId}/stock`, {
        delta: input.delta,
        ...(input.reason ? { reason: input.reason } : {}),
      });
      return true;
    },
    [['admin', 'product', productId], ['admin', 'products']],
  );
}

export function useSetOrderStatus() {
  return useAdminMutation(
    async (input: { orderId: string; status: string; reason?: string }) => {
      await api.post(`/admin/orders/${input.orderId}/status`, {
        status: input.status,
        ...(input.reason ? { reason: input.reason } : {}),
      });
      return true;
    },
    [['admin', 'orders'], ['admin', 'order']],
  );
}

/** The statuses an admin may set by hand, in the order the shop moves through them. */
export const ORDER_FLOW = ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED'] as const;

export function nextStatuses(status: string): string[] {
  const index = ORDER_FLOW.indexOf(status as (typeof ORDER_FLOW)[number]);
  if (status === 'PENDING') return ['CONFIRMED'];
  if (status === 'CONFIRMED') return ['PROCESSING'];
  if (status === 'PROCESSING') return ['SHIPPED'];
  if (status === 'SHIPPED') return ['DELIVERED'];
  if (index === -1) return [];
  return [];
}

export type NewProductInput = {
  name: string;
  description: string;
  sku: string;
  categoryId: string;
  brandId: string;
  status: 'DRAFT' | 'ACTIVE';
  isFeatured: boolean;
  options: Array<{ name: string; values: string[] }>;
  variants: Array<{ sku: string; price: number; salePrice: number | null; stockOnHand: number; optionValues: Record<string, string> }>;
};

export function useCreateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewProductInput) => (await api.post<{ product: Product }>('/admin/products', input)).data.product,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
    },
  });
}

export type Coupon = {
  id: string;
  code: string;
  kind: 'PERCENT' | 'FIXED';
  percentBps: number | null;
  fixedAmount: string | null;
  minSubtotal: string;
  maxDiscount: string | null;
  perUserLimit: number | null;
  globalLimit: number | null;
  isActive: boolean;
  usedCount?: number;
};

export function useAdminCoupons() {
  return useQuery({
    queryKey: ['admin', 'coupons'],
    queryFn: async () => (await api.get<{ items: Coupon[] }>('/admin/coupons')).data.items,
  });
}

export function useCreateCoupon() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: Record<string, unknown>) => (await api.post('/admin/coupons', input)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'coupons'] });
    },
  });
}

export function useDeleteCoupon() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/admin/coupons/${id}`);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'coupons'] });
    },
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; description?: string }) => (await api.post('/admin/categories', input)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/admin/categories/${id}`);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
  });
}

export function useCreateBrand() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string }) => (await api.post('/admin/brands', input)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'brands'] });
      void queryClient.invalidateQueries({ queryKey: ['brands'] });
    },
  });
}

export function useDeleteBrand() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/admin/brands/${id}`);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'brands'] });
      void queryClient.invalidateQueries({ queryKey: ['brands'] });
    },
  });
}

export type AdminReview = {
  id: string;
  rating: number;
  body: string;
  state: string;
  author: string;
  createdAt: string;
  product?: { name: string; slug: string };
};

export function useAdminReviews(state?: string) {
  return useQuery({
    queryKey: ['admin', 'reviews', state ?? 'all'],
    queryFn: async () =>
      (await api.get<{ items: AdminReview[] }>('/admin/reviews', { params: state ? { state } : {} })).data.items,
  });
}
