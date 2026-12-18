/** The shapes the API returns, mirrored here so the UI is typed end to end. */

export type Money = string;

export type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  productCount: number;
};

export type Brand = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  productCount: number;
};

export type Image = {
  id: string;
  url: string;
  alt: string;
  width: number;
  height: number;
  position: number;
};

export type ProductCard = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  status: string;
  isFeatured: boolean;
  category: { id: string; name: string; slug: string };
  brand: { id: string; name: string; slug: string };
  price: { currency: string; min: Money; max: Money; onSale: boolean };
  rating: { average: Money; count: number };
  inStock: boolean;
  primaryImage: Image | null;
  createdAt: string;
};

export type Variant = {
  id: string;
  sku: string;
  price: Money;
  salePrice: Money | null;
  effectivePrice: Money;
  stockOnHand: number;
  available: number;
  lowStockThreshold: number;
  inStock: boolean;
  isActive: boolean;
  imageId: string | null;
  label: string;
  optionValues: Array<{ option: string; value: string }>;
};

export type Product = ProductCard & {
  description: string;
  unitsSold: number;
  images: Image[];
  options: Array<{ name: string; values: string[] }>;
  variants: Variant[];
  updatedAt: string;
};

export type Page<T> = {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type CartLine = {
  id: string;
  variantId: string;
  productId: string;
  product: { id: string; name: string; slug: string };
  variant: { id: string; sku: string; label: string; optionValues: Array<{ option: string; value: string }> };
  image: { url: string; alt: string } | null;
  listPrice: Money;
  unitPrice: Money;
  quantity: number;
  lineTotal: Money;
  available: number;
  inStock: boolean;
  issue: 'UNAVAILABLE' | 'OUT_OF_STOCK' | 'INSUFFICIENT_STOCK' | null;
};

export type CartCoupon = {
  code: string;
  kind: 'PERCENT' | 'FIXED';
  percentBps: number | null;
  fixedAmount: Money | null;
  applicable: boolean;
  discount: Money;
  reason: string | null;
};

export type Cart = {
  id: string | null;
  owner: 'guest' | 'customer';
  items: CartLine[];
  coupon: CartCoupon | null;
  totals: {
    currency: string;
    itemCount: number;
    subtotal: Money;
    discount: Money;
    shipping: Money;
    total: Money;
    freeShipping: boolean;
    freeShippingThreshold: Money | null;
  };
  updatedAt: string | null;
};

export type User = {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: 'CUSTOMER' | 'ADMIN' | 'REVIEWER';
  status: string;
  emailVerifiedAt: string | null;
  createdAt: string;
};

export type Address = {
  id: string;
  label: string;
  recipient: string;
  phone: string;
  country: string;
  region: string;
  city: string;
  line1: string;
  line2: string | null;
  postalCode: string | null;
  isDefault: boolean;
};

export type Review = {
  id: string;
  rating: number;
  body: string;
  state: string;
  author: string;
  verifiedPurchase: boolean;
  createdAt: string;
  updatedAt: string;
  product?: { name: string; slug: string };
};

export type ReviewSummary = {
  average: Money;
  count: number;
  distribution: Record<'1' | '2' | '3' | '4' | '5', number>;
};

export type ReviewPage = Page<Review> & { summary: ReviewSummary };

export type PaymentAttempt = {
  provider: 'COD' | 'STRIPE';
  state: 'PENDING' | 'AUTHORIZED' | 'PAID' | 'FAILED' | 'REFUNDED' | 'CANCELLED';
  attempt: number;
  amount: Money;
  currency: string;
  refundedAmount: Money;
  failureCode: string | null;
  settledAt: string | null;
};

export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

export type Order = {
  id: string;
  number: string;
  status: OrderStatus;
  paymentMethod: 'COD' | 'STRIPE';
  paymentState: PaymentAttempt['state'] | null;
  placedAt: string;
  updatedAt: string;
  customer: { name: string; email: string; phone: string };
  shippingAddress: {
    recipient: string;
    phone: string;
    country: string;
    region: string;
    city: string;
    line1: string;
    line2?: string | null;
  };
  couponCode: string | null;
  totals: { currency: string; subtotal: Money; discount: Money; shipping: Money; total: Money };
  items: Array<{
    id: string;
    productId: string;
    variantId: string;
    productName: string;
    productSlug: string | null;
    variantLabel: string;
    sku: string;
    unitPrice: Money;
    quantity: number;
    lineTotal: Money;
    reviewable: boolean;
  }>;
  payment: PaymentAttempt | null;
  paymentAttempts: PaymentAttempt[];
  tracking: { carrier: string; number: string; shippedAt: string } | null;
  timeline: Array<{
    status: OrderStatus;
    at: string;
    reason: string | null;
    tracking: { carrier: string; number: string } | null;
  }>;
  redirectUrl?: string | null;
};

export type OrderSummary = {
  id: string;
  number: string;
  status: OrderStatus;
  paymentMethod: 'COD' | 'STRIPE';
  paymentState: PaymentAttempt['state'] | null;
  placedAt: string;
  itemCount: number;
  total: Money;
  currency: string;
};

export type ApiErrorBody = {
  error: { code: string; message: string; details?: Array<{ path: string; message: string }> };
  requestId?: string;
};
