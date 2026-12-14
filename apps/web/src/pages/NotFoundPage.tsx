import { Link } from 'react-router-dom';
import { useI18n } from '../lib/i18n';

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className="page-shell flex min-h-[60vh] flex-col items-center justify-center text-center">
      <p className="text-[64px] font-bold leading-none text-sand-300">404</p>
      <h1 className="mt-4 text-xl font-semibold">{t('common.notFound.title')}</h1>
      <p className="mt-2 text-sm text-ink-muted">{t('common.notFound.body')}</p>
      <Link to="/" className="mt-6 rounded-xl bg-ink px-5 py-3 text-sm font-medium text-sand-50">
        {t('common.notFound.action')}
      </Link>
    </div>
  );
}
