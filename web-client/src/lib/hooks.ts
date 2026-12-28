// Small hooks shared by the shell and the pages.
import { useSyncExternalStore } from 'react';
import { remember, remembered } from './storage.ts';

export type ThemeSetting = 'system' | 'light' | 'dark';

// Preferences every component reads at once: one copy, so a change anywhere shows everywhere.
const prefs = new Map<string, string | null>();
const listeners = new Set<() => void>();
const subscribe = (on: () => void) => { listeners.add(on); return () => { listeners.delete(on); }; };
function usePref(key: string): [string | null, (value: string) => void] {
  const value = useSyncExternalStore(subscribe, () => (prefs.has(key) ? prefs.get(key)! : remembered(key)));
  const set = (next: string) => { prefs.set(key, next); remember(key, next); listeners.forEach((on) => on()); };
  return [value, set];
}

/**
 * The theme choice (System, Light or Dark) and whether it themes the shell too, remembered in this browser; the Carbon
 * theme they give the page and the navigation column.
 */
export function useThemeSetting() {
  const [stored, choose] = usePref('theme') as [ThemeSetting | null, (next: ThemeSetting) => void];
  const [shellStored, setShell] = usePref('theme-shell');
  const setting = stored || 'system';
  const dark = useMedia('(prefers-color-scheme: dark)'); // read at once, so the first render is in the right theme
  const theme = setting === 'dark' || (setting === 'system' && dark) ? 'g100' : 'white';
  const shellThemed = shellStored === 'on';
  const shell = shellThemed && theme === 'white' ? 'g10' : 'g100';
  document.documentElement.dataset.theme = theme; // styles.scss themes the page from this
  const themeShell = (on: boolean) => setShell(on ? 'on' : 'off');
  return { setting, choose, theme, shell, shellThemed, themeShell } as const;
}

/** Whether a media query matches, kept up to date. */
function useMedia(query: string) {
  return useSyncExternalStore(
    (on) => { const m = matchMedia(query); m.addEventListener('change', on); return () => m.removeEventListener('change', on); },
    () => matchMedia(query).matches,
  );
}

export const useReducedMotion = () => useMedia('(prefers-reduced-motion: reduce)');

/** Below 64rem (a tablet, a phone, a small window), where the shell's navigation is a drawer under the header. */
export const useNarrow = () => useMedia('(max-width: 63.98rem)');
