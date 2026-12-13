/**
 * Turns a name into a URL slug.
 *
 * Arabic letters are kept as they are, so "تيشيرت قطن أساسي" becomes
 * "تيشيرت-قطن-أساسي". The slug stays readable and the browser percent-encodes it
 * in the address bar, which is how Arabic-language shops publish their links.
 */
export function slugify(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['"’‘]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

/**
 * The slug, or slug-2, slug-3 ... until `isTaken` says the candidate is free.
 * Two products called "هودي" is normal; two products at /products/هودي is not.
 */
export async function uniqueSlug(
  source: string,
  isTaken: (candidate: string) => Promise<boolean>,
  fallback = 'item',
): Promise<string> {
  const root = slugify(source) || fallback;
  let candidate = root;
  let suffix = 2;

  while (await isTaken(candidate)) {
    candidate = `${root}-${suffix}`;
    suffix += 1;
  }

  return candidate;
}
