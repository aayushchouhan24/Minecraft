import { create } from 'zustand';

export interface LauncherUser {
  _id: string;
  username: string;
  permissions: string[];
  avatarUrl?: string;
}

interface LauncherState {
  user: LauncherUser | null;
  token: string | null;
  isLoggedIn: boolean;
  setAuth: (user: LauncherUser, token: string) => void;
  logout: () => void;

  // Settings
  ramGb: number;
  setRamGb: (gb: number) => void;
  javaPath: string;
  setJavaPath: (path: string) => void;
}

function loadSetting<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

export const useLauncherStore = create<LauncherState>(set => ({
  user: loadSetting<LauncherUser | null>('sc_user', null),
  token: localStorage.getItem('sc_token'),
  isLoggedIn: !!localStorage.getItem('sc_token'),

  setAuth: (user, token) => {
    localStorage.setItem('sc_token', token);
    localStorage.setItem('sc_user', JSON.stringify(user));
    set({ user, token, isLoggedIn: true });
  },

  logout: () => {
    localStorage.removeItem('sc_token');
    localStorage.removeItem('sc_user');
    set({ user: null, token: null, isLoggedIn: false });
  },

  ramGb: loadSetting<number>('sc_ram', 6),
  setRamGb: (gb) => {
    localStorage.setItem('sc_ram', JSON.stringify(gb));
    set({ ramGb: gb });
  },

  javaPath: loadSetting<string>('sc_java_path', ''),
  setJavaPath: (path) => {
    localStorage.setItem('sc_java_path', path);
    set({ javaPath: path });
  },
}));
