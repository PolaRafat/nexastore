import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '../lib/i18n';
import { ToastProvider } from '../lib/toast';
import { AuthProvider } from '../lib/auth';
import { CartPage } from '../pages/CartPage';
import type { Cart } from '../lib/types';

const cart: Cart = {
  id: 'cart-1',
  owner: 'customer',
  items: [
    {
      id: 'line-1',
      variantId: 'v1',
      productId: 'p1',
      product: { id: 'p1', name: 'هودي واسع بقبعة', slug: 'oversized-hoodie' },
      variant: { id: 'v1', sku: 'NX-HOD-002-M-BEIGE', label: 'بيج / M', optionValues: [] },
      image: null,
      listPrice: '899.00',
      unitPrice: '899.00',
      quantity: 1,
      lineTotal: '899.00',
      available: 4,
      inStock: true,
      issue: null,
    },
    {
      id: 'line-2',
      variantId: 'v2',
      productId: 'p2',
      product: { id: 'p2', name: 'تيشيرت قطن أساسي', slug: 'basic-cotton-tee' },
      variant: { id: 'v2', sku: 'NX-TEE-001-S-WHITE', label: 'أبيض / S', optionValues: [] },
      image: null,
      listPrice: '499.00',
      unitPrice: '399.00',
      quantity: 1,
      lineTotal: '399.00',
      available: 9,
      inStock: true,
      issue: 'INSUFFICIENT_STOCK',
    },
  ],
  coupon: null,
  totals: {
    currency: 'EGP',
    itemCount: 2,
    subtotal: '1298.00',
    discount: '0.00',
    shipping: '0.00',
    total: '1298.00',
    freeShipping: true,
    freeShippingThreshold: '1000.00',
  },
  updatedAt: '2026-12-14T00:00:00.000Z',
};

const get = vi.fn();

vi.mock('../lib/api', () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  toApiError: () => ({ code: 'X', message: 'failed', status: 500 }),
  assetUrl: (url: string) => url,
  API_ORIGIN: '',
  refreshSession: async () => null,
  setAccessToken: () => {},
}));

function renderCart() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLocale="ar">
        <ToastProvider>
          <MemoryRouter>
            <AuthProvider>
              <CartPage />
            </AuthProvider>
          </MemoryRouter>
        </ToastProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe('the cart page', () => {
  beforeEach(() => {
    get.mockReset();
    get.mockImplementation(async (url: string) => {
      if (url === '/cart') return { data: { cart } };
      throw new Error(`unexpected ${url}`);
    });
  });

  it('shows the lines and the totals the API priced, never its own arithmetic', async () => {
    renderCart();

    await waitFor(() => expect(screen.getByText('هودي واسع بقبعة')).toBeInTheDocument());
    expect(screen.getByText('تيشيرت قطن أساسي')).toBeInTheDocument();
    // Subtotal and total are both 1,298 here: two lines, free delivery, no coupon.
    expect(screen.getAllByText('1,298 ج.م')).toHaveLength(2);
    expect(screen.getByText('مجاني')).toBeInTheDocument();
  });

  it('warns about a line whose stock dropped instead of quietly changing it', async () => {
    renderCart();
    await waitFor(() => expect(screen.getByText(/فاضل 9 بس/)).toBeInTheDocument());
  });

  it('asks a guest to sign in before checkout', async () => {
    renderCart();
    await waitFor(() => expect(screen.getByRole('button', { name: 'سجّل دخولك عشان تكمّل الشراء' })).toBeInTheDocument());
  });

  it('applies a coupon through the API and shows the refusal reason it returns', async () => {
    renderCart();
    await waitFor(() => expect(screen.getByPlaceholderText('اكتب الكود')).toBeInTheDocument());

    const { api } = await import('../lib/api');
    (api.put as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: {
        cart: {
          ...cart,
          coupon: { code: 'WELCOME10', kind: 'PERCENT', percentBps: 1000, fixedAmount: null, applicable: false, discount: '0.00', reason: 'الحد الأدنى للسلة ٨٠٠ جنيه' },
        },
      },
    });

    await userEvent.type(screen.getByPlaceholderText('اكتب الكود'), 'WELCOME10');
    await userEvent.click(screen.getByRole('button', { name: 'طبّق' }));

    await waitFor(() => expect(screen.getByText('WELCOME10')).toBeInTheDocument());
    expect(screen.getAllByText(/الحد الأدنى/).length).toBeGreaterThan(0);
  });
});
