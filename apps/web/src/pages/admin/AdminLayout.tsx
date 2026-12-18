import { NavLink, Outlet, Link } from 'react-router-dom';
import { BarChart3, ExternalLink, Package, ShoppingBag, Store, Tags, Ticket, Star } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { LinkButton, Skeleton, cx } from '../../components/ui';

/**
 * The admin shell: its own frame, not the storefront's. Same type and palette,
 * denser spacing, because this screen is read for hours rather than shopped.
 */
export function AdminLayout() {
  const { t } = useI18n();
  const { user, loading, signOut } = useAuth();
  const readOnly = user?.role === 'REVIEWER';

  if (loading) {
    return (
      <div className="page-shell py-10">
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (!user || (user.role !== 'ADMIN' && !readOnly)) {
    return (
      <div className="page-shell flex min-h-[70vh] items-center justify-center py-16">
        <div className="w-full max-w-sm rounded-2xl border border-line bg-white p-6 text-center">
          <h1 className="font-display text-[20px] font-semibold tracking-tight">{t('admin.guard.title')}</h1>
          <p className="mt-2 text-[13px] leading-6 text-ink-muted">{t('admin.guard.body')}</p>
          <div className="mt-5 flex flex-col gap-2">
            <LinkButton to="/login" state={{ from: '/admin' }}>{t('nav.login')}</LinkButton>
            <Link to="/" className="text-[12.5px] text-ink-muted hover:text-ink">
              {t('admin.backToStore')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const items = [
    { to: '/admin', label: t('admin.nav.overview'), icon: <BarChart3 size={17} />, end: true },
    { to: '/admin/orders', label: t('admin.nav.orders'), icon: <ShoppingBag size={17} /> },
    { to: '/admin/products', label: t('admin.nav.products'), icon: <Package size={17} /> },
    { to: '/admin/catalog', label: t('admin.nav.catalog'), icon: <Tags size={17} /> },
    { to: '/admin/coupons', label: t('admin.nav.coupons'), icon: <Ticket size={17} /> },
    { to: '/admin/reviews', label: t('admin.nav.reviews'), icon: <Star size={17} /> },
  ];

  return (
    <div className="min-h-screen bg-sand-100 lg:flex">
      <aside className="border-b border-line bg-white lg:min-h-screen lg:w-[236px] lg:shrink-0 lg:border-b-0 lg:border-e">
        <div className="flex items-center justify-between px-5 py-4 lg:block lg:py-5">
          <Link to="/admin" className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
            <span className="font-display text-[16px] font-semibold tracking-tightest">NexaStore</span>
            <span className="rounded-full bg-sand-100 px-2 py-0.5 text-[10px] font-medium text-ink-muted">
              {t('admin.badge')}
            </span>
            {readOnly ? (
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent-ink">
                {t('admin.readOnly.badge')}
              </span>
            ) : null}
          </Link>

          <div className="flex items-center gap-1 lg:hidden">
            <Link to="/" className="rounded-lg p-2 text-ink-muted" aria-label={t('admin.backToStore')}>
              <Store size={17} />
            </Link>
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:mt-2 lg:flex-col lg:overflow-visible lg:pb-6">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cx(
                  'flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px] font-medium transition',
                  isActive ? 'bg-accent-soft text-accent-ink' : 'text-ink-soft hover:bg-sand-100 hover:text-ink',
                )
              }
            >
              {item.icon}
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden border-t border-line px-3 py-4 lg:block">
          <Link
            to="/"
            className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-[12.5px] text-ink-muted transition hover:bg-sand-100 hover:text-ink"
          >
            <ExternalLink size={15} />
            {t('admin.backToStore')}
          </Link>
          <div className="mt-2 px-3 pt-3 text-[11.5px] text-ink-faint">
            <p className="truncate">{user.email}</p>
            <button type="button" onClick={() => void signOut()} className="mt-1 text-ink-muted underline hover:text-ink">
              {t('nav.logout')}
            </button>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        {readOnly ? (
          <p className="border-b border-line bg-white px-5 py-2.5 text-[12px] leading-5 text-ink-muted lg:px-8">
            {t('admin.readOnly.note')}
          </p>
        ) : null}
        <Outlet />
      </main>
    </div>
  );
}

export function AdminHeader({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line bg-white px-5 py-5 lg:px-8">
      <div>
        <h1 className="font-display text-[20px] font-semibold tracking-tightest">{title}</h1>
        {description ? <p className="mt-1 text-[12.5px] text-ink-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
