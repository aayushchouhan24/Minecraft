'use client';

import { create } from 'zustand';

export interface AdminUser {
  _id: string;
  username: string;
  email: string;
  role: string;
  permissions: string[];
  avatarUrl?: string;
}

interface AuthState {
  user: AdminUser | null;
  token: string | null;
  isAuthenticated: boolean;
  setAuth: (user: AdminUser, token: string) => void;
  logout: () => void;
}

function safeParse<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export const useAuthStore = create<AuthState>(set => ({
  user: safeParse<AdminUser>('sc_user'),
  token: typeof window !== 'undefined' ? localStorage.getItem('sc_access_token') : null,
  isAuthenticated: typeof window !== 'undefined' ? !!localStorage.getItem('sc_access_token') : false,

  setAuth: (user, token) => {
    localStorage.setItem('sc_access_token', token);
    localStorage.setItem('sc_user', JSON.stringify(user));
    set({ user, token, isAuthenticated: true });
  },

  logout: () => {
    localStorage.removeItem('sc_access_token');
    localStorage.removeItem('sc_user');
    set({ user: null, token: null, isAuthenticated: false });
  },
}));
