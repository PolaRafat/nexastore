import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useCart, useCategories } from '../../lib/queries';
import { formatMoney } from '../../lib/money';
import { cx } from '../ui';

export function Header() {
  const { t, locale, toggleLocale } = useI18n();
  const { user, signOut } = useAuth();
  const cart = useCart();
  const categories = useCategories();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setQuery(params.get('q') ?? '');
  }, [params]);

  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    window.addEventListener('resize', close);
    return () => window.removeEventListener('resize', close);
  }, [menuOpen]);

  const count = cart.data?.totals.itemCount ?? 0;
  const threshold = cart.data?.totals.freeShippingThreshold ?? null;

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/shop?q=${encodeURIComponent(trimmed)}` : '/shop');
    setMenuOpen(false);
  }

  const navLink = ({ isActive }: { isActive: boolean }) =>
    cx(
      'relative py-1 text-[13.5px] font-medium transition-colors',
      isActive ? 'text-ink' : 'text-ink-muted hover:text-ink',
    );

  return (
    <header className="sticky top-0 z-40 border-b border-sand-200 bg-sand-50/95 backdrop-blur">
      {threshold ? (
        <div className="bg-ink text-sand-50">
          <div className="page-shell flex h-9 items-center justify-center text-[12px] tracking-wide">
            {t('home.hero.badge.free', { amount: formatMoney(threshold, locale, { decimals: false }) })}
          </div>
        </div>
      ) : null}

      <div className="page-shell flex h-16 items-center gap-4">
        <button
          type="button"
          className="-ms-2 rounded-lg p-2 text-ink lg:hidden"
          onClick={() => setMenuOpen(true)}
          aria-label={t('nav.menu')}
        >
          <Menu size={20} />
        </button>

        <Link to="/" className="flex items-baseline gap-1.5">
          <span className="text-[19px] font-bold tracking-tight text-ink">{t('brand.name')}</span>
          <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-ink-faint">{t('brand.tagline')}</span>
        </Link>

        <nav className="hidden items-center gap-6 ps-6 lg:flex">
          <NavLink to="/shop" className={navLink} end>
            {t('nav.shop')}
          </NavLink>
          {categories.data?.slice(0, 3).map((category) => (
            <NavLink key={category.id} to={`/shop?category=${category.slug}`} className={navLink}>
              {category.name}
            </NavLink>
          ))}
          <NavLink to="/shop?sort=newest" className={navLink}>
            {t('nav.new')}
          </NavLink>
        </nav>

        <form onSubmit={submitSearch} className="ms-auto hidden max-w-md flex-1 items-center lg:flex" role="search">
          <div className="relative w-full">
            <Search size={16} className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-ink-faint ltr:left-3 rtl:right-3" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('search.placeholder')}
              aria-label={t('search.label')}
              className="h-10 w-full rounded-full border border-sand-300 bg-white ps-9 pe-4 text-[13.5px] placeholder:text-ink-faint focus:border-ink/50"
            />
          </div>
        </form>

        <div className="ms-auto flex items-center gap-1 lg:ms-0">
          <button
            type="button"
            onClick={toggleLocale}
            className="hidden rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-ink-muted transition hover:bg-sand-100 hover:text-ink sm:block"
            aria-label={t('lang.label')}
          >
            {t('lang.switch')}
          </button>

          <Link to="/wishlist" className="rounded-lg p-2 text-ink transition hover:bg-sand-100" aria-label={t('nav.wishlist')}>
            <Heart size={19} />
          </Link>

          {user ? (
            <Link to="/account" className="rounded-lg p-2 text-ink transition hover:bg-sand-100" aria-label={t('nav.account')}>
              <User size={19} />
            </Link>
          ) : (
            <Link to="/login" className="hidden rounded-lg px-3 py-2 text-[13px] font-medium text-ink transition hover:bg-sand-100 sm:block">
              {t('nav.login')}
            </Link>
          )}

          <Link to="/cart" className="relative rounded-lg p-2 text-ink transition hover:bg-sand-100" aria-label={t('nav.cart')}>
            <ShoppingBag size={19} />
            {count > 0 ? (
              <span className="absolute -top-0.5 -end-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-clay px-1 text-[10.5px] font-semibold text-white">
                {count}
              </span>
            ) : null}
          </Link>
        </div>
      </div>

      <AnimatePresence>
        {menuOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-ink/30 lg:hidden"
            onClick={() => setMenuOpen(false)}
          >
            <motion.div
              initial={{ x: locale === 'ar' ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: locale === 'ar' ? '100%' : '-100%' }}
              transition={{ type: 'tween', duration: 0.22 }}
              className="absolute inset-y-0 end-0 flex w-[86%] max-w-sm flex-col bg-sand-50 p-5"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <span className="text-base font-bold">{t('nav.menu')}</span>
                <button type="button" onClick={() => setMenuOpen(false)} aria-label={t('nav.close')} className="rounded-lg p-2">
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={submitSearch} className="mt-4" role="search">
                <div className="relative">
                  <Search size={16} className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-ink-faint ltr:left-3 rtl:right-3" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t('search.placeholder')}
                    className="h-11 w-full rounded-xl border border-sand-300 bg-white ps-9 pe-4 text-sm"
                  />
                </div>
              </form>

              <nav className="mt-6 flex flex-col gap-1 text-[15px]">
                <Link to="/shop" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 font-medium hover:bg-sand-100">
                  {t('nav.shop')}
                </Link>
                {categories.data?.map((category) => (
                  <Link
                    key={category.id}
                    to={`/shop?category=${category.slug}`}
                    onClick={() => setMenuOpen(false)}
                    className="rounded-lg px-3 py-2.5 text-ink-soft hover:bg-sand-100"
                  >
                    {category.name}
                  </Link>
                ))}
                <Link to="/orders" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 text-ink-soft hover:bg-sand-100">
                  {t('nav.orders')}
                </Link>
                <Link to="/wishlist" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 text-ink-soft hover:bg-sand-100">
                  {t('nav.wishlist')}
                </Link>
                {user ? (
                  <>
                    <Link to="/account" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 text-ink-soft hover:bg-sand-100">
                      {t('nav.account')}
                    </Link>
                    <button
                      type="button"
                      onClick={async () => {
                        setMenuOpen(false);
                        await signOut();
                        navigate('/');
                      }}
                      className="rounded-lg px-3 py-2.5 text-start text-ink-soft hover:bg-sand-100"
                    >
                      {t('nav.logout')}
                    </button>
                  </>
                ) : (
                  <Link to="/login" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 font-medium text-clay">
                    {t('nav.login')}
                  </Link>
                )}
              </nav>

              <button
                type="button"
                onClick={toggleLocale}
                className="mt-auto rounded-xl border border-sand-300 px-3 py-2.5 text-sm font-medium"
              >
                {t('lang.switch')}
              </button>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
