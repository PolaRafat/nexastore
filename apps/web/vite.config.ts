import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * The storefront talks to the API on another origin, so the dev server proxies
 * /api and /uploads through its own origin. That keeps cookies first-party while
 * developing and means the browser never needs CORS in production either when the
 * two are served from the same host.
 */
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: '127.0.0.1',
    proxy: {
      '/api': { target: process.env.VITE_API_PROXY ?? 'http://127.0.0.1:4000', changeOrigin: true },
      '/uploads': { target: process.env.VITE_API_PROXY ?? 'http://127.0.0.1:4000', changeOrigin: true },
    },
  },
  preview: {
    port: 4173,
    host: '127.0.0.1',
    proxy: {
      '/api': { target: process.env.VITE_API_PROXY ?? 'http://127.0.0.1:4000', changeOrigin: true },
      '/uploads': { target: process.env.VITE_API_PROXY ?? 'http://127.0.0.1:4000', changeOrigin: true },
    },
  },
  build: { sourcemap: false },
});
