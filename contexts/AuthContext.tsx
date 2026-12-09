'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { CurrencyCode, User } from '../types';
import { buildDemoData } from '../lib/demoData';

type Result = { ok: true } | { ok: false; error: string };

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<Result>;
  signup: (name: string, email: string, password: string, currency?: CurrencyCode) => Promise<Result>;
  startDemo: () => Promise<Result>;
  upgradeDemo: (name: string, email: string, password: string) => Promise<Result>;
  logout: () => Promise<void>;
  updateUser: (updates: Partial<Pick<User, 'name' | 'phone' | 'defaultCurrency'>>) => Promise<Result>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<Result>;
  deleteAccount: () => Promise<Result>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function call(url: string, method: string, body?: unknown): Promise<{ ok: boolean; data: { user?: User | null; error?: string } }> {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  } catch {
    return { ok: false, data: { error: 'Could not reach the server. Check your connection and try again.' } };
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    call('/api/auth/me', 'GET').then(({ ok, data }) => {
      if (!alive) return;
      setUser(ok ? data.user ?? null : null);
      setIsLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const finish = useCallback((ok: boolean, data: { user?: User | null; error?: string }): Result => {
    if (!ok) return { ok: false, error: data.error ?? 'Something went wrong. Try again.' };
    if (data.user) setUser(data.user);
    return { ok: true };
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const { ok, data } = await call('/api/auth/login', 'POST', { email, password });
      return finish(ok, data);
    },
    [finish],
  );

  const signup = useCallback(
    async (name: string, email: string, password: string, currency: CurrencyCode = 'INR') => {
      const { ok, data } = await call('/api/auth/signup', 'POST', { name, email, password, currency });
      return finish(ok, data);
    },
    [finish],
  );

  const startDemo = useCallback(async () => {
    const { ok, data } = await call('/api/auth/demo', 'POST');
    if (ok && data.user) {
      // Fill the demo account's storage before the app reads it.
      const seed = buildDemoData(data.user);
      for (const [name, value] of Object.entries(seed)) {
        try {
          window.localStorage.setItem(`expensi:${data.user.id}:${name}`, JSON.stringify(value));
        } catch {
          // storage blocked: the demo still works, just empty
        }
      }
    }
    return finish(ok, data);
  }, [finish]);

  const upgradeDemo = useCallback(
    async (name: string, email: string, password: string) => {
      const { ok, data } = await call('/api/auth/upgrade', 'POST', { name, email, password });
      return finish(ok, data);
    },
    [finish],
  );

  const logout = useCallback(async () => {
    await call('/api/auth/logout', 'POST');
    setUser(null);
  }, []);

  const updateUser = useCallback(
    async (updates: Partial<Pick<User, 'name' | 'phone' | 'defaultCurrency'>>) => {
      const { ok, data } = await call('/api/auth/me', 'PATCH', updates);
      return finish(ok, data);
    },
    [finish],
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      const { ok, data } = await call('/api/auth/password', 'POST', { currentPassword, newPassword });
      return finish(ok, data);
    },
    [finish],
  );

  const deleteAccount = useCallback(async () => {
    const { ok, data } = await call('/api/auth/me', 'DELETE');
    if (ok) setUser(null);
    return finish(ok, data);
  }, [finish]);

  return (
    <AuthContext.Provider
      value={{ user, isAuthenticated: !!user, isLoading, login, signup, startDemo, upgradeDemo, logout, updateUser, changePassword, deleteAccount }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
