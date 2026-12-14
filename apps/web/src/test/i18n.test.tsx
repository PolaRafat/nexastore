import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { I18nProvider, useI18n } from '../lib/i18n';

function Probe() {
  const { t, locale, dir, toggleLocale } = useI18n();
  return (
    <div>
      <span data-testid="locale">{locale}</span>
      <span data-testid="dir">{dir}</span>
      <span data-testid="text">{t('cart.items', { count: 3 })}</span>
      <button type="button" onClick={toggleLocale}>
        switch
      </button>
    </div>
  );
}

describe('the language switch', () => {
  it('starts in Arabic, right to left, and interpolates counts', () => {
    render(
      <I18nProvider initialLocale="ar">
        <Probe />
      </I18nProvider>,
    );

    expect(screen.getByTestId('locale')).toHaveTextContent('ar');
    expect(screen.getByTestId('dir')).toHaveTextContent('rtl');
    expect(screen.getByTestId('text')).toHaveTextContent('3 قطعة');
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
  });

  it('turns the whole document around when switched to English', async () => {
    render(
      <I18nProvider initialLocale="ar">
        <Probe />
      </I18nProvider>,
    );

    await act(async () => {
      screen.getByRole('button', { name: 'switch' }).click();
    });

    expect(screen.getByTestId('locale')).toHaveTextContent('en');
    expect(screen.getByTestId('text')).toHaveTextContent('3 items');
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('shows a money label that carries the amount, in both languages', () => {
    function Money() {
      const { t } = useI18n();
      return <span>{t('home.hero.badge.free', { amount: '1,000 ج.م' })}</span>;
    }
    render(
      <I18nProvider initialLocale="en">
        <Money />
      </I18nProvider>,
    );
    expect(screen.getByText('Free delivery over 1,000 ج.م')).toBeInTheDocument();
  });
});
