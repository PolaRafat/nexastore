import { describe, expect, it } from 'vitest';
import { normalizeArabic } from '../../src/shared/arabic.js';

describe('normalizeArabic', () => {
  it('folds the hamza forms of alef', () => {
    expect(normalizeArabic('أحمر')).toBe('احمر');
    expect(normalizeArabic('إبرة')).toBe('ابره');
    expect(normalizeArabic('آلة')).toBe('اله');
    expect(normalizeArabic('ٱسم')).toBe('اسم');
  });

  it('folds alef maqsura, hamza on ya, ta marbuta and hamza on waw', () => {
    expect(normalizeArabic('هودى')).toBe('هودي');
    expect(normalizeArabic('شاطئ')).toBe('شاطي');
    expect(normalizeArabic('شنطة')).toBe('شنطه');
    expect(normalizeArabic('مؤن')).toBe('مون');
  });

  it('removes diacritics and the tatweel', () => {
    expect(normalizeArabic('مُنتَج')).toBe('منتج');
    expect(normalizeArabic('مـنـتـج')).toBe('منتج');
    expect(normalizeArabic('قَصّ')).toBe('قص');
  });

  it('lowercases Latin and collapses whitespace', () => {
    expect(normalizeArabic('  T-Shirt   ÉTÉ ')).toBe('t-shirt été');
  });

  it('leaves letters that carry meaning alone', () => {
    expect(normalizeArabic('دجاج')).toBe('دجاج');
    expect(normalizeArabic('كتاب')).toBe('كتاب');
  });

  it('folds two spellings of the same word to one form', () => {
    expect(normalizeArabic('هودى')).toBe(normalizeArabic('هودي'));
    expect(normalizeArabic('شنطة')).toBe(normalizeArabic('شنطه'));
    expect(normalizeArabic('أحمر')).toBe(normalizeArabic('احمر'));
  });
});
