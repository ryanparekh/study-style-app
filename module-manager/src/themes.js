// Colour themes: names, and the colours for the animated foil (the CSS colours live in theme.css as data-mm-theme blocks).
export const THEMES = [
  { id: 'sage', name: 'Sage', vibe: 'Calm and secure', foil: { swirlA: '#f6fbf7', swirlB: '#cfe8d8', right: '#43c996', up: '#ead9a2', left: '#4fa183', down: '#2f6f58' } },
  { id: 'harbour', name: 'Harbour', vibe: 'Steady and trustworthy', foil: { swirlA: '#f4f9ff', swirlB: '#cfe1f3', right: '#5a9be0', up: '#f1d6bd', left: '#3b7bc0', down: '#2d5b8c' } },
  { id: 'dusk', name: 'Dusk', vibe: 'Quiet and relaxed', foil: { swirlA: '#f8f6ff', swirlB: '#ddd5f3', right: '#8e78e6', up: '#f2cfe0', left: '#7a63cf', down: '#5b4b9a' } },
  { id: 'clay', name: 'Clay', vibe: 'Grounded and unhurried', foil: { swirlA: '#fffaf2', swirlB: '#f2dcc0', right: '#e59e55', up: '#c6dcb8', left: '#c9803f', down: '#9a5b2e' } },
  { id: 'rose', name: 'Rose', vibe: 'The original', foil: { swirlA: '#fff3f8', swirlB: '#f8d3e3', right: '#ff5e93', up: '#ff9cbd', left: '#d4457f', down: '#b2355c' } },
];
const KEY = 'mm-theme';
export const themeById = (id) => THEMES.find((t) => t.id === id) ?? THEMES[0];
export function loadTheme(search = '') {
  const q = new URLSearchParams(search).get('theme');
  if (q && THEMES.some((t) => t.id === q)) return q;
  try { const v = localStorage.getItem(KEY); if (v && THEMES.some((t) => t.id === v)) return v; } catch { /* private mode */ }
  return 'sage';
}
export function saveTheme(id) { try { localStorage.setItem(KEY, id); } catch { /* private mode */ } }
