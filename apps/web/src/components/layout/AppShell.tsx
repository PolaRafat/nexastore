import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { SNAPSHOT_MODE } from '../../lib/snapshot';
import { useI18n } from '../../lib/i18n';
import { Header } from './Header';
import { Footer } from './Footer';

/** Every page starts at the top: a filter change should not land mid-scroll. */
export function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname, search]);
  return null;
}

/**
 * A snapshot build is a recorded preview, so it says so on every screen. A live
 * shop must never wear this banner.
 */
function SnapshotBanner() {
  const { locale } = useI18n();
  return (
    <div className="bg-clay px-4 py-2 text-center text-[11.5px] font-medium text-white">
      {locale === 'ar'
        ? 'معاينة ثابتة: بيانات محفوظة من السيرفر الحقيقي، مش متجر شغّال. الأزرار اللي بتكتب في السيرفر مش هتشتغل.'
        : 'Static preview: responses recorded from the real API, not a live shop. Anything that writes to the server will not work.'}
    </div>
  );
}

export function AppShell() {
  return (
    <div className="flex min-h-screen flex-col">
      <ScrollToTop />
      {SNAPSHOT_MODE ? <SnapshotBanner /> : null}
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
