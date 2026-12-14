import { Link } from 'react-router-dom';
import { useI18n } from '../../lib/i18n';

export function Footer() {
  const { t } = useI18n();

  return (
    <footer className="mt-20 border-t border-sand-200 bg-sand-100">
      <div className="page-shell grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-[17px] font-bold tracking-tight">{t('brand.name')}</span>
            <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-ink-faint">{t('brand.tagline')}</span>
          </div>
          <p className="mt-3 max-w-xs text-[13px] leading-6 text-ink-muted">{t('footer.about')}</p>
        </div>

        <div>
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-faint">{t('footer.shop')}</h3>
          <ul className="mt-3 space-y-2 text-[13.5px] text-ink-soft">
            <li><Link className="hover:text-ink" to="/shop">{t('nav.shop')}</Link></li>
            <li><Link className="hover:text-ink" to="/shop?sort=newest">{t('nav.new')}</Link></li>
            <li><Link className="hover:text-ink" to="/wishlist">{t('nav.wishlist')}</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-faint">{t('footer.help')}</h3>
          <ul className="mt-3 space-y-2 text-[13.5px] text-ink-soft">
            <li><Link className="hover:text-ink" to="/orders">{t('nav.orders')}</Link></li>
            <li><Link className="hover:text-ink" to="/account">{t('nav.account')}</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-faint">{t('footer.contact')}</h3>
          <p className="mt-3 text-[13.5px] leading-6 text-ink-soft">{t('footer.payments')}</p>
        </div>
      </div>

      <div className="border-t border-sand-200">
        <div className="page-shell flex flex-col items-center justify-between gap-2 py-5 text-[12px] text-ink-faint sm:flex-row">
          <span>© {new Date().getFullYear()} {t('brand.name')} — {t('footer.rights')}</span>
          <span className="flex gap-4">
            <span>{t('footer.terms')}</span>
            <span>{t('footer.privacy')}</span>
          </span>
        </div>
      </div>
    </footer>
  );
}
