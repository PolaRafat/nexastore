import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Banknote, RotateCcw, Truck } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useBestSellers, useCategories, useFeaturedProducts } from '../lib/queries';
import { useWishlistToggle } from '../lib/wishlist';
import { ProductGrid } from '../components/product/ProductGrid';
import { LinkButton, Skeleton } from '../components/ui';
import { formatMoney } from '../lib/money';
import { SNAPSHOT_MODE, snapshotHero } from '../lib/snapshot';

export function HomePage() {
  const { t, locale, dir } = useI18n();
  const featured = useFeaturedProducts();
  const bestSellers = useBestSellers();
  const categories = useCategories();
  const wishlist = useWishlistToggle();

  const threshold = '1000';
  const Arrow = dir === 'rtl' ? ArrowLeft : ArrowRight;

  return (
    <div>
      {/* Hero */}
      <section className="border-b border-sand-200 bg-sand-100">
        <div className="page-shell grid items-center gap-8 py-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:py-16">
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.22em] text-clay">{t('home.hero.eyebrow')}</p>
            <h1 className="mt-4 text-[34px] font-bold leading-[1.15] tracking-tight text-ink sm:text-[44px] lg:text-[52px]">
              {t('home.hero.title')}
            </h1>
            <p className="mt-5 max-w-md text-[15px] leading-7 text-ink-soft">{t('home.hero.body')}</p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <LinkButton to="/shop" size="lg">
                {t('home.hero.cta')}
                <Arrow size={17} />
              </LinkButton>
              <LinkButton to="/shop?sort=newest" size="lg" variant="secondary">
                {t('home.hero.secondary')}
              </LinkButton>
            </div>

            <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-sand-300 pt-6">
              {[
                { icon: <Truck size={16} />, label: t('home.hero.badge.free', { amount: formatMoney(threshold, locale, { decimals: false }) }) },
                { icon: <RotateCcw size={16} />, label: t('home.hero.badge.returns') },
                { icon: <Banknote size={16} />, label: t('home.hero.badge.cash') },
              ].map((item) => (
                <div key={item.label} className="flex flex-col gap-2">
                  <span className="text-ink-muted">{item.icon}</span>
                  <dt className="text-[12.5px] leading-5 text-ink-soft">{item.label}</dt>
                </div>
              ))}
            </dl>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.05 }}
            className="relative overflow-hidden rounded-[28px] bg-sand-200"
          >
            <img
              src={SNAPSHOT_MODE ? (snapshotHero() ?? '/img/hero-rail.jpg') : '/img/hero-rail.jpg'}
              alt={t('home.hero.title')}
              className="h-full w-full object-cover"
              width={1672}
              height={941}
            />
          </motion.div>
        </div>
      </section>

      {/* Categories */}
      <section className="page-shell py-12">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.18em] text-ink-faint">{t('home.categories.title')}</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {categories.isLoading
            ? Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-24 rounded-2xl" />)
            : categories.data?.map((category) => (
                <Link
                  key={category.id}
                  to={`/shop?category=${category.slug}`}
                  className="group flex items-center justify-between rounded-2xl border border-sand-200 bg-white px-5 py-6 transition hover:border-ink/25 hover:shadow-card"
                >
                  <span>
                    <span className="block text-[16px] font-semibold text-ink">{category.name}</span>
                    <span className="mt-1 block text-[12.5px] text-ink-muted">
                      {t('home.categories.count', { count: category.productCount })}
                    </span>
                  </span>
                  <Arrow size={18} className="text-ink-faint transition group-hover:text-ink" />
                </Link>
              ))}
        </div>
      </section>

      {/* Featured */}
      <section className="page-shell py-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-[24px] font-bold tracking-tight text-ink">{t('home.featured.title')}</h2>
            <p className="mt-1 text-[13.5px] text-ink-muted">{t('home.featured.subtitle')}</p>
          </div>
          <Link to="/shop" className="link-underline hidden text-[13px] text-ink-soft sm:block">
            {t('home.viewAll')}
          </Link>
        </div>
        <div className="mt-7">
          <ProductGrid
            products={featured.data}
            loading={featured.isLoading}
            skeletonCount={4}
            onToggleWishlist={wishlist.onToggle}
            savedIds={wishlist.savedIds}
          />
        </div>
      </section>

      {/* Best sellers */}
      <section className="mt-14 border-y border-sand-200 bg-white py-12">
        <div className="page-shell">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-[24px] font-bold tracking-tight text-ink">{t('home.bestsellers.title')}</h2>
              <p className="mt-1 text-[13.5px] text-ink-muted">{t('home.bestsellers.subtitle')}</p>
            </div>
          </div>
          <div className="mt-7">
            <ProductGrid
              products={bestSellers.data}
              loading={bestSellers.isLoading}
              skeletonCount={4}
              onToggleWishlist={wishlist.onToggle}
              savedIds={wishlist.savedIds}
            />
          </div>
        </div>
      </section>

      {/* Service promises */}
      <section className="page-shell grid gap-4 py-14 sm:grid-cols-3">
        {[
          { title: t('home.service.shipping.title'), body: t('home.service.shipping.body', { amount: formatMoney(threshold, locale, { decimals: false }) }), icon: <Truck size={18} /> },
          { title: t('home.service.cash.title'), body: t('home.service.cash.body'), icon: <Banknote size={18} /> },
          { title: t('home.service.returns.title'), body: t('home.service.returns.body'), icon: <RotateCcw size={18} /> },
        ].map((item) => (
          <div key={item.title} className="rounded-2xl border border-sand-200 bg-white p-6">
            <span className="text-clay">{item.icon}</span>
            <h3 className="mt-4 text-[15px] font-semibold text-ink">{item.title}</h3>
            <p className="mt-2 text-[13px] leading-6 text-ink-muted">{item.body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
