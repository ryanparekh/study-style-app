// Markup and pure helpers for the one-page flow: top bar model, semester pane (tabs, overview, module view) and the edit sheet.
import * as M from './maths.js';
import { esc, statusChipHTML, toneChip, btnEdit, btnDeep } from './components.js';
import { needLine, classOf, boundaryNote, yearAverageMarked, yearCaption, pctText } from './flow.js';

// ---------- data helpers ----------
const MONTHS = ['sep', 'oct', 'nov', 'dec', 'jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug'];
/** Sortable key for dates like "June 2nd" or "Mar 14th" in academic-year order (September first). Unknown dates sort last. */
export function dateKey(s) {
  const m = /([a-z]{3})[a-z]*\.?\s+(\d{1,2})/i.exec(String(s || ''));
  const i = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1;
  return i < 0 ? 9999 : i * 100 + Number(m[2]);
}
export const semModules = (st, n) => st.modules.filter((m) => m.semester === n);
const isDone = (m) => { const s = M.moduleStats(m); return s.R <= 1e-9 && s.marked > 0; };
export const semStatus = (st, n) => (semModules(st, n).every(isDone) ? 'Completed' : 'In progress');
export const semAverage = (st, n) => yearAverageMarked(semModules(st, n));
export function counts(mods) {
  let total = 0, marked = 0;
  mods.forEach((m) => m.assessments.forEach((a) => { total++; if (M.isMarked(a)) marked++; }));
  return { marked, total };
}
/** Every unmarked assessment of a semester, in date order. */
export function comingUp(st, n) {
  const out = [];
  semModules(st, n).forEach((m) => m.assessments.forEach((a, i) => { if (!M.isMarked(a)) out.push({ m, a, i, key: dateKey(a.date) }); }));
  return out.map((x, k) => ({ ...x, k })).sort((x, y) => x.key - y.key || x.k - y.k);
}
/** Which assessment opens expanded: the next unmarked by date, else the most recent marked, else the first. */
export function defaultExp(m) {
  const list = m.assessments.map((a, i) => ({ a, i, key: dateKey(a.date) }));
  if (!list.length) return null;
  const open = list.filter((x) => !M.isMarked(x.a)).sort((x, y) => x.key - y.key || x.i - y.i);
  if (open.length) return open[0].i;
  return list.sort((x, y) => y.key - x.key || y.i - x.i)[0].i;
}
const NEEDS = [[60, '2:1'], [70, '1st']];
export function needsText(m) {
  return NEEDS.map(([t, label]) => {
    const n = needLine(m, t);
    return !n ? '' : n.status === 'ok' ? `${label} needs ${n.text}` : n.status === 'secured' ? `${label} secured` : `${label} out of reach`;
  }).filter(Boolean).join(' · ');
}

/** What the top bar shows for a route ({ sem: null } is the dashboard). */
export function topModel(st, route) {
  const rules = st.rules;
  if (!route.sem) {
    const value = yearAverageMarked(st.modules), c = counts(st.modules);
    return { level: 'year', value, rules, crumbs: [], info: `Based on ${c.marked} of ${c.total} assessments marked`, note: boundaryNote(value, rules), label: 'Year' };
  }
  const base = [{ text: 'Year', route: 'dash' }];
  const semCrumb = { text: `Semester ${route.sem}`, route: `sem:${route.sem}` };
  if (route.tab === 'overview') {
    const value = semAverage(st, route.sem), c = counts(semModules(st, route.sem));
    return { level: 'semester', value, rules, crumbs: [...base, { text: semCrumb.text, last: true }], info: `Based on ${c.marked} of ${c.total} assessments marked`, note: boundaryNote(value, rules), label: semCrumb.text };
  }
  const m = st.modules.find((x) => x.id === route.tab), value = M.moduleStats(m).soFar, c = counts([m]);
  return { level: 'module', value, rules, crumbs: [...base, semCrumb, { text: m.name, last: true }], info: `Based on ${c.marked} of ${c.total} assessments marked`, note: boundaryNote(value, rules), label: m.name };
}
/** "7.0% above a First (70%)": a mark against the First boundary. One decimal, rounded down, never a judgement word. */
export const firstGap = (v, rules) => { const T = rules.boundaries.first; return `${pctText(Math.abs(v - T))} ${v + 1e-9 >= T ? 'above' : 'below'} a First (${T}%)`; };
const CLASS_NAME = { first: 'a First', u21: 'a 2:1', u22: 'a 2:2', third: 'a 2:2' };
/** The chip under the big number: { tone, text } or null. Year and semester: class and distance from its boundary. Module: distance from a First. */
export function topChip(model) {
  const v = model.value, rules = model.rules; if (v == null) return null;
  const k = classOf(v, rules);
  if (model.level === 'module') return { tone: k.key === 'first' ? 'pos' : 'low', text: firstGap(v, rules) };
  if (k.key === 'below') return { tone: 'low', text: `Below a Third · ${pctText(rules.boundaries.third - v)} below ${rules.boundaries.third}%` };
  const lead = k.key === 'first' || k.key === 'u21' ? 'On track for' : 'Currently';
  return { tone: k.key === 'first' ? 'pos' : 'low', text: `${lead} ${CLASS_NAME[k.key]} · ${pctText(v - k.edge)} above ${k.edge}%` };
}
export const topChipHTML = (model) => { const c = topChip(model); return c ? toneChip(c.tone, c.text) : ''; };

