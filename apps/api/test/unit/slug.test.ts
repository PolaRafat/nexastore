import { describe, expect, it } from 'vitest';
import { slugify, uniqueSlug } from '../../src/shared/slug.js';

describe('slugify', () => {
  it('keeps Arabic letters so the link stays readable', () => {
    expect(slugify('تيشيرت قطن أساسي')).toBe('تيشيرت-قطن-أساسي');
  });

  it('lowercases latin, drops punctuation and collapses runs into one dash', () => {
    expect(slugify('  Oversized  Hoodie -- "Winter" Edition!  ')).toBe('oversized-hoodie-winter-edition');
  });

  it('never starts or ends with a dash', () => {
    expect(slugify('--شنطة توت--')).toBe('شنطة-توت');
  });

  it('mixes Arabic and numbers without losing either', () => {
    expect(slugify('سنيكرز مقاس 42')).toBe('سنيكرز-مقاس-42');
  });

  it('returns an empty string when nothing usable is left', () => {
    expect(slugify('!!!')).toBe('');
  });
});

describe('uniqueSlug', () => {
  it('returns the plain slug when it is free', async () => {
    await expect(uniqueSlug('هودي', async () => false)).resolves.toBe('هودي');
  });

  it('adds a number when the slug is taken, until it finds a free one', async () => {
    const taken = new Set(['هودي', 'هودي-2']);
    const result = await uniqueSlug('هودي', async (candidate) => taken.has(candidate));
    expect(result).toBe('هودي-3');
  });

  it('falls back to a usable slug when the name has no letters', async () => {
    await expect(uniqueSlug('!!!', async () => false, 'product')).resolves.toBe('product');
  });
});
