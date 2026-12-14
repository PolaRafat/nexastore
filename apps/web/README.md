# NexaStore storefront

React + Vite + TypeScript storefront for the NexaStore API. It is not a mock: every
screen reads and writes the real API in `apps/api`.

## Stack

React 18, Vite 6, TypeScript, Tailwind CSS, React Router, TanStack Query, Axios,
React Hook Form with Zod, Framer Motion, Lucide icons.

## Running

```bash
# 1. the API, on :4000 (see apps/api/README.md)
cd ../api && npm run dev

# 2. the storefront, on :5173
cd apps/web
npm install
npm run dev
```

The dev server proxies `/api` and `/uploads` to `http://127.0.0.1:4000`, so the
refresh cookie stays first-party and no CORS setup is needed locally. Point it
elsewhere with `VITE_API_PROXY`, or set `VITE_API_URL` to an absolute API origin for
a split deployment (the API's `CORS_ORIGINS` must then list the storefront's origin).

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite with reload, proxying the API |
| `npm run build` | type-check and build to `dist/` |
| `npm run preview` | serve the built app |
| `npm test` | Vitest + Testing Library |

## What is here

- **Pages** — home, catalog with filters and sorting, product page with variant
  selection and reviews, cart, checkout, order list and order tracking, wishlist,
  account (profile, addresses, my reviews, password), sign in and sign up.
- **Session** — the access token is kept in memory only and the refresh cookie is
  httpOnly, so a page load trades the cookie for a fresh token; concurrent 401s
  share one refresh so the API never sees a rotated token used twice.
- **Language** — Arabic (RTL) by default with an English switch. The dictionary in
  `src/lib/i18n.tsx` is typed, so a missing key is a build error, and switching sets
  `lang` and `dir` on the document.
- **Money** — always formatted from the API's decimal strings, never summed in the
  browser; prices are wrapped in `<bdi>` so a range does not flip inside Arabic text.
- **States** — loading skeletons, empty states and error states with a retry on
  every data screen.
- **Screenshots** — `node scripts/screenshots.mjs <base-url> <out-dir>` drives a real
  Chrome against a running storefront and API and writes phone (390×844) and desktop
  (1440×900) shots of the home, catalog, product, cart, checkout and account pages.
