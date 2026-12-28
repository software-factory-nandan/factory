// Preferences kept in this browser (the theme). Private windows may refuse
// storage: then nothing is remembered and nothing breaks.

export function remembered(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

export function remember(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* not remembered */ }
}
