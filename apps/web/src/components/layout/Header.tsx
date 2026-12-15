import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Heart, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useCart, useCategories } from '../../lib/queries';
import { formatMoney } from '../../lib/money';
import { cx } from '../ui';
import { SearchDialog } from './SearchDialog';

export function Header() {
  const { t, locale, toggleLocale } = useI18n();
  const { user, signOut } = useAuth();
  const cart = useCart();
  const categories = useCategories();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
    setCategoriesOpen(false);
  }, [pathname]);

  // A dialog that a keyboard user cannot dismiss is a trap, so Cmd/Ctrl+K opens
  // it and Esc closes it wherever the focus is.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const count = cart.data?.totals.itemCount ?? 0;
  const threshold = cart.data?.totals.freeShippingThreshold ?? '1000';

  const navLink = ({ isActive }: { isActive: boolean }) =>
    cx(
      'relative py-1.5 text-[13.5px] font-medium transition-colors',
      isActive ? 'text-ink' : 'text-ink-muted hover:text-ink',
    );

  return (
    <header className="sticky top-0 z-40">
      <div className="bg-ink text-white">
        <div className="page-shell flex h-9 items-center justify-center gap-2 text-[11.5px] tracking-wide">
          <span>{t('home.hero.badge.free', { amount: formatMoney(threshold, locale, { decimals: false }) })}</span>
          <span className="hidden text-white/40 sm:inline">·</span>
          <span className="hidden text-white/80 sm:inline">{t('home.hero.badge.returns')}</span>
        </div>
      </div>

      <div className="border-b border-line bg-paper/95 backdrop-blur">
        <div className="page-shell flex h-16 items-center gap-2 lg:h-[74px] lg:gap-4">
          <button
            type="button"
            className="-ms-2 rounded-lg p-2 text-ink lg:hidden"
            onClick={() => setMenuOpen(true)}
            aria-label={t('nav.menu')}
          >
            <Menu size={20} />
          </button>

          <Link to="/" className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
            <span className="font-display text-[19px] font-semibold tracking-tightest text-ink lg:text-[21px]">NexaStore</span>
          </Link>

          <nav className="hidden items-center gap-7 ps-6 lg:flex">
            <NavLink to="/" end className={navLink}>
              {t('nav.home')}
            </NavLink>
            <NavLink to="/shop" className={navLink}>
              {t('nav.shop')}
            </NavLink>

            <div className="relative" onMouseEnter={() => setCategoriesOpen(true)} onMouseLeave={() => setCategoriesOpen(false)}>
              <button
                type="button"
                onClick={() => setCategoriesOpen((open) => !open)}
                className={cx('flex items-center gap-1 py-1.5 text-[13.5px] font-medium transition-colors', categoriesOpen ? 'text-ink' : 'text-ink-muted hover:text-ink')}
                aria-expanded={categoriesOpen}
              >
                {t('nav.categories')}
                <ChevronDown size={14} className={cx('transition-transform', categoriesOpen && 'rotate-180')} />
              </button>

              <AnimatePresence>
                {categoriesOpen ? (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.15 }}
                    className="absolute start-0 top-full z-50 w-[320px] rounded-2xl border border-line bg-white p-2 shadow-lift"
                  >
                    {categories.data?.map((category) => (
                      <Link
                        key={category.id}
                        to={`/shop?category=${category.slug}`}
                        className="flex items-center justify-between rounded-lg px-3 py-2 text-[13.5px] text-ink-soft transition hover:bg-sand-100 hover:text-ink"
                      >
                        <span>{category.name}</span>
                        <span className="text-[11.5px] text-ink-faint">{category.productCount}</span>
                      </Link>
                    ))}
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            <NavLink to="/shop?sort=newest" className={navLink}>
              {t('nav.new')}
            </NavLink>
            <NavLink to="/shop?sort=price_asc" className={navLink}>
              {t('nav.deals')}
            </NavLink>
          </nav>

          <div className="ms-auto flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="rounded-lg p-2.5 text-ink transition hover:bg-sand-100"
              aria-label={t('search.label')}
            >
              <Search size={19} />
            </button>

            <button
              type="button"
              onClick={toggleLocale}
              className="hidden rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-ink-muted transition hover:bg-sand-100 hover:text-ink sm:block"
              aria-label={t('lang.label')}
            >
              {t('lang.switch')}
            </button>

            <Link to="/wishlist" className="rounded-lg p-2.5 text-ink transition hover:bg-sand-100" aria-label={t('nav.wishlist')}>
              <Heart size={19} />
            </Link>

            {user ? (
              <Link to="/account" className="rounded-lg p-2.5 text-ink transition hover:bg-sand-100" aria-label={t('nav.account')}>
                <User size={19} />
              </Link>
            ) : (
              <Link
                to="/login"
                className="hidden rounded-lg px-3 py-2 text-[13px] font-medium text-ink transition hover:bg-sand-100 sm:block"
              >
                {t('nav.login')}
              </Link>
            )}

            <Link to="/cart" className="relative rounded-lg p-2.5 text-ink transition hover:bg-sand-100" aria-label={t('nav.cart')}>
              <ShoppingBag size={19} />
              {count > 0 ? (
                <span className="absolute -top-0.5 -end-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">
                  {count}
                </span>
              ) : null}
            </Link>
          </div>
        </div>
      </div>

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />

      <AnimatePresence>
        {menuOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-ink/40 lg:hidden"
            onClick={() => setMenuOpen(false)}
          >
            <motion.div
              initial={{ x: locale === 'ar' ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: locale === 'ar' ? '100%' : '-100%' }}
              transition={{ type: 'tween', duration: 0.24 }}
              className="absolute inset-y-0 end-0 flex w-[88%] max-w-sm flex-col bg-paper"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <span className="font-display text-base font-semibold">NexaStore</span>
                <button type="button" onClick={() => setMenuOpen(false)} aria-label={t('nav.close')} className="rounded-lg p-2">
                  <X size={20} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setSearchOpen(true);
                }}
                className="mx-5 mt-4 flex items-center gap-2 rounded-xl border border-line bg-white px-3.5 py-3 text-[13.5px] text-ink-faint"
              >
                <Search size={16} />
                {t('search.placeholder')}
              </button>

              <nav className="mt-4 flex flex-col px-3 text-[15px]">
                <Link to="/" className="rounded-lg px-3 py-3 font-medium hover:bg-sand-100">
                  {t('nav.home')}
                </Link>
                <Link to="/shop" className="rounded-lg px-3 py-3 font-medium hover:bg-sand-100">
                  {t('nav.shop')}
                </Link>
                {categories.data?.map((category) => (
                  <Link
                    key={category.id}
                    to={`/shop?category=${category.slug}`}
                    className="rounded-lg px-3 py-2.5 text-ink-soft hover:bg-sand-100"
                  >
                    {category.name}
                  </Link>
                ))}
                <Link to="/orders" className="rounded-lg px-3 py-3 text-ink-soft hover:bg-sand-100">
                  {t('nav.orders')}
                </Link>
                <Link to="/wishlist" className="rounded-lg px-3 py-3 text-ink-soft hover:bg-sand-100">
                  {t('nav.wishlist')}
                </Link>
                {user ? (
                  <>
                    <Link to="/account" className="rounded-lg px-3 py-3 text-ink-soft hover:bg-sand-100">
                      {t('nav.account')}
                    </Link>
                    <button
                      type="button"
                      onClick={async () => {
                        setMenuOpen(false);
                        await signOut();
                        navigate('/');
                      }}
                      className="rounded-lg px-3 py-3 text-start text-ink-soft hover:bg-sand-100"
                    >
                      {t('nav.logout')}
                    </button>
                  </>
                ) : (
                  <Link to="/login" className="rounded-lg px-3 py-3 font-medium text-accent">
                    {t('nav.login')}
                  </Link>
                )}
              </nav>

              <button
                type="button"
                onClick={toggleLocale}
                className="mx-5 mt-auto mb-6 rounded-xl border border-line px-3 py-3 text-sm font-medium"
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