const BACK = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 10H4M9 5l-5 5 5 5"/></svg>';
export function crumbsHTML(model, st) {
  if (model.level === 'year') return `<span class="mm-cap">${esc(yearCaption(st.year))}</span>`;
  const parent = model.crumbs[model.crumbs.length - 2];
  const back = `<button type="button" class="mm-back" data-act="crumb" data-route="${esc(parent.route)}" aria-label="Back to ${esc(parent.text)}" title="Back to ${esc(parent.text)}">${BACK}</button>`;
  return `<div class="mm-nav">${back}<nav class="mm-crumbs" aria-label="Breadcrumb">${model.crumbs.map((c, i) => (c.last
    ? `<h2 class="mm-crumb cur" tabindex="-1" aria-current="page">${esc(c.text)}</h2>`
    : `<button type="button" class="mm-crumb" data-act="crumb" data-route="${esc(c.route)}">${esc(c.text)}</button><span class="mm-crumb-sep" aria-hidden="true">›</span>`)).join('')}</nav></div>`;
}

// ---------- the semester pane ----------
const CHEV = '<svg class="mm-chev" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4l6 6-6 6"/></svg>';
const TICK = '<svg class="mm-tickok" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10.5l4 4 8-9"/></svg>';
/** Views a semester can show: its overview and one per module (the hash routes and the next-module button move between them). */
export const tabList = (st, n) => [{ id: 'overview', label: 'Overview' }, ...semModules(st, n).map((m) => ({ id: m.id, label: m.name }))];

/** Right-hand line of the semester header. */
export const semNote = (rules) => `Bars show each mark from 0–100%, with a notch at a First (${rules.boundaries.first}%)`;
/** "all 6 assessments marked" / "3 of 7 assessments marked" */
export function semProgress(st, n) {
  const c = counts(semModules(st, n));
  return c.marked === c.total ? `all ${c.total} assessments marked` : `${c.marked} of ${c.total} assessments marked`;
}
export function tabsHTML(st, n, active) {
  return `<div class="mm-phead"${active === 'overview' ? '' : ' hidden'}><span class="mm-ph-note">${esc(semNote(st.rules))}</span></div>`;
}

const markB = (v) => `<span class="mm-pct"><b>${esc(pctText(v))}</b></span>`;

// ---------- dates, targets, strips, timeline positions (pure helpers) ----------
const LONG = { jan: 'January', feb: 'February', mar: 'March', apr: 'April', may: 'May', jun: 'June', jul: 'July', aug: 'August', sep: 'September', oct: 'October', nov: 'November', dec: 'December' };
/** "Jan 31st" -> "January 31st" */
export function fmtDate(s) {
  const m = /^([A-Za-z]{3})[a-z]*\.?(\s+.*)$/.exec(String(s ?? '').trim());
  return m ? (LONG[m[1].toLowerCase()] || m[1]) + m[2] : String(s ?? '');
}
/** The class a module is aiming at: its current class if that is a 2:1 or better, otherwise a 2:1. */
export function targetOf(m, rules) {
  const b = rules.boundaries, cur = M.moduleStats(m).soFar;
  const t = cur != null && cur + 1e-9 >= b.first ? { T: b.first, label: '1st', key: 'first' } : { T: b.upperSecond, label: '2:1', key: 'u21' };
  const n = needLine(m, t.T);
  return { ...t, n, text: !n ? '' : n.status === 'ok' ? `${t.label} needs ${n.text}` : n.status === 'secured' ? `${t.label} secured` : `${t.label} out of reach` };
}
/** Next unmarked assessment of a module by date, with its index. */
export function nextOf(m) {
  const list = m.assessments.map((a, i) => ({ a, i, key: dateKey(a.date) })).filter((x) => !M.isMarked(x.a));
  return list.sort((x, y) => x.key - y.key || x.i - y.i)[0] ?? null;
}
const w$ = (a) => `${+a.weight}%`;

