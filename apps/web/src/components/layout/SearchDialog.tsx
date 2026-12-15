import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { useCategories, useProducts } from '../../lib/queries';
import { assetUrl } from '../../lib/api';
import { formatMoney } from '../../lib/money';
import { cx } from '../ui';

/**
 * The search surface: a keyboard-first dialog with live results, so a shopper
 * never has to leave the page to see whether the shop has what they want.
 */
export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const [term, setTerm] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const categories = useCategories();
  const results = useProducts({ q: term.trim() || undefined, limit: 4 });

  useEffect(() => {
    if (!open) return;
    const focus = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(focus);
  }, [open]);

  useEffect(() => {
    if (!open) setTerm('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const items = term.trim().length > 1 ? results.data?.items ?? [] : [];

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-ink/25 px-4 pt-[12vh] backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-white shadow-lift animate-fade-up"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t('search.label')}
      >
        <form
          className="flex items-center gap-3 border-b border-line px-4"
          onSubmit={(event) => {
            event.preventDefault();
            const trimmed = term.trim();
            navigate(trimmed ? `/shop?q=${encodeURIComponent(trimmed)}` : '/shop');
            onClose();
          }}
        >
          <Search size={18} className="text-ink-faint" />
          <input
            ref={inputRef}
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder={t('search.placeholder')}
            aria-label={t('search.label')}
            className="h-14 w-full bg-transparent text-[15px] text-ink placeholder:text-ink-faint focus:outline-none"
          />
          <button type="button" onClick={onClose} aria-label={t('common.close')} className="rounded-lg p-2 text-ink-muted hover:bg-sand-100">
            <X size={18} />
          </button>
        </form>

        <div className="max-h-[52vh] overflow-y-auto p-2">
          {items.length > 0 ? (
            <ul>
              {items.map((product) => (
                <li key={product.id}>
                  <Link
                    to={`/product/${product.slug}`}
                    onClick={onClose}
                    className="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-sand-100"
                  >
                    <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg plate">
                      {product.primaryImage ? (
                        <img src={assetUrl(product.primaryImage.url)} alt="" className="h-full w-full object-contain" />
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium text-ink">{product.name}</span>
                      <span className="block text-[12px] text-ink-muted">{product.brand.name}</span>
                    </span>
                    <span className="shrink-0 text-[13px] font-semibold">{formatMoney(product.price.min, locale)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-2 py-3">
              <p className="eyebrow">{t('nav.categories')}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {categories.data?.map((category) => (
                  <Link
                    key={category.id}
                    to={`/shop?category=${category.slug}`}
                    onClick={onClose}
                    className="rounded-full border border-line px-3 py-1.5 text-[12.5px] text-ink-soft transition hover:border-ink/30 hover:text-ink"
                  >
                    {category.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className={cx('flex items-center justify-between border-t border-line px-4 py-2.5 text-[11.5px] text-ink-faint')}>
          <span>{t('search.dialog.hint')}</span>
          <kbd className="rounded border border-line px-1.5 py-0.5 font-sans">Esc</kbd>
        </div>
      </div>
    </div>
  );
}
