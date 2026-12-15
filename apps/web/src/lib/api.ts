import axios, { type AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import type { ApiErrorBody } from './types';

/**
 * The access token lives in memory only: the refresh token is an httpOnly cookie
 * the page cannot read, and a reload asks for a new access token. That is the
 * session design the API documents, and it is why a stolen XSS payload cannot
 * carry a long-lived token away.
 */
const configuredOrigin = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

export const API_ORIGIN = configuredOrigin;
export const API_BASE = `${API_ORIGIN}/api/v1`;

export const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  timeout: 20_000,
  headers: { Accept: 'application/json' },
});

let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

/** Product images come back as "/uploads/..." unless the API sets a public base. */
export function assetUrl(url: string | null | undefined): string {
  if (!url) return '';
  if (/^https?:\/\//.test(url)) return url;
  // Art that ships with the storefront (product renders, category plates) is a
  // first-party path, so it stays on the storefront origin even when the API
  // answers from somewhere else.
  if (url.startsWith('/img/')) return url;
  return `${API_ORIGIN}${url}`;
}

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

type RetriableConfig = AxiosRequestConfig & { _retried?: boolean };

const AUTH_ROUTES = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

function isAuthRoute(url: string | undefined): boolean {
  if (!url) return false;
  return AUTH_ROUTES.some((route) => url.includes(route));
}

let refreshing: Promise<string | null> | null = null;

/**
 * Asks for a new access token using the refresh cookie. Concurrent 401s share one
 * request, so a page that fires four queries on load does not rotate the refresh
 * token four times (which the API would read as a stolen token).
 */
export function refreshSession(): Promise<string | null> {
  if (refreshing) return refreshing;

  refreshing = axios
    .post<{ accessToken: string }>(`${API_BASE}/auth/refresh`, null, { withCredentials: true })
    .then((response) => {
      const token = response.data.accessToken;
      setAccessToken(token);
      return token;
    })
    .catch(() => {
      setAccessToken(null);
      return null;
    })
    .finally(() => {
      refreshing = null;
    });

  return refreshing;
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorBody>) => {
    const config = error.config as RetriableConfig | undefined;
    const status = error.response?.status;

    if (status === 401 && config && !config._retried && !isAuthRoute(config.url)) {
      config._retried = true;
      const token = await refreshSession();
      if (token) {
        config.headers = { ...config.headers, Authorization: `Bearer ${token}` };
        return api.request(config);
      }
    }

    return Promise.reject(error);
  },
);

export type ApiError = {
  code: string;
  message: string;
  status: number;
  details?: Array<{ path: string; message: string }>;
};

/** One place that turns any failure into something a screen can show. */
export function toApiError(error: unknown, fallbackMessage: string): ApiError {
  if (axios.isAxiosError<ApiErrorBody>(error)) {
    const body = error.response?.data;
    if (body?.error) {
      return {
        code: body.error.code,
        message: body.error.message,
        status: error.response?.status ?? 0,
        details: body.error.details,
      };
    }
    if (error.code === 'ERR_NETWORK') {
      return { code: 'NETWORK', message: fallbackMessage, status: 0 };
    }
    return { code: 'HTTP', message: error.message || fallbackMessage, status: error.response?.status ?? 0 };
  }

  return { code: 'UNKNOWN', message: fallbackMessage, status: 0 };
}