const clampBar = (v) => Math.min(100, Math.max(0, v));
/** A 0–100% mark bar with a thin notch at the First boundary. Unmarked: an empty dashed track. */
function markBar(v, rules, cls = '') {
  const T = rules.boundaries.first;
  if (v == null) return `<span class="mm-mbar open ${cls}" aria-hidden="true"><u style="left:${T}%"></u></span>`;
  return `<span class="mm-mbar ${cls}${v + 1e-9 < T ? ' low' : ''}" aria-hidden="true"><i style="width:${clampBar(v).toFixed(2)}%"></i><u style="left:${T}%"></u></span>`;
}
const gapChip = (v, rules) => (v != null && v + 1e-9 < rules.boundaries.first ? toneChip('low', firstGap(v, rules)) : '');

function cardHTML(st, m) {
  const rules = st.rules, v = M.moduleStats(m).soFar, T = rules.boundaries.first;
  const side = v == null ? '<span class="mm-mc-side">No marks yet</span>'
    : v + 1e-9 >= T ? `<span class="mm-mc-side pos">${esc(firstGap(v, rules))}</span>` : toneChip('low', firstGap(v, rules));
  const rows = m.assessments.map((a) => {
    const marked = M.isMarked(a), x = marked ? Number(a.mark) : null;
    return `<span class="mm-ar"><span class="mm-ar-top"><span class="mm-ar-name">${esc(a.name)} · ${esc(w$(a))}</span>${marked ? `<b>${esc(pctText(x))}</b>` : `<span class="mm-ar-todo">Upcoming${a.date ? ` · ${esc(fmtDate(a.date))}` : ''}</span>`}</span>${markBar(x, rules)}${marked ? gapChip(x, rules) : ''}</span>`;
  }).join('');
  return `<button type="button" class="mm-mcard mm-item" data-act="open-module" data-mod="${esc(m.id)}" aria-label="${esc(m.name)}, ${esc(pctText(v))}${v == null ? '' : `, ${esc(firstGap(v, rules))}`}">
    <span class="mm-mc-head"><span class="mm-mc-name">${esc(m.name)}</span>${CHEV}</span>
    <span class="mm-mc-big"><span class="mm-mc-num">${esc(pctText(v))}</span>${side}</span>
    <span class="mm-ars">${rows}</span></button>`;
}

/** The slim line under the cards: nothing left, or what is coming up. */
function upHTML(st, n) {
  const up = comingUp(st, n);
  if (!up.length) {
    const nxt = semModules(st, n + 1).length ? ` Semester ${n + 1} marks will show here as they come in.` : '';
    return `<p class="mm-up mm-item">${TICK}<span>Nothing left to mark this semester.${esc(nxt)}</span></p>`;
  }
  const shown = up.slice(0, 4), more = up.length - shown.length;
  return `<p class="mm-up mm-item"><b>Coming up</b>${shown.map(({ m, a, i }) => `<button type="button" class="mm-up-i" data-act="open-module" data-mod="${esc(m.id)}" data-i="${i}">${esc(m.name)} · ${esc(a.name)}${a.date ? `, ${esc(fmtDate(a.date))}` : ''}</button>`).join('')}${more ? `<span class="mm-up-more">+ ${more} more</span>` : ''}</p>`;
}

function overviewHTML(st, n) {
  const mods = semModules(st, n);
  return `<div class="mm-ov"><div class="mm-cards" style="--cols:${Math.min(3, Math.max(1, mods.length))}">${mods.map((m) => cardHTML(st, m)).join('')}</div>${upHTML(st, n)}</div>`;
}

