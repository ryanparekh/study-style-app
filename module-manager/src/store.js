// Everything lives in the browser's localStorage. No accounts, no backend, nothing leaves the device.
import { rulesFor } from './rules.js';
const KEY = 'studystyle.moduleManager.v1';

export const blankState = () => ({ version: 1, setupDone: false, setupStep: 0, university: 'reading', course: '', year: 2, rules: rulesFor('reading'), modules: [] });

export function load(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(KEY);
    if (raw) return { ...blankState(), ...JSON.parse(raw) };
  } catch { /* corrupt or unavailable: start blank */ }
  return blankState();
}
export function save(state, storage = globalThis.localStorage) {
  try { storage?.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
}
export function clear(storage = globalThis.localStorage) {
  try { storage?.removeItem(KEY); } catch { /* ignore */ }
}
