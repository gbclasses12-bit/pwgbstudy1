import type {WatchHistoryEntry} from './types';

const HISTORY_KEY = 'GB_STUDY_HISTORY_V1';
const THEME_KEY = 'GB_THEME';
const MAX_HISTORY = 12;

export function getStoredTheme(): 'dark' | 'light' {
  try {
    return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function setStoredTheme(theme: 'dark' | 'light'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
    localStorage.setItem('USER_THEME', theme === 'dark' ? 'DARK' : 'LIGHT');
  } catch {
    // Ignore storage quota / iframe restrictions
  }
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export function getWatchHistory(): WatchHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function pushWatchHistory(entry: WatchHistoryEntry): WatchHistoryEntry[] {
  const existing = getWatchHistory().filter((item) => item.id !== entry.id);
  const next = [entry, ...existing].slice(0, MAX_HISTORY);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
