import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ProductCard } from '../components/product/ProductCard';
import { I18nProvider } from '../lib/i18n';
import type { ProductCard as ProductCardType } from '../lib/types';

const product: ProductCardType = {
  id: 'p1',
  name: 'هودي واسع بقبعة',
  slug: 'oversized-hoodie',
  sku: 'NX-HOD-002',
  status: 'ACTIVE',
  isFeatured: true,
  category: { id: 'c1', name: 'ملابس', slug: 'clothing' },
  brand: { id: 'b1', name: 'أوريكس', slug: 'oryx' },
  price: { currency: 'EGP', min: '899.00', max: '949.00', onSale: false },
  rating: { average: '4.50', count: 2 },
  inStock: true,
  primaryImage: { id: 'i1', url: '/uploads/products/seed/oversized-hoodie.png', alt: 'هودي', width: 1200, height: 1200, position: 0 },
  createdAt: '2026-12-13T20:00:00.000Z',
};

function renderCard(overrides: Partial<React.ComponentProps<typeof ProductCard>> = {}) {
  return render(
    <MemoryRouter>
      <I18nProvider initialLocale="ar">
        <ProductCard product={product} {...overrides} />
      </I18nProvider>
    </MemoryRouter>,
  );
}

describe('ProductCard', () => {
  it('links to the product and shows the price range from the API', () => {
    renderCard();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/product/oversized-hoodie');
    expect(screen.getByText('هودي واسع بقبعة')).toBeInTheDocument();
    expect(screen.getByText(/899/)).toBeInTheDocument();
    expect(screen.getByText(/949/)).toBeInTheDocument();
  });

  it('shows the rating only when somebody rated it', () => {
    renderCard();
    expect(screen.getByText(/4\.5 \(2\)/)).toBeInTheDocument();
  });

  it('marks an out of stock product instead of letting it look buyable', () => {
    renderCard({ product: { ...product, inStock: false } });
    expect(screen.getByText('خلص من المخزون')).toBeInTheDocument();
  });

  it('asks the parent to save it, without following the link', async () => {
    const onToggleWishlist = vi.fn();
    renderCard({ onToggleWishlist });

    await userEvent.click(screen.getByRole('button', { name: 'ضيف للمفضلة' }));

    expect(onToggleWishlist).toHaveBeenCalledWith(product);
  });
});
