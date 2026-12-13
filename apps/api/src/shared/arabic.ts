/**
 * Arabic search folding.
 *
 * Shoppers type the same word in different shapes: "هودي" and "هودى", "أحمر"
 * and "احمر", with or without diacritics. Stored text is folded by the
 * nexastore_search_normalize() SQL function; the term a shopper types is folded
 * here, by the same rules, before it is matched against that text. The two
 * implementations are compared in test/unit/arabic.test.ts, so they cannot drift
 * apart without a failing test.
 */

/** Harakat, tanween, shadda, sukun, superscript alef, and the tatweel. */
const DIACRITICS = /[\u064B-\u065F\u0670\u0640]/g;

/** Letters that are written differently but mean the same thing in a search. */
const LETTER_FOLDS: Record<string, string> = {
  '\u0623': '\u0627', // أ → ا
  '\u0625': '\u0627', // إ → ا
  '\u0622': '\u0627', // آ → ا
  '\u0671': '\u0627', // ٱ → ا
  '\u0649': '\u064A', // ى → ي
  '\u0626': '\u064A', // ئ → ي
  '\u0629': '\u0647', // ة → ه
  '\u0624': '\u0648', // ؤ → و
};

const FOLDABLE = new RegExp(`[${Object.keys(LETTER_FOLDS).join('')}]`, 'g');

export function normalizeArabic(input: string): string {
  return input
    .replace(DIACRITICS, '')
    .replace(FOLDABLE, (letter) => LETTER_FOLDS[letter] ?? letter)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
