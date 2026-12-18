import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import type { Brand, Category, Order, OrderSummary, Page, Product, ProductCard } from './types';

/**
 * The admin surface, on top of the endpoints that already exist under
 * /api/v1/admin (products, orders, categories, brands, coupons). Everything
 * here is behind an ADMIN token: the API rejects anyone else with 403.
 */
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
