import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, BadgeCheck, Headphones, RotateCcw, Truck } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useBestSellers, useCategories, useFeaturedProducts, useProducts } from '../lib/queries';
import { useWishlistToggle } from '../lib/wishlist';
import { useQuickAdd } from '../lib/quick-add';
import { useToast } from '../lib/toast';
import { ProductGrid, SectionHeading } from '../components/product/ProductGrid';
import { Button, LinkButton, Skeleton } from '../components/ui';
import { categoryArt, editorialPicks, productContent } from '../lib/catalog-content';
import { formatMoney } from '../lib/money';
import { assetUrl } from '../lib/api';

export function HomePage() {
  const { t, locale, dir } = useI18n();
  const toast = useToast();
  const featured = useFeaturedProducts();
  const bestSellers = useBestSellers();
  const newest = useProducts({ sort: 'newest', limit: 4 });
  const categories = useCategories();
  const wishlist = useWishlistToggle();
  const quickAdd = useQuickAdd();
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  const Arrow = dir === 'rtl' ? ArrowLeft : ArrowRight;
  const heroProduct = featured.data?.find((item) => item.slug === 'nexa-studio-over-ear') ?? featured.data?.[0];
  const heroSecond = featured.data?.find((item) => item.slug === 'nexa-watch-s2') ?? featured.data?.[1];
  const collection = featured.data?.slice(0, 4) ?? [];

  return (
    <div>
      {/* ---------------------------------------------------------------- hero */}
      <section className="border-b border-line">
        <div className="page-shell grid items-center gap-10 py-10 lg:grid-cols-[1fr_1.02fr] lg:gap-16 lg:py-16">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <p className="eyebrow">{t('home.hero.eyebrow')}</p>
            <h1 className="mt-4 font-display text-[34px] font-semibold leading-[1.06] tracking-tightest text-ink sm:text-[46px] lg:text-[56px]">
              {t('home.hero.title')}
            </h1>
            <p className="mt-5 max-w-md text-[15px] leading-7 text-ink-muted">{t('home.hero.body')}</p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <LinkButton to="/shop" size="lg">
                {t('home.hero.cta')}
                <Arrow size={17} />
              </LinkButton>
              <LinkButton to="/shop?sort=newest" size="lg" variant="secondary">
                {t('home.hero.secondary')}
              </LinkButton>
            </div>

            <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-line pt-6">
              {[
                { icon: <Truck size={15} />, label: t('home.hero.badge.free', { amount: formatMoney('1000', locale, { decimals: false }) }) },
                { icon: <RotateCcw size={15} />, label: t('home.hero.badge.returns') },
                { icon: <BadgeCheck size={15} />, label: t('home.hero.badge.cash') },
              ].map((item) => (
                <div key={item.label} className="flex flex-col gap-2">
                  <span className="text-accent">{item.icon}</span>
                  <dt className="text-[12px] leading-5 text-ink-soft">{item.label}</dt>
                </div>
              ))}
            </dl>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.99 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.05 }}
            className="relative"
          >
            <div className="relative overflow-hidden rounded-3xl plate">
              <div className="aspect-[5/4] w-full sm:aspect-[4/3]">
                {heroProduct ? (
                  <Link to={`/product/${heroProduct.slug}`} className="block h-full w-full">
                    <img
                      src={assetUrl(heroProduct.primaryImage?.url)}
                      alt={heroProduct.name}
                      className="h-full w-full scale-[1.06] object-contain p-6 sm:p-10"
                      width={1000}
                      height={1000}
                    />
                  </Link>
                ) : (
                  <Skeleton className="h-full w-full" />
                )}
              </div>

              {heroProduct ? (
                <div className="absolute bottom-4 start-4 max-w-[62%] rounded-xl bg-white/92 px-3.5 py-2.5 backdrop-blur">
                  <p className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-ink-faint">{heroProduct.brand.name}</p>
                  <p className="mt-0.5 text-[13px] font-medium text-ink">{heroProduct.name}</p>
                  <p className="text-[12.5px] text-ink-muted">
                    {t('home.hero.from', { amount: formatMoney(heroProduct.price.min, locale, { decimals: false }) })}
                  </p>
                </div>
              ) : null}
            </div>

            {heroSecond ? (
              <Link
                to={`/product/${heroSecond.slug}`}
                className="absolute -bottom-6 end-2 hidden w-[172px] rounded-2xl border border-line bg-white p-3 shadow-card transition hover:shadow-lift sm:block"
              >
                <div className="aspect-square w-full overflow-hidden rounded-xl plate">
                  <img src={assetUrl(heroSecond.primaryImage?.url)} alt={heroSecond.name} className="h-full w-full object-contain p-2" />
                </div>
                <p className="mt-2 text-[12px] font-medium text-ink">{heroSecond.name}</p>
                <p className="text-[11.5px] text-ink-muted">{formatMoney(heroSecond.price.min, locale)}</p>
              </Link>
            ) : null}
          </motion.div>
        </div>
      </section>

      {/* ------------------------------------------------------------ benefits */}
      <section className="border-b border-line">
        <div className="page-shell grid grid-cols-2 gap-x-6 gap-y-6 py-7 lg:grid-cols-4">
          {[
            { icon: <Truck size={18} />, title: t('home.benefits.shipping.title'), body: t('home.benefits.shipping.body', { amount: formatMoney('1000', locale, { decimals: false }) }) },
            { icon: <BadgeCheck size={18} />, title: t('home.benefits.payment.title'), body: t('home.benefits.payment.body') },
            { icon: <RotateCcw size={18} />, title: t('home.benefits.returns.title'), body: t('home.benefits.returns.body') },
            { icon: <Headphones size={18} />, title: t('home.benefits.support.title'), body: t('home.benefits.support.body') },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3">
              <span className="mt-0.5 text-ink-muted">{item.icon}</span>
              <div>
                <p className="text-[13px] font-medium text-ink">{item.title}</p>
                <p className="mt-0.5 text-[12px] leading-5 text-ink-muted">{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------- categories */}
      <section className="page-shell py-14">
        <SectionHeading title={t('home.categories.title')} subtitle={t('home.categories.subtitle')} />

        <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {categories.isLoading
            ? Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="aspect-square rounded-2xl" />)
            : categories.data?.map((category, index) => {
                const art = categoryArt[category.slug];
                const wide = index === 0;
                return (
                  <Link
                    key={category.id}
                    to={`/shop?category=${category.slug}`}
                    className={`group relative overflow-hidden rounded-2xl plate ${wide ? 'col-span-2 row-span-2 sm:col-span-2 sm:row-span-2' : ''}`}
                  >
                    <div className={wide ? 'aspect-square sm:aspect-auto sm:h-full' : 'aspect-square'}>
                      {art ? (
                        <img
                          src={assetUrl(art.image)}
                          alt={category.name}
                          className="h-full w-full object-contain p-5 transition-transform duration-500 group-hover:scale-[1.04] sm:p-8"
                        />
                      ) : null}
                    </div>
                    <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/75 via-black/25 to-transparent p-4 pt-10">
                      <span>
                        <span className="block text-[14.5px] font-semibold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.45)]">
                          {category.name}
                        </span>
                        <span className="block text-[11.5px] font-medium text-white/85 [text-shadow:0_1px_2px_rgba(0,0,0,0.4)]">
                          {t('home.categories.count', { count: category.productCount })}
                        </span>
                      </span>
                      <Arrow size={16} className="mb-1 shrink-0 text-white transition-transform group-hover:-translate-x-0.5" />
                    </div>
                  </Link>
                );
              })}
        </div>
      </section>

      {/* -------------------------------------------------------- best sellers */}
      <section className="page-shell pb-14">
        <SectionHeading
          title={t('home.featured.title')}
          subtitle={t('home.featured.subtitle')}
          href="/shop?sort=best_selling"
          linkLabel={t('home.viewAll')}
        />
        <div className="mt-7">
          <ProductGrid
            products={bestSellers.data}
            loading={bestSellers.isLoading}
            skeletonCount={4}
            onToggleWishlist={wishlist.onToggle}
            savedIds={wishlist.savedIds}
            onQuickAdd={quickAdd}
          />
        </div>
      </section>

      {/* ---------------------------------------------------------- editorial */}
      <section className="bg-ink py-14 text-white">
        <div className="page-shell grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-16">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">{t('home.editorial.eyebrow')}</p>
            <h2 className="mt-3 font-display text-[30px] font-semibold leading-[1.1] tracking-tightest sm:text-[40px]">
              {t('home.editorial.title')}
            </h2>
            <p className="mt-4 max-w-md text-[14px] leading-7 text-white/65">{t('home.editorial.body')}</p>
            <Link
              to="/shop?category=accessories"
              className="mt-7 inline-flex items-center gap-2 border-b border-white/30 pb-1 text-[13px] font-medium text-white transition hover:border-white"
            >
              {t('home.editorial.cta')}
              <Arrow size={15} />
            </Link>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {editorialPicks.map((slug) => {
              const product = [...(featured.data ?? []), ...(newest.data?.items ?? [])].find((item) => item.slug === slug);
              const content = productContent[slug];
              return (
                <Link key={slug} to={`/product/${slug}`} className="group block">
                  <div className="aspect-square overflow-hidden rounded-xl bg-white/95 p-2">
                    <img
                      src={assetUrl(`/img/products/${slug}.svg`)}
                      alt={slug}
                      className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-2.5 text-[12.5px] font-medium text-white">{product?.name ?? content?.tagline ?? ''}</p>
                  <p className="text-[11.5px] text-white/55">{product ? formatMoney(product.price.min, locale) : ''}</p>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------- new arrivals */}
      <section className="page-shell py-14">
        <SectionHeading title={t('home.new.title')} subtitle={t('home.new.subtitle')} href="/shop?sort=newest" linkLabel={t('home.viewAll')} />
        <div className="mt-7">
          <ProductGrid
            products={newest.data?.items}
            loading={newest.isLoading}
            skeletonCount={4}
            onToggleWishlist={wishlist.onToggle}
            savedIds={wishlist.savedIds}
            onQuickAdd={quickAdd}
          />
        </div>
      </section>

      {/* ---------------------------------------------------------- collection */}
      {collection.length > 0 ? (
        <section className="border-y border-line bg-white py-14">
          <div className="page-shell grid gap-10 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-16">
            <div className="overflow-hidden rounded-3xl plate">
              <div className="aspect-[4/3]">
                <img
                  src={assetUrl(collection[0]?.primaryImage?.url)}
                  alt={collection[0]?.name ?? ''}
                  className="h-full w-full scale-105 object-contain p-8"
                />
              </div>
            </div>

            <div>
              <p className="eyebrow">{t('home.collection.eyebrow')}</p>
              <h2 className="mt-3 font-display text-[28px] font-semibold leading-tight tracking-tightest sm:text-[36px]">
                {t('home.collection.title')}
              </h2>
              <p className="mt-4 max-w-md text-[14px] leading-7 text-ink-muted">{t('home.collection.body')}</p>

              <ul className="mt-7 divide-y divide-line border-y border-line">
                {collection.map((product) => (
                  <li key={product.id}>
                    <Link to={`/product/${product.slug}`} className="flex items-center justify-between gap-4 py-3 transition hover:text-accent">
                      <span className="min-w-0">
                        <span className="block truncate text-[13.5px] font-medium">{product.name}</span>
                        <span className="block text-[11.5px] text-ink-muted">{product.brand.name}</span>
                      </span>
                      <span className="shrink-0 text-[13px] font-semibold">{formatMoney(product.price.min, locale)}</span>
                    </Link>
                  </li>
                ))}
              </ul>

              <LinkButton to="/shop" size="md" className="mt-7">
                {t('home.collection.cta')}
              </LinkButton>
            </div>
          </div>
        </section>
      ) : null}

      {/* --------------------------------------------------------- newsletter */}
      <section className="page-shell py-16">
        <div className="mx-auto max-w-xl text-center">
          <h2 className="font-display text-[26px] font-semibold tracking-tightest sm:text-[32px]">{t('home.newsletter.title')}</h2>
          <p className="mx-auto mt-3 max-w-md text-[13.5px] leading-6 text-ink-muted">{t('home.newsletter.body')}</p>

          <form
            className="mx-auto mt-6 flex max-w-md flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              if (!email.includes('@')) return;
              setSubscribed(true);
              setEmail('');
              toast.show(t('home.newsletter.done'));
            }}
          >
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={t('home.newsletter.placeholder')}
              aria-label={t('home.newsletter.placeholder')}
              className="field h-12 flex-1"
            />
            <Button type="submit" size="lg" className="shrink-0">
              {t('home.newsletter.cta')}
            </Button>
          </form>

          <p className="mt-3 text-[11.5px] text-ink-faint">{subscribed ? t('home.newsletter.done') : t('home.newsletter.note')}</p>
        </div>
      </section>
    </div>
  );
}
