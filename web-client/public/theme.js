// The theme chosen (lib/hooks.ts) before the app draws, so a reload never flashes the other one. A file of its own,
// because the page's security policy allows no inline scripts.
try { const t = localStorage.getItem('theme'); if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t === 'dark' ? 'g100' : 'white'; } catch {}
