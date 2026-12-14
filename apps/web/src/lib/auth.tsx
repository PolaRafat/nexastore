import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, refreshSession, setAccessToken } from './api';
import type { User } from './types';

type Credentials = { email: string; password: string };
type Registration = { name: string; email: string; password: string; phone?: string };

type AuthValue = {
  user: User | null;
  /** True until the first "am I signed in?" answer comes back. */
  loading: boolean;
  signIn: (credentials: Credentials) => Promise<User>;
  signUp: (registration: Registration) => Promise<User>;
  signOut: () => Promise<void>;
  reload: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

/**
 * The session is restored on load, not remembered: the access token is memory
 * only, so the first thing the app does is trade the refresh cookie for a fresh
 * one. A guest simply gets "no".
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();

  const loadMe = useCallback(async () => {
    const token = await refreshSession();
    if (!token) {
      setUser(null);
      return;
    }
    try {
      const response = await api.get<{ user: User }>('/me');
      setUser(response.data.user);
    } catch {
      setAccessToken(null);
      setUser(null);
    } finally {
      // The cart and wishlist were first read as a guest, before the cookie was
      // traded for a token. Now that the account is known, read them again.
      void queryClient.invalidateQueries({ queryKey: ['cart'] });
      void queryClient.invalidateQueries({ queryKey: ['wishlist'] });
    }
  }, [queryClient]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await loadMe();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [loadMe]);

  const signIn = useCallback(
    async (credentials: Credentials) => {
      const response = await api.post<{ user: User; accessToken: string }>('/auth/login', credentials);
      setAccessToken(response.data.accessToken);
      setUser(response.data.user);
      // The guest cart was merged into the account on the server; re-read it.
      await queryClient.invalidateQueries({ queryKey: ['cart'] });
      await queryClient.invalidateQueries({ queryKey: ['wishlist'] });
      return response.data.user;
    },
    [queryClient],
  );

  const signUp = useCallback(
    async (registration: Registration) => {
      await api.post('/auth/register', registration);
      // Registering does not open a session on its own: sign in with the same details.
      return signIn({ email: registration.email, password: registration.password });
    },
    [signIn],
  );

  const signOut = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // A dead session is still a signed-out one.
    }
    setAccessToken(null);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo<AuthValue>(
    () => ({ user, loading, signIn, signUp, signOut, reload: loadMe }),
    [user, loading, signIn, signUp, signOut, loadMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
