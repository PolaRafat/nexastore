import { TEST_DATABASE_URL } from './test-env.js';

// Deterministic environment for every test file. Real values, just cheap ones
// (bcrypt cost 10 instead of 12) and silent logs.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = TEST_DATABASE_URL;
process.env.JWT_ACCESS_SECRET = 'test-only-secret-not-used-anywhere-else-0123456789';
process.env.ACCESS_TOKEN_TTL_SECONDS = '900';
process.env.REFRESH_TOKEN_TTL_DAYS = '30';
process.env.BCRYPT_COST = '10';
process.env.CORS_ORIGINS = 'http://localhost:5173';
process.env.COOKIE_SECURE = 'false';
process.env.REQUIRE_EMAIL_VERIFICATION = 'false';
process.env.TRUST_PROXY_HOPS = '1';
process.env.RATE_LIMIT_WINDOW_MINUTES = '15';
process.env.RATE_LIMIT_MAX = '10000';
process.env.AUTH_RATE_LIMIT_MAX = '10000';
process.env.LOG_LEVEL = 'silent';
process.env.GUEST_CART_TTL_DAYS = '30';
process.env.MAX_LINE_QUANTITY = '20';
process.env.REVIEWS_REQUIRE_MODERATION = 'false';
process.env.REVIEW_RATE_LIMIT_MAX = '10000';
// Uploaded files go to a throwaway folder, never to the development uploads dir.
process.env.UPLOAD_DIR = '/tmp/nexastore-test-uploads';
process.env.MAX_UPLOAD_MB = '5';
process.env.PUBLIC_ASSET_BASE_URL = '';
// Orders: no delivery fee, a 30 minute hold, and the shop's own timezone for the
// date in an order number. Card payments are off unless a test supplies a gateway.
process.env.SHIPPING_FLAT_FEE = '0';
process.env.ORDER_HOLD_MINUTES = '30';
process.env.STOREFRONT_URL = 'http://localhost:5173';
process.env.STORE_TIMEZONE = 'Africa/Cairo';
process.env.STRIPE_SECRET_KEY = '';
process.env.STRIPE_WEBHOOK_SECRET = '';
