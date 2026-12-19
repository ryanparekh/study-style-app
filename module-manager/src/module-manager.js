import { load, save } from './store.js';
import { BRAND_SVG, APP_ICON } from './icons.js';
import { rulesFor } from './rules.js';
import { demoScenario } from './demo-flow.js';
import * as M from './maths.js';
import { yearButton, markerPos, checkAssessment, pctText, classAria } from './flow.js';
import { esc, classChip, btnDeep, btnModule, addSlot, ragSlider, patchRag } from './components.js';
import { easeOut as e, prog, lerp, T_OPEN, T_BACK, fmtTenthsPct, createTimeline } from './motion.js';
import { THEMES, themeById, loadTheme, saveTheme } from './themes.js';
import { topModel, topChipHTML, notesBlock, crumbsHTML, paneHTML, viewHTML, tabList, sheetHTML, semStatus, semModules, semProgress } from './module-screen.js';

const EASE = 'cubic-bezier(.22, 1, .36, 1)';
const SPRING = 'cubic-bezier(.34, 1.56, .64, 1)';
const DASH = { sem: null, tab: null };

/**
 * Module Manager: one page, three states inside the same glass frame.
 *   State 1 dashboard, State 2 semester pane (Overview tab), State 3 the same pane on a module tab.
 * Options: { storage, shell = true, demo = 's1' | 's2', routing = shell }. A demo is never saved.
 * Buttons that lead nowhere yet (+ SEMESTER, View 2nd Year) fire a bubbling 'mm:action' event and do nothing else.
 */