// ---------- module view: assessments table, notes and files, footer ----------
const SWATCH = (a) => (/exam|test/i.test(a.name) ? 'exam' : 'cw');
/** Weighted contribution of a marked assessment: mark x weighting. */
export const contribution = (a) => (M.isMarked(a) ? (Number(a.mark) * (Number(a.weight) || 0)) / 100 : null);

function rowHTML(st, m, a, i) {
  const rules = st.rules, T = rules.boundaries.first, marked = M.isMarked(a), x = marked ? Number(a.mark) : null;
  let under;
  if (marked) under = `<span class="mm-gap${x + 1e-9 < T ? ' low' : ''}">${esc(firstGap(x, rules))}</span>`;
  else {
    const n = needLine(m, T);
    under = `<span class="mm-gap todo">${!n ? `${esc(a.name)} to come` : n.status === 'ok' ? `Needs ${esc(n.text)} for a First (${T}%)` : n.status === 'secured' ? `A First (${T}%) is secured` : `A First (${T}%) is out of reach`}${a.date ? ` · ${esc(fmtDate(a.date))}` : ''}</span>`;
  }
  const c = contribution(a);
  return `<tr data-i="${i}"><th scope="row"><span class="mm-sw-dot" data-sw="${SWATCH(a)}" aria-hidden="true"></span><span class="mm-an">${esc(a.name)}</span>${btnEdit(` data-i="${i}" aria-label="Edit ${esc(a.name)}"`)}</th>
    <td class="mm-wt">${esc(w$(a))}</td>
    <td class="mm-mk">${markBar(x, rules)}${under}</td>
    <td class="r mm-big">${marked ? esc(pctText(x)) : '<span class="mm-todo">To come</span>'}</td>
    <td class="r mm-wtd">${c == null ? '—' : esc(pctText(c))}</td></tr>`;
}

/** One row per assessment: "Coursework brief" / "Exam details". `ref` is the link or text in a.brief / a.details, or null when nothing is attached yet. */
export function filesOf(m) {
  return m.assessments.map((a) => ({ label: `${a.name} ${/exam|test/i.test(a.name) ? 'details' : 'brief'}`, ref: a.brief || a.details ? String(a.brief || a.details) : null }));
}
export const notesBlock = (m) => (m.note
  ? `<div class="mm-note-saved"><p>${esc(m.note)}</p><button type="button" class="mm-linkbtn" data-act="note">Edit note</button></div>`
  : `<button type="button" class="mm-notebtn" data-act="note">+ Add a feedback note</button><p class="mm-hint">Jot down what your marker said, so you can use it next time.</p>`);
export const notesPanelHTML = (m) => {
  const files = filesOf(m);
  return `<aside class="mm-notes mm-item" aria-label="Notes and files"><h3 class="mm-eyebrow">Notes and files</h3>
    ${files.length ? `<ul class="mm-files">${files.map((f) => `<li><span>${esc(f.label)}</span>${!f.ref ? `<button type="button" class="mm-open" data-act="open-file">Add<span class="mm-sr"> ${esc(f.label)}</span></button>` : /^https?:\/\//i.test(f.ref) ? `<a class="mm-open" href="${esc(f.ref)}" target="_blank" rel="noopener">Open<span class="mm-sr"> ${esc(f.label)}</span></a>` : `<button type="button" class="mm-open" data-act="open-file" data-ref="${esc(f.ref)}">Open<span class="mm-sr"> ${esc(f.label)}</span></button>`}</li>`).join('')}</ul>` : ''}
    <div class="mm-note-area">${notesBlock(m)}</div></aside>`;
};

/** The module after this one in its semester, or null. */
export function nextModule(st, m) {
  const list = semModules(st, m.semester), i = list.findIndex((x) => x.id === m.id);
  return list[i + 1] ?? null;
}
function footHTML(st, m) {
  const nx = nextOf(m), next = nextModule(st, m);
  const left = nx ? `<span class="mm-mf-l"><b>Next:</b> ${esc(nx.a.name)}${nx.a.date ? `, ${esc(fmtDate(nx.a.date))}` : ''}</span>` : `<span class="mm-mf-l">${TICK}Module complete. Nothing left to mark.</span>`;
  return `<div class="mm-mfoot mm-item">${left}${next ? `<button type="button" class="mm-btn mid mm-nextmod" data-act="next-module" data-mod="${esc(next.id)}"><span class="mm-sweep" aria-hidden="true"></span><span class="mm-btn-text">Next module: ${esc(next.name)} ›</span></button>` : ''}</div>`;
}

