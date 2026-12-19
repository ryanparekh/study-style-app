import { mountModuleManager } from './index.js';
// Dev only: ?demo=s1 or ?demo=s2 (also #demo=s2). Never shown in the UI, never saved.
const q = new URLSearchParams(location.search).get('demo') || new URLSearchParams(location.hash.replace(/^#/, '')).get('demo');
const mm = mountModuleManager(document.getElementById('app'), { demo: q });
if (q) globalThis.__mm = mm; // dev/test hook (demo only)
