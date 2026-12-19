// Shared components for the Module Manager screens. Each returns an HTML string; styles are in components.css.
// Colours come only from theme.css variables.
import { fmtDown } from './maths.js';
import { markerPos, statusChip, pctText, classOf, classAria, BAR_MIN, BAR_MAX } from './flow.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Three-segment grade bar, 40% to 90%, with a round marker at `avg`. `mini` is the thin version for module cards. */
export function gradeBar(avg, { mini = false, label = '' } = {}) {
  const left = (markerPos(avg) * 100).toFixed(2);
  return `<div class="mm-bar${mini ? ' mini' : ''}" role="img" aria-label="${esc(label || (avg == null ? 'No marks yet' : `Average ${fmtDown(avg)} on a scale from 40% to 90%`))}">
    <div class="mm-bar-track"><i class="s22"></i><i class="s21"></i><i class="s1"></i></div>
    ${avg == null ? '' : `<span class="mm-marker" style="--p:${left}%"></span>`}
    ${mini ? '' : '<div class="mm-bar-labels"><span>2:2</span><span>2:1</span><span>1st</span></div>'}
  </div>`;
}

export const chip = (text) => (text ? `<span class="mm-chip">${esc(text)}</span>` : '');
/** Class chip: tinted pill, no dot. Colour comes from the top bar's red/amber/green; the label is always there. */
export const clsChip = (key, text) => `<span class="mm-cls" data-k="${esc(key)}">${esc(text)}</span>`;
export const statusChipHTML = (avg, rules) => { const s = statusChip(avg, rules); return s ? clsChip(s.key, s.text) : ''; };
export const classChip = (v, rules) => { const k = classOf(v, rules); return k ? clsChip(k.key, k.label) : ''; };
export const resultChipHTML = classChip;

/** Big number with % sign, one decimal, rounded down; small caption beside or below. */
export function percentValue(x, caption = '', { stack = false } = {}) {
  return `<div class="mm-pct${stack ? ' stack' : ''}"><b>${esc(pctText(x))}</b>${caption ? `<small>${esc(caption)}</small>` : ''}</div>`;
}

const ARROW = '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 14L14 6M7 6h7v7"/></svg>';
/** Primary CTA (landing-page style): raspberry pill with a white knob that fills dark and turns its arrow on hover. */
export const btnDeep = (text, act, { small = false, cls = '', extra = '' } = {}) => `<button type="button" class="mm-btn deep${small ? ' small' : ''}${cls ? ` ${cls}` : ''}" data-act="${act}"${extra}><span>${esc(text)}</span><span class="mm-knob" aria-hidden="true"><span class="mm-knob-fill"></span>${ARROW}</span></button>`;
/** Secondary CTA: mid pink pill; a light stripe sweeps across it on hover (also when its card is hovered). */
export const btnModule = (act = 'view-module', extra = '') => `<button type="button" class="mm-btn mid" data-act="${act}"${extra}><span class="mm-sweep" aria-hidden="true"></span><span class="mm-btn-text">View Module</span></button>`;
export const btnEdit = (extra = '') => `<button type="button" class="mm-edit" data-act="edit"${extra}>edit</button>`;

/** Dashed add slot: "+ SEMESTER", "+ ASSIGNMENT/EXAM". */
export const addSlot = (text, act) => `<button type="button" class="mm-add" data-act="${act}">+ ${esc(text)}</button>`;

// ---- year / module status bar: one continuous red-amber-green rail with ONE frosted lens marker (scale 40% to 90%) ----
/** `v` is the value shown; the lens sits at (v - 40) / 50 of the rail, clamped inside it. Notches and labels at the class boundaries come from the rules. */
export function ragSlider(v, rules) {
  const b = rules.boundaries, pos = markerPos(v), at = (x) => (markerPos(x) * 100).toFixed(3);
  const lab = (x, text, cls = '') => `<span class="mm-rag-lab${cls}" style="left:${at(x)}%">${text}</span>`;
  return `<div class="mm-rag" role="img" aria-label="${esc(classAria(v, rules))}" style="--p:${pos.toFixed(4)}"><div class="mm-rag-in">
    <div class="mm-rag-rail"><i class="mm-rag-bg"></i><i class="mm-rag-fg"></i></div>
    ${[b.lowerSecond, b.upperSecond, b.first].map((x) => `<span class="mm-rag-tick" style="left:${at(x)}%"></span>`).join('')}
    ${lab(BAR_MIN, `${BAR_MIN}%`, ' end l')}${lab(b.lowerSecond, `2:2 · ${b.lowerSecond}%`)}${lab(b.upperSecond, `2:1 · ${b.upperSecond}%`, ' strong')}${lab(b.first, `First · ${b.first}%`, ' strong')}${lab(BAR_MAX, `${BAR_MAX}%`, ' end r')}
    ${v == null ? '' : '<span class="mm-rag-lens" aria-hidden="true"><b><i></i></b></span>'}
  </div></div>`;
}
/** Re-point the slider at a new value (the lens glides: --p is a registered number property with a CSS transition). */
export function patchRag(el, v, rules) {
  el.setAttribute('aria-label', classAria(v, rules));
  el.style.setProperty('--p', markerPos(v).toFixed(4));
}
/** Status chip with a tone: 'pos' (at or above a First) or 'low' (below it). Colours: theme.css. */
export const toneChip = (tone, text) => `<span class="mm-cls" data-tone="${esc(tone)}">${esc(text)}</span>`;