export function mountModuleManager(root, { storage = globalThis.localStorage, shell = true, demo = null, routing = shell } = {}) {
  let state = demo ? demoScenario(demo) : null, persistable = false;
  if (!state) {
    state = load(storage);
    persistable = !!state.modules?.length;
    if (!persistable) state = demoScenario('s2'); // until setup is rebuilt, an empty device shows the s2 demo
  }
  state.rules ||= rulesFor('reading');
  let wrap = root, stopFoil = () => {};
  root.classList.add('mm-root');
  let foilApi = null, theme = loadTheme(location.search);
  document.documentElement.dataset.mmTheme = theme;
  if (shell) {
    root.classList.add('icd', 'ia');
    root.innerHTML = `<div class="icd-foil" aria-hidden="true"><div class="ss-foil-static" style="position:absolute;inset:0"></div></div><main class="icd-wrap"></main>`;
    wrap = root.querySelector('.icd-wrap');
    import('./studystyle/foil.js').then((m) => { foilApi = m; m.setFoilPalette(themeById(theme).foil); stopFoil = m.mountFoil(root.querySelector('.icd-foil')); }).catch(() => { /* static foil stays */ });
  }

  // ---------------- dashboard markup ----------------
  const twoSemesters = () => state.modules.some((m) => m.semester === 1) && state.modules.some((m) => m.semester === 2);
  const moduleInner = (m) => `<div class="mm-mod-in">
      <div class="mm-mod-top"><span class="mm-mod-name">${esc(m.name)}</span></div>
      <div class="mm-mod-bot"><div class="mm-pct"><b>${esc(pctText(M.moduleStats(m).soFar))}</b></div><div class="mm-mod-act">${classChip(M.moduleStats(m).soFar, state.rules)}${btnModule('view-module', ` data-id="${esc(m.id)}"`)}</div></div>
    </div>`;
  const moduleCard = (m) => `<article class="mm-mod" data-mod="${esc(m.id)}" tabindex="0" aria-label="${esc(m.name)}">${moduleInner(m)}</article>`;
  const semTitle = (n) => `Semester ${n} <span class="mm-sem-status">· ${semStatus(state, n)}<span class="mm-sem-extra"> · ${semProgress(state, n)}</span></span>`;
  function semesterCard(n) {
    const mods = semModules(state, n);
    if (!mods.length) return `<section class="mm-card mm-sem mm-sem-add">${addSlot('Semester', 'add-semester')}</section>`;
    return `<section class="mm-card mm-sem" data-sem="${n}" aria-label="Semester ${n}">
      <div class="mm-sem-head"><h2 class="mm-sem-title">${semTitle(n)}</h2>${btnDeep('View Semester', 'view-semester', { extra: ` data-id="${n}"` })}</div>
      <div class="mm-mods">${mods.map(moduleCard).join('')}</div></section>`;
  }
  const leftHTML = (model) => `<div class="mm-cap-row">${crumbsHTML(model, state)}</div><div class="mm-pct"><b>${esc(pctText(model.value))}</b><button type="button" class="mm-info" data-act="info" aria-label="How this is worked out" aria-expanded="false">i</button></div><div class="mm-chipslot">${topChipHTML(model)}</div>`;
  function dashboardHTML() {
    const { modules, rules, year } = state;
    if (!modules.length) return `<div class="mm-panel"><div class="mm-blank">Nothing here yet.</div></div>`;
    const model = topModel(state, DASH);
    return `<div class="mm-panel">
      <section class="mm-card mm-year" aria-label="Average">
        <div class="mm-year-l">${leftHTML(model)}</div>
        <div class="mm-year-r">${twoSemesters() ? btnDeep(yearButton(year), 'view-year', { cls: 'mm-year-btn' }) : ''}${ragSlider(model.value, rules)}</div>
        ${model.note ? `<div class="mm-note">${esc(model.note)}</div>` : ''}
      </section>
      <div class="mm-sems">${semesterCard(1)}${semesterCard(2)}</div>
    </div>`;
  }

  const page = `<div class="icd-main mm-page">${dashboardHTML()}</div>`;
  if (!shell) root.innerHTML = `<div class="ic-app icd-app icd-content">${page}</div>`;
  else {
    const date = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    wrap.innerHTML = `<div class="ic-snap ia-frame icd-frame">
        <div class="ic-top icd-top">
          <a class="ic-brand icd-brand" href="#" aria-label="StudyStyle">${BRAND_SVG}<b>StudyStyle</b></a>
          <form class="ic-search icd-search" role="search" onsubmit="return false"><span class="mm-searchico">${APP_ICON(28)}</span>
            <input placeholder="Search a module, or type a command…  ( / )" disabled aria-label="Search modules and commands"></form>
          <span class="ic-date">${esc(date)}</span>
          <button type="button" class="icd-help-btn" aria-label="Rules and notes" title="Rules and notes">?</button>
          <button type="button" class="ic-avatar mm-profile" data-act="profile" aria-label="Profile and colour theme" aria-haspopup="true" aria-expanded="false" title="Colours"></button>
        </div>
        <div class="icd-body"><div class="ic-app icd-app icd-content">${page}</div></div>
      </div>`;
  }

  const panel = root.querySelector('.mm-panel');
  const live = document.createElement('div'); live.className = 'mm-live'; live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite');
  root.append(live);
  const say = (t) => { live.textContent = ''; setTimeout(() => { live.textContent = t; }, 30); };
  const reduced = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const $ = (sel, el = panel) => el?.querySelector(sel);
  const $$ = (sel, el = panel) => [...(el?.querySelectorAll(sel) ?? [])];
  const persist = () => { if (persistable) save(state, storage); };
  const setInert = (el, on) => { if (!el) return; el.toggleAttribute('inert', on); if (on) el.setAttribute('aria-hidden', 'true'); else el.removeAttribute('aria-hidden'); };
  const tenthsOf = (txt) => Math.round((parseFloat(String(txt)) || 0) * 10);

  requestAnimationFrame(() => requestAnimationFrame(() => root.querySelectorAll('.mm-rag').forEach((el) => el.classList.add('is-in'))));

  // ---------------- routes ----------------
  let mode = 'dash';             // dash | opening | pane | closing
  let route = { ...DASH };       // where we are (or are heading)
  let ctx = null, sheetOpen = null;
  const same = (a, b) => a.sem === b.sem && a.tab === b.tab;
  const parentOf = (r) => (!r.sem ? null : r.tab === 'overview' ? { ...DASH } : { sem: r.sem, tab: 'overview' });
  const parseRoute = (s) => { // 'dash' | 'sem:2' | 'mod:tf'
    if (s?.startsWith('sem:')) return { sem: Number(s.slice(4)), tab: 'overview' };
    if (s?.startsWith('mod:')) { const m = state.modules.find((x) => x.id === s.slice(4)); return m ? { sem: m.semester, tab: m.id } : { ...DASH }; }
    return { ...DASH };
  };
  const base = () => `${location.pathname}${location.search}`;
  const routeHash = (r) => (!r.sem ? base() : r.tab === 'overview' ? `${base()}#/semester/${r.sem}` : `${base()}#/module/${encodeURIComponent(r.tab)}`);
  const hashRoute = () => {
    const s = location.hash.match(/^#\/semester\/(\d+)/), m = location.hash.match(/^#\/module\/([^/?#]+)/);
    if (s && semModules(state, Number(s[1])).length) return { sem: Number(s[1]), tab: 'overview' };
    if (m) { const mod = state.modules.find((x) => x.id === decodeURIComponent(m[1])); if (mod) return { sem: mod.semester, tab: mod.id }; }
    return { ...DASH };
  };
  const nameOf = (r) => (!r.sem ? 'the dashboard' : r.tab === 'overview' ? `Semester ${r.sem}` : state.modules.find((m) => m.id === r.tab).name);

  // ---------------- top bar (one component for every level) ----------------
  const topEls = () => { const year = $('.mm-year'); return { year, yl: $('.mm-year-l', year), cap: $('.mm-cap-row', year), chip: $('.mm-chipslot', year), num: $('.mm-pct b', year), rag: $('.mm-rag', year), btn: $('.mm-year-btn', year), info: $('.mm-info', year) }; };
  function setNote(model) {
    const { year } = topEls(); let n = $('.mm-note', year);
    if (model.note) { if (!n) { n = document.createElement('div'); n.className = 'mm-note'; year.append(n); } n.textContent = model.note; } else n?.remove();
  }
  function renderTopBar(model) {
    const t = topEls(); t.yl.innerHTML = leftHTML(model); patchRag(t.rag, model.value, state.rules); setNote(model); closePop();
  }
  const fade = (el, swap) => { // old content out, swap, new content in
    const a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, easing: 'ease-out', fill: 'forwards' });
    a.onfinish = () => { swap(); el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 170, easing: 'ease-out' }); a.cancel(); };
  };
  function glide(el, fromT, toT, finalText, ms = 600) {
    const t0 = performance.now();
    const step = (now) => { const p = Math.min(1, (now - t0) / ms); el.textContent = p >= 1 ? finalText : fmtTenthsPct(Math.round(lerp(fromT, toT, e(p)))); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  /** Animated change of the top bar (tab changes, edits): number counts, lens glides, chip and breadcrumb cross-fade. */
  function setTopBar(model) {
    const t = topEls(), fromT = tenthsOf(t.num.textContent), toT = model.value == null ? null : M.tenthsDown(model.value);
    closePop();
    if (reduced()) { renderTopBar(model); return; }
    const sameCrumbs = t.cap.innerHTML === crumbsHTML(model, state);
    if (!sameCrumbs) fade(t.cap, () => { t.cap.innerHTML = crumbsHTML(model, state); });
    fade(t.chip, () => { t.chip.innerHTML = topChipHTML(model); });
    if (toT == null) t.num.textContent = pctText(model.value); else glide(t.num, fromT, toT, pctText(model.value));
    patchRag(t.rag, model.value, state.rules); setNote(model);
  }

  // colour theme menu (opens from the round profile button in the nav bar)
  let themePop = null;
  const themeOptions = () => THEMES.map((t) => `<button type="button" role="radio" class="mm-theme-opt" data-act="theme" data-theme="${t.id}" aria-checked="${t.id === theme}" tabindex="${t.id === theme ? 0 : -1}"><i class="mm-sw" data-mm-theme="${t.id}" aria-hidden="true"></i><span><b>${esc(t.name)}</b><small>${esc(t.vibe)}</small></span><svg class="mm-tick-ico" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10.5l4 4 8-9"/></svg></button>`).join('');
  function closeThemePop(focus = false) {
    if (!themePop) return; themePop.remove(); themePop = null;
    const b = root.querySelector('.mm-profile'); b?.setAttribute('aria-expanded', 'false'); if (focus) b?.focus({ preventScroll: true });
  }
  function toggleThemePop(btn) {
    if (themePop) { closeThemePop(); return; }
    closePop();
    themePop = document.createElement('div'); themePop.className = 'mm-theme-pop'; themePop.setAttribute('role', 'dialog'); themePop.setAttribute('aria-label', 'Colour theme');
    themePop.innerHTML = `<h3>Colour theme</h3><p>Pick a palette. The whole page, background included, follows it.</p><div role="radiogroup" aria-label="Colour theme">${themeOptions()}</div>`;
    btn.closest('.icd-top').append(themePop); btn.setAttribute('aria-expanded', 'true');
    if (!reduced()) themePop.animate([{ opacity: 0, transform: 'translateY(-6px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: EASE });
    $('.mm-theme-opt[aria-checked="true"]', themePop)?.focus({ preventScroll: true });
  }
  function applyTheme(id) {
    theme = id; document.documentElement.dataset.mmTheme = id; saveTheme(id); foilApi?.setFoilPalette(themeById(id).foil);
    if (themePop) $$('.mm-theme-opt', themePop).forEach((b) => { const on = b.dataset.theme === id; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
    say(`Colour theme: ${themeById(id).name}`);
  }

  // info popover
  let pop = null;
  function closePop() { if (!pop) return; pop.remove(); pop = null; const b = $('.mm-info'); b?.setAttribute('aria-expanded', 'false'); }
  function togglePop(btn) {
    if (pop) { closePop(); return; }
    const year = $('.mm-year'), model = topModel(state, route), yr = year.getBoundingClientRect(), br = btn.getBoundingClientRect();
    pop = document.createElement('div'); pop.className = 'mm-pop'; pop.setAttribute('role', 'status'); pop.textContent = model.info;
    pop.style.left = `${br.left - yr.left}px`; pop.style.top = `${br.bottom - yr.top + 6}px`;
    year.append(pop); btn.setAttribute('aria-expanded', 'true');
    pop.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: EASE });
  }

  // ---------------- layers: what can be reached while things move ----------------
  function layers(which) { // dash | moving | pane
    const t = topEls();
    setInert(t.btn, which !== 'dash');
    setInert(t.yl, which === 'moving');
    $$('.mm-sem').forEach((sem) => {
      const clicked = ctx && sem === ctx.semEl;
      setInert(sem, !!ctx && !clicked);
      setInert($('.mm-sem-head', sem), which !== 'dash');
      setInert($('.mm-mods', sem), which !== 'dash');
      setInert($('.mm-pane', sem), which !== 'pane');
    });
    setInert($('.mm-sems'), false);
  }

  // ---------------- opening and closing: one engine, directions come from the geometry ----------------
  function prepare(next, from) {
    const n = next.sem, semEl = $(`.mm-sem[data-sem="${n}"]`); if (!semEl) return null;
    const cardEl = next.tab !== 'overview' ? $(`.mm-mod[data-mod="${CSS.escape(next.tab)}"]`) : null;
    const sems = semEl.parentElement, kids = [...sems.children], left = kids[0] === semEl, otherEl = left ? kids[1] : kids[0];
    // exit direction of the removed panel: from the kept panel's centre to the removed panel's centre, snapped to the dominant axis
    const kr = semEl.getBoundingClientRect(), or = otherEl.getBoundingClientRect();
    const vx = (or.left + or.width / 2) - (kr.left + kr.width / 2), vy = (or.top + or.height / 2) - (kr.top + kr.height / 2);
    const dir = Math.abs(vx) >= Math.abs(vy) ? Math.sign(vx) || 1 : 1;
    const gap = parseFloat(getComputedStyle(sems).columnGap) || 10, W = (sems.getBoundingClientRect().width - gap) / 2;
    const sr = semEl.getBoundingClientRect(), pr = panel.getBoundingClientRect();
    const cs = getComputedStyle(semEl), bw = parseFloat(cs.borderLeftWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0;
    const cards = $$('.mm-mod', semEl).map((el) => { const r = el.getBoundingClientRect(); return { el, left0: r.left - sr.left - bw, top: r.top - sr.top - bt, w: r.width, h: r.height }; });
    $('.mm-mods', semEl).style.position = 'static'; // pinned cards position against the semester card
    cards.forEach((c) => Object.assign(c.el.style, { position: 'absolute', left: `${c.left0}px`, top: `${c.top}px`, width: `${c.w}px`, height: `${c.h}px`, margin: '0', flex: 'none' }));
    const pin = or.width - 28;
    otherEl.style.overflow = 'hidden';
    $$('.mm-sem-head, .mm-mods, .mm-add', otherEl).forEach((x) => { x.style.minWidth = `${pin}px`; });
    // the pane (tabs + view), laid out at its final width
    const title = $('.mm-sem-title', semEl), tr = title.getBoundingClientRect();
    const pane = document.createElement('div'); pane.className = 'mm-pane'; pane.setAttribute('inert', ''); pane.setAttribute('aria-hidden', 'true');
    // laid out at its final width, anchored to the side away from the panel that leaves, and clipped by the growing card
    const finalW = sems.getBoundingClientRect().width - 2 * bw - 28;
    pane.style.width = `${finalW}px`; pane.style[left ? 'left' : 'right'] = '14px'; pane.style[left ? 'right' : 'left'] = 'auto';
    semEl.style.overflow = 'hidden';
    pane.innerHTML = paneHTML(state, n, next.tab); semEl.append(pane); semEl.classList.add('has-pane'); semEl.classList.toggle('is-module', next.tab !== 'overview');
    pane.style.top = `${tr.top + tr.height / 2 - sr.top - bt - 13}px`; fitView($('.mm-view', pane));
    const t = topEls();
    return { next, semEl, otherEl, sems, left, dir, W, gap, cards, cardEl, pane, year: t.year, openTab: next.tab,
      fromM: topModel(state, DASH), toM: topModel(state, next), swapped: false,
      otherParts: $$('.mm-sem-head, .mm-mod, .mm-add', otherEl) };
  }

  function topbarFrame(t) {
    const c = ctx, tb = topEls(), swap = t >= 450;
    if (swap !== c.swapped) {
      const m = swap ? c.toM : c.fromM;
      tb.cap.innerHTML = crumbsHTML(m, state); tb.chip.innerHTML = topChipHTML(m); setNote(m);
      tb.rag.setAttribute('aria-label', classAria(m.value, state.rules));
      c.swapped = swap;
    }
    const dip = String(Math.abs(1 - 2 * prog(t, 250, 400)));
    tb.cap.style.opacity = dip; tb.chip.style.opacity = dip; if (tb.info) tb.info.style.opacity = dip;
    const note = $('.mm-note', tb.year); if (note) note.style.opacity = dip;
    if (tb.btn) tb.btn.style.opacity = String(1 - prog(t, 250, 300));
    const fv = c.fromM.value, tv = c.toM.value;
    if (fv != null && tv != null) { // the number is the same element before and after: it only counts
      const p = prog(t, 200, 600);
      tb.num.textContent = p >= 1 ? pctText(tv) : p <= 0 ? pctText(fv) : fmtTenthsPct(Math.round(lerp(M.tenthsDown(fv), M.tenthsDown(tv), e(p))));
    }
    tb.rag.classList.add('drive');
    tb.rag.style.setProperty('--p', lerp(markerPos(fv), markerPos(tv), e(prog(t, 250, 500))).toFixed(4));
  }

  function apply(t) {
    const c = ctx; if (!c) return;
    const { W, gap, dir } = c, pe = e(prog(t, 0, 450));
    // the kept panel grows into the freed space, towards the removed panel; the removed one slides out to its own side
    const grow = pe >= 0.9999 ? '1fr' : `${(W + pe * (W + gap)).toFixed(2)}px`, shrink = pe >= 0.9999 ? '0px' : `${(W * (1 - pe)).toFixed(2)}px`;
    c.sems.style.gridTemplateColumns = c.left ? `${grow} ${shrink}` : `${shrink} ${grow}`;
    c.sems.style.columnGap = `${(gap * (1 - pe)).toFixed(2)}px`;
    c.otherEl.style.opacity = String(1 - prog(t, 0, 380));
    c.otherEl.style.transform = `translateX(${(dir * 0.12 * W * pe).toFixed(2)}px)`;
    c.otherParts.forEach((el, i) => { el.style.opacity = String(1 - prog(t, i * 30, 350)); el.style.transform = `translateX(${(dir * 10 * prog(t, i * 30, 350)).toFixed(2)}px)`; });
    const hb = $('.mm-sem-head .mm-btn', c.semEl); if (hb) hb.style.opacity = String(1 - prog(t, 0, 300));
    // module cards of the kept semester fold away: those above the pressed card upwards, those below downwards
    const idx = c.cards.findIndex((x) => x.el === c.cardEl);
    c.cards.forEach((x, j) => {
      x.el.style.left = `${(x.left0 + (c.left ? 0 : pe * (W + gap))).toFixed(2)}px`;
      if (x.el === c.cardEl) { x.el.style.opacity = String(1 - prog(t, 120, 250)); return; }
      const q = prog(t, 100 + Math.abs(j - (idx < 0 ? 0 : idx)) * 40, 300), up = idx >= 0 && j < idx ? -1 : 1;
      x.el.style.opacity = String(1 - q); x.el.style.transform = `translateY(${(up * 10 * q).toFixed(2)}px)`;
    });
    topbarFrame(t);
    // pane content rises in, staggered
    const tw = $('.mm-tabswrap', c.pane), tp = e(prog(t, 150, 300));
    if (tw) { tw.style.opacity = String(tp); tw.style.transform = `translateY(${(16 * (1 - tp)).toFixed(2)}px)`; }
    $$('.mm-item', c.pane).forEach((el, i) => { const q = e(prog(t, 200 + Math.min(i, 8) * 30, 320)); el.style.opacity = String(q); el.style.transform = `translateY(${(16 * (1 - q)).toFixed(2)}px)`; });
  }

  const tl = createTimeline({ total: T_OPEN, backTotal: T_BACK, apply, onSettled: (t) => settled(t) });

  function clearInline() {
    const c = ctx;
    c.sems.style.gridTemplateColumns = ''; c.sems.style.columnGap = '';
    c.otherEl.style.cssText = ''; c.otherParts.forEach((el) => { el.style.opacity = ''; el.style.transform = ''; });
    $$('.mm-sem-head, .mm-mods, .mm-add', c.otherEl).forEach((x) => { x.style.minWidth = ''; });
    $$('.mm-btn', $('.mm-sem-head', c.semEl)).forEach((b) => { b.style.opacity = ''; });
    $('.mm-mods', c.semEl).style.position = '';
    c.cards.forEach((x) => { x.el.style.cssText = ''; x.el.classList.remove('mm-pressed'); });
    c.pane.remove(); c.semEl.style.overflow = ''; c.semEl.classList.remove('has-pane', 'is-module');
  }

  function settled(t) {
    const tb = topEls();
    tb.rag.classList.remove('drive');
    if (t >= T_OPEN) {
      mode = 'pane'; layers('pane');
      Object.assign(ctx.pane.style, { width: '', left: '14px', right: '14px' }); fitView($('.mm-view', ctx.pane));
      renderTopBar(topModel(state, route));
      topEls().cap.style.opacity = ''; topEls().chip.style.opacity = ''; $('.mm-note')?.style && ($('.mm-note').style.opacity = '');
      const tw = $('.mm-tabswrap', ctx.pane); if (tw) { tw.style.opacity = ''; tw.style.transform = ''; }
      $$('.mm-item', ctx.pane).forEach((el) => { el.style.opacity = ''; el.style.transform = ''; });
      topEls().yl.querySelector('.mm-crumb.cur')?.focus({ preventScroll: true });
    } else {
      const focusSel = ctx.focusSel, hadCard = ctx.focusCard;
      clearInline(); ctx = null; mode = 'dash'; layers('dash'); sheetOpen = null; 
      tb.btn && (tb.btn.style.opacity = '');
      refreshDashboard();
      (hadCard ? $(`.mm-mod[data-mod="${CSS.escape(hadCard)}"]`) : $(focusSel))?.focus({ preventScroll: true });
    }
  }
  const fadeIn = () => panel.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: reduced() ? 150 : 200, easing: 'ease-out' });

  function open(next, { from = null, instant = false, paused = false } = {}) {
    const c = prepare(next, from); if (!c) return false;
    ctx = c; route = next;
    if (from?.classList?.contains('mm-mod')) { c.focusCard = from.dataset.mod; } else if (next.tab !== 'overview') c.focusSel = `.mm-mod[data-mod="${CSS.escape(next.tab)}"] .mm-btn`; else c.focusSel = `.mm-sem[data-sem="${next.sem}"] .mm-sem-head .mm-btn`;
    if (c.cardEl) c.cardEl.classList.add('mm-pressed');
    say(`Opened ${nameOf(next)}`);
    if (instant || reduced()) { tl.set(T_OPEN); settled(T_OPEN); fadeIn(); return true; }
    mode = 'opening'; layers('moving'); apply(0); if (!paused) tl.play(1);
    return true;
  }
  function close() {
    if (sheetOpen) closeSheet(); closePop();
    const cur = route; route = { ...DASH };
    ctx.fromM = topModel(state, DASH); ctx.toM = topModel(state, cur);
    say('Back to the dashboard');
    if (reduced()) { tl.set(0); settled(0); fadeIn(); return; }
    mode = 'closing'; layers('moving'); tl.play(-1);
  }

  /** Move to any route. The direction of every move comes from the layout, not from the case. */
  function go(next, { push = true, from = null, instant = false } = {}) {
    if (same(next, route)) return;
    if (mode === 'opening' || mode === 'closing') {
      if (!next.sem && mode === 'opening') { if (push && routing) history.pushState(null, '', routeHash(next)); close(); }
      return;
    }
    const prev = route;
    if (push && routing) history.pushState({ mm: 1 }, '', routeHash(next));
    if (mode === 'dash' && next.sem) open(next, { from, instant });
    else if (mode === 'pane' && !next.sem) close();
    else if (mode === 'pane' && next.sem === prev.sem) switchTab(prev, next, { from });
    else if (mode === 'pane') { route = { ...DASH }; tl.set(0); settled(0); open(next, { instant: true }); }
  }

  // ---------------- tabs ----------------
  function switchTab(prev, next, { from = null } = {}) {
    if (sheetOpen) closeSheet();
    const ids = tabList(state, next.sem).map((t) => t.id), dir = Math.sign(ids.indexOf(next.tab) - ids.indexOf(prev.tab)) || 1;
    route = next;
    const pane = ctx.pane, views = $('.mm-views', pane), old = $('.mm-view', views);
    const tmp = document.createElement('div'); tmp.innerHTML = viewHTML(state, next.sem, next.tab); const nv = tmp.firstElementChild;
    views.append(nv); fitView(nv);
    ctx.semEl.classList.toggle('is-module', next.tab !== 'overview'); $('.mm-phead', pane).hidden = next.tab !== 'overview';
    if (reduced()) { old.remove(); } else {
      old.setAttribute('inert', ''); old.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-dir * 48}px)` }], { duration: 220, easing: EASE, fill: 'forwards' }).onfinish = () => old.remove();
      nv.animate([{ opacity: 0, transform: `translateX(${dir * 48}px)` }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 90, easing: EASE, fill: 'backwards' });
    }
    setTopBar(topModel(state, next));
    say(`Opened ${nameOf(next)}`);
  }

  /** Things that depend on measured widths (none today: the layout is plain CSS); kept as the one hook for the pane's views. */
  function fitView() {}
  // ---------------- feedback note (stored on the module, kept with the rest of the data) ----------------
  function openNote() {
    const area = $('.mm-note-area'); if (!area || mode !== 'pane' || route.tab === 'overview') return;
    const m = curModule();
    area.innerHTML = `<form class="mm-note-form"><label class="mm-sr" for="mm-note-t">Feedback note</label><textarea id="mm-note-t" rows="4" maxlength="600" placeholder="What did your marker say?">${esc(m.note ?? '')}</textarea><div class="mm-note-btns"><button type="button" class="mm-linkbtn" data-act="note-cancel">Cancel</button><button type="submit" class="mm-nextbtn">Save note</button></div></form>`;
    const f = $('.mm-note-form', area), t = f.elements[0] ?? f.querySelector('textarea');
    f.addEventListener('submit', (ev) => { ev.preventDefault(); const v = f.querySelector('textarea').value.trim(); if (v) m.note = v; else delete m.note; persist(); closeNote(true); });
    f.querySelector('textarea').focus({ preventScroll: true });
  }
  function closeNote(focus) {
    const area = $('.mm-note-area'); if (!area) return;
    area.innerHTML = notesBlock(curModule()); if (focus) $('[data-act="note"]', area)?.focus({ preventScroll: true });
  }

  // ---------------- keeping everything in step with edits (in place: no re-mount, the foil never restarts) ----------------
  function refreshDashboard() {
    $$('.mm-sem[data-sem]').forEach((s) => { const h = $('.mm-sem-title', s); if (h) h.innerHTML = semTitle(Number(s.dataset.sem)); });
    state.modules.forEach((m) => {
      const el = $(`.mm-mod[data-mod="${CSS.escape(m.id)}"]`); if (!el) return;
      el.innerHTML = moduleInner(m);
    });
    if (mode === 'dash') renderTopBar(topModel(state, DASH));
  }
  function refreshPane() {
    const c = ctx, view = $('.mm-view', c.pane); if (!view) return;
        const tmp = document.createElement('div'); tmp.innerHTML = viewHTML(state, route.sem, route.tab);
    view.innerHTML = tmp.firstElementChild.innerHTML; fitView(view);
    $$('.mm-item', view).forEach((el) => { el.style.opacity = ''; el.style.transform = ''; });
    setTopBar(topModel(state, route));
    $$('.mm-sem[data-sem]').forEach((s) => { const h = $('.mm-sem-title', s); if (h) h.innerHTML = semTitle(Number(s.dataset.sem)); });
  }

  // ---------------- edit / add sheet ----------------
  const curModule = () => state.modules.find((m) => m.id === route.tab);
  function readSheet(form) {
    const v = (n) => form.elements[n].value.trim();
    return { name: v('name'), weight: v('weight'), date: v('date'), mark: v('mark'), others: $$('[data-other]', form).map((i) => ({ i: Number(i.dataset.other), weight: i.value.trim() })) };
  }
  function validateSheet(form, show) {
    const f = readSheet(form), res = checkAssessment({ name: f.name, weight: f.weight, mark: f.mark }, f.others);
    const tot = $('.mm-sheet-total', form), diff = +(res.total - 100).toFixed(2);
    tot.classList.toggle('bad', !!res.weights);
    tot.textContent = res.weights ? `${res.weights} (${Math.abs(diff)}% ${diff < 0 ? 'short' : 'over'}). Change this weighting or another one.` : 'Weightings add up to 100%';
    if (show) for (const n of ['name', 'weight', 'mark']) {
      const inp = form.elements[n], lab = inp.closest('.mm-fld'); $('.mm-ferr', lab)?.remove();
      if (res.errors[n]) { inp.setAttribute('aria-invalid', 'true'); const s = document.createElement('span'); s.className = 'mm-ferr'; s.textContent = res.errors[n]; lab.append(s); } else inp.removeAttribute('aria-invalid');
    }
    return { f, res };
  }
  function openSheet(index, chip) {
    if (!ctx || mode !== 'pane' || sheetOpen || route.tab === 'overview') return;
    closePop();
    const m = curModule(), a = index == null ? null : m.assessments[index];
    const layer = document.createElement('div'); layer.className = 'mm-sheet-layer'; layer.innerHTML = sheetHTML(m, a, index); panel.append(layer);
    sheetOpen = { layer, chip, index };
    setInert(ctx.pane, true); setInert(topEls().yl, true);
    const form = $('.mm-sheet', layer);
    if (!reduced()) {
      const cr = chip.getBoundingClientRect(), sr = form.getBoundingClientRect();
      form.style.transformOrigin = `${cr.left + cr.width / 2 - sr.left}px ${cr.top + cr.height / 2 - sr.top}px`;
      form.animate([{ opacity: 0, transform: 'translateY(14px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 250, easing: EASE });
      $('.mm-sheet-scrim', layer).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250 });
    }
    validateSheet(form, false);
    form.addEventListener('input', () => validateSheet(form, false));
    form.addEventListener('submit', (ev) => { ev.preventDefault(); submitSheet(form); });
    form.elements[index == null ? 'name' : 'weight'].focus({ preventScroll: true });
  }
  function closeSheet() {
    if (!sheetOpen) return;
    const { layer, chip, index } = sheetOpen; sheetOpen = null; layer.remove();
    if (ctx) { setInert(ctx.pane, false); setInert(topEls().yl, false); }
    (index == null ? $('[data-act="add-assessment"]') : $(`.mm-table .mm-edit[data-i="${index}"]`) || chip)?.focus?.({ preventScroll: true });
  }
  function submitSheet(form) {
    const { f, res } = validateSheet(form, true);
    if (!res.ok) { ($('[aria-invalid="true"]', form) || $('[data-other]', form) || form.elements.weight).focus(); return; }
    const m = curModule();
    const rec = { name: f.name, weight: Number(f.weight), mark: f.mark === '' ? null : Number(f.mark), date: f.date };
    if (sheetOpen.index == null) m.assessments.push(rec); else Object.assign(m.assessments[sheetOpen.index], rec);
    f.others.forEach(({ i, weight }) => { m.assessments[i].weight = Number(weight); });
    persist(); closeSheet();
    refreshPane(); refreshDashboard();
  }

  function toast(text) {
    $('.mm-toast')?.remove();
    const t = document.createElement('div'); t.className = 'mm-toast'; t.setAttribute('role', 'status'); t.textContent = text; panel.append(t);
    setTimeout(() => t.remove(), 2700);
  }

  // ---------------- events ----------------
  const moduleRoute = (id) => parseRoute(`mod:${id}`);
  root.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]'), card = ev.target.closest('.mm-mod');
    if (pop && !ev.target.closest('.mm-pop, .mm-info')) closePop();
    if (themePop && !ev.target.closest('.mm-theme-pop, .mm-profile')) closeThemePop();
    if (!el) { if (card && mode === 'dash') go(moduleRoute(card.dataset.mod), { from: card }); return; }
    const act = el.dataset.act;
    if (act === 'view-module') go(moduleRoute(el.dataset.id), { from: el });
    else if (act === 'view-semester') go({ sem: Number(el.dataset.id), tab: 'overview' }, { from: el });
    else if (act === 'crumb') go(parseRoute(el.dataset.route));
    else if (act === 'open-module') go(moduleRoute(el.dataset.mod), { from: el });
    else if (act === 'next-module') go(moduleRoute(el.dataset.mod), { from: el });
    else if (act === 'note') openNote();
    else if (act === 'note-cancel') closeNote(true);
    else if (act === 'open-file') toast(el.dataset.ref ? `Opening ${el.dataset.ref}` : 'Attaching files is coming soon');
    else if (act === 'edit') openSheet(Number(el.dataset.i), el);
    else if (act === 'add-assessment') openSheet(null, el);
    else if (act === 'begin') toast('Focus Room is coming soon');
    else if (act === 'info') togglePop(el);
    else if (act === 'profile') toggleThemePop(el);
    else if (act === 'theme') applyTheme(el.dataset.theme);
    else if (act === 'sheet-cancel') closeSheet();
    root.dispatchEvent(new CustomEvent('mm:action', { bubbles: true, detail: { act, id: el.dataset.id || el.dataset.mod || null } }));
  });
  root.addEventListener('keydown', (ev) => {
    const card = ev.target.closest?.('.mm-mod');
    if (card && ev.target === card && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); go(moduleRoute(card.dataset.mod), { from: card }); return; }
    const opt = ev.target.closest?.('.mm-theme-opt');
    if (opt && ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(ev.key)) {
      ev.preventDefault();
      const all = [...opt.parentElement.querySelectorAll('.mm-theme-opt')], i = all.indexOf(opt), j = (i + (ev.key === 'ArrowDown' || ev.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length;
      all[j].focus(); applyTheme(all[j].dataset.theme); return;
    }
  });
  const onPop = () => go(hashRoute(), { push: false });
  const onKey = (ev) => {
    if (ev.key !== 'Escape') return;
    if (ev.target.closest?.('.mm-note-form')) { closeNote(true); ev.preventDefault(); return; }
    if (themePop) { closeThemePop(true); ev.preventDefault(); return; }
    if (sheetOpen) { closeSheet(); ev.preventDefault(); return; }
    if (pop) { closePop(); ev.preventDefault(); return; }
    const up = mode === 'opening' ? { ...DASH } : parentOf(route); if (up) { ev.preventDefault(); go(up); }
  };
  const onResize = () => { if (ctx?.pane) fitView($('.mm-view', ctx.pane)); };
  if (routing) addEventListener('popstate', onPop);
  addEventListener('keydown', onKey); addEventListener('resize', onResize);
  if (routing && hashRoute().sem) requestAnimationFrame(() => go(hashRoute(), { push: false, instant: true }));

  return {
    unmount() { tl.stop(); removeEventListener('popstate', onPop); removeEventListener('keydown', onKey); removeEventListener('resize', onResize); stopFoil(); root.innerHTML = ''; },
    getState: () => state,
    // test hooks: drive the timeline by hand
    _tl: tl, _mode: () => mode, _route: () => ({ ...route }),
    _open: (spec, paused) => open(parseRoute(spec), { paused }), _go: (spec) => go(parseRoute(spec)),
  };
}
