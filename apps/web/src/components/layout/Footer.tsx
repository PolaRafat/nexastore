import { Link } from 'react-router-dom';
import { useI18n } from '../../lib/i18n';
import { useCategories } from '../../lib/queries';

export function Footer() {
  const { t } = useI18n();
  const categories = useCategories();

  return (
    <footer className="mt-24 border-t border-line bg-white">
      <div className="page-shell grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
            <span className="font-display text-[19px] font-semibold tracking-tightest">NexaStore</span>
          </div>
          <p className="mt-4 max-w-xs text-[13px] leading-6 text-ink-muted">{t('footer.about')}</p>
          <p className="mt-5 text-[12.5px] leading-6 text-ink-muted">
            <span className="block text-ink">hello@nexastore.local</span>
            <span className="block">{t('footer.hours')}</span>
          </p>
        </div>

        <div>
          <h3 className="eyebrow">{t('footer.shop')}</h3>
          <ul className="mt-4 space-y-2.5 text-[13px] text-ink-soft">
            {categories.data?.slice(0, 5).map((category) => (
              <li key={category.id}>
                <Link className="transition hover:text-ink" to={`/shop?category=${category.slug}`}>
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="eyebrow">{t('footer.help')}</h3>
          <ul className="mt-4 space-y-2.5 text-[13px] text-ink-soft">
            <li>
              <Link className="transition hover:text-ink" to="/orders">
                {t('nav.orders')}
              </Link>
            </li>
            <li>
              <Link className="transition hover:text-ink" to="/account">
                {t('nav.account')}
              </Link>
            </li>
            <li>
              <Link className="transition hover:text-ink" to="/wishlist">
                {t('nav.wishlist')}
              </Link>
            </li>
            <li>
              <Link className="transition hover:text-ink" to="/cart">
                {t('nav.cart')}
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="eyebrow">{t('footer.payments')}</h3>
          <ul className="mt-4 space-y-2.5 text-[13px] text-ink-soft">
            <li>{t('footer.paymentCash')}</li>
            <li className="text-ink-faint">{t('footer.paymentCard')}</li>
            <li>{t('footer.shipping')}</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-line">
        <div className="page-shell flex flex-col items-center justify-between gap-2 py-5 text-[11.5px] text-ink-faint sm:flex-row">
          <span>
            © {new Date().getFullYear()} NexaStore — {t('footer.rights')}
          </span>
          <span>{t('footer.demo')}</span>
        </div>
      </div>
    </footer>
  );
}