export function moduleViewHTML(st, m) {
  const rules = st.rules, c = counts([m]), tot = m.assessments.reduce((s, a) => s + (Number(a.weight) || 0), 0), sums = m.assessments.reduce((s, a) => s + (contribution(a) ?? 0), 0);
  const v = M.moduleStats(m).soFar;
  const body = m.assessments.length ? m.assessments.map((a, i) => rowHTML(st, m, a, i)).join('') : '<tr><td colspan="5" class="mm-empty">Add your first assessment</td></tr>';
  return `<div class="mm-mv"><div class="mm-mrow">
    <section class="mm-tcard mm-item" aria-label="Assessments"><div class="mm-th"><h3 class="mm-eyebrow">Assessments · ${c.marked} of ${c.total} marked</h3><button type="button" class="mm-linkbtn" data-act="add-assessment">+ Add assessment</button></div>
      <table class="mm-table"><thead><tr><th scope="col">Assessment</th><th scope="col">Weight</th><th scope="col">Mark against a First (${rules.boundaries.first}%)</th><th scope="col" class="r">Mark</th><th scope="col" class="r">Weightings</th></tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr><th scope="row">Module mark</th><td>${esc(`${+tot.toFixed(2)}%`)}</td><td></td><td class="r">${c.marked === c.total && c.total ? esc(pctText(v)) : ''}</td><td class="r">${esc(pctText(sums))}</td></tr></tfoot></table></section>
    ${notesPanelHTML(m)}</div>${footHTML(st, m)}</div>`;
}

export function viewHTML(st, n, tab) {
  const inner = tab === 'overview' ? overviewHTML(st, n) : moduleViewHTML(st, st.modules.find((m) => m.id === tab));
  return `<div class="mm-view" role="region" aria-label="${tab === 'overview' ? `Semester ${n}` : esc(st.modules.find((m) => m.id === tab).name)}" data-tab="${esc(tab)}">${inner}</div>`;
}
export function paneHTML(st, n, tab) {
  return `<div class="mm-tabswrap">${tabsHTML(st, n, tab)}</div><div class="mm-views">${viewHTML(st, n, tab)}</div>`;
}

// ---------- edit / add sheet ----------
const fld = (id, label, value, attrs = '') => `<label class="mm-fld" for="${id}"><span>${label}</span><input id="${id}" ${attrs} value="${esc(value)}" autocomplete="off"></label>`;
/** `a` is null for a new assessment. Other weightings are editable so a module can be rebalanced to 100%. */
export function sheetHTML(m, a, index) {
  const others = m.assessments.map((x, i) => ({ x, i })).filter(({ i }) => i !== index);
  return `<div class="mm-sheet-scrim" data-act="sheet-cancel"></div>
  <form class="mm-sheet" role="dialog" aria-modal="true" aria-label="${a ? 'Edit assessment' : 'Add assessment'}" novalidate>
    <h3>${a ? 'Edit assessment' : 'Add assessment'}</h3>
    <div class="mm-sheet-grid">
      ${fld('mm-f-name', 'Name', a?.name ?? '', 'name="name" required')}
      ${fld('mm-f-weight', 'Weighting (%)', a?.weight ?? '', 'name="weight" inputmode="decimal"')}
      ${fld('mm-f-date', 'Date', a?.date ?? '', 'name="date" placeholder="e.g. June 2nd"')}
      ${fld('mm-f-mark', 'Mark (%), optional', M.isMarked(a ?? {}) ? a.mark : '', 'name="mark" inputmode="decimal"')}
    </div>
    ${others.length ? `<fieldset class="mm-others"><legend>Other weightings in this module</legend>${others.map(({ x, i }) => `<label class="mm-oth"><span>${esc(x.name)}</span><input data-other="${i}" inputmode="decimal" value="${esc(x.weight)}" aria-label="Weighting for ${esc(x.name)}"></label>`).join('')}</fieldset>` : ''}
    <p class="mm-sheet-total" role="status" aria-live="polite"></p>
    <div class="mm-sheet-btns"><button type="button" class="mm-btn soft" data-act="sheet-cancel">Cancel</button>${btnDeep('Save', 'save', { extra: ' type="submit"' }).replace('type="button" ', '').replace(' data-act="save"', '')}</div>
  </form>`;
}
export { statusChipHTML };
