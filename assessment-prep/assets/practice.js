/* Practice and timed tests for all four types, driven by the real engine (assets/engine.js, built from ../../src and ../../bank).
   Question choice, scoring, pace, spaced repeat and storage all come from the engine.
   This file only draws the preview screens. Loaded before app.js; it uses app.js helpers ($, $$, ic, mmss, NAMES, T, tcls) at call time. */
const PrepRun = (() => {
  const E = window.PrepEngine;
  if (!E) return null;

  // Design preview only. The real bank is frozen with reviewed:false until each question is approved with `npm run review`,
  // and the real app serves reviewed questions only. This preview serves the frozen bank so the screens can be judged.
  // Set to false to behave exactly like the real app (it will then find no questions until some are approved).
  const PREVIEW_INCLUDE_UNREVIEWED = true;
  const BANKS = {};
  Object.keys(E.banks).forEach((t) => { BANKS[t] = E.banks[t].map((q) => (PREVIEW_INCLUDE_UNREVIEWED ? { ...q, reviewed: true } : q)); });

  const L = 'ABCDE';
  const isML = (q) => q.format === 'most-least';
  const emptyAns = (q) => (isML(q) ? { m: null, l: null } : null);
  const answered = (k) => { const a = S.answers[k], q = S.questions[k]; return isML(q) ? a.m !== null && a.l !== null : a !== null; };
  const mlPoints = (q, a) => (a.m === q.mostIndex ? 1 : 0) + (a.l === q.leastIndex ? 1 : 0);
  const skillName = (q) => (isML(q) ? q.skill.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) : E.skillLabel(q.skill));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const rng = () => E.makeRng((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
  const st = E.store;
  const D = {
    seen: () => st.read('seen', {}, E.isObj),
    markSeen: (ids) => { const s = D.seen(), now = Date.now(); ids.forEach((id) => { s[id] = now; }); st.write('seen', s); },
    attempts: () => st.read('attempts', [], Array.isArray),
    addAttempts: (a) => st.write('attempts', [...D.attempts(), ...a].slice(-2000)),
    srs: () => st.read('srs', {}, E.isObj),
    setSrs: (v) => st.write('srs', v),
  };

  let S = null;   // the current session

  function start(type, mode) {
    const timed = mode === 'test', bank = BANKS[type] || [];
    const due = E.dueIds(D.srs()).filter((id) => bank.some((q) => q.id === id));
    const count = bank.length && isML(bank[0]) ? bank.length : timed ? E.config.defaultTimedLength : E.config.practiceSessionLength;
    const { questions } = E.selectQuestions(bank, { count, seen: D.seen(), due: timed ? [] : due, rng: rng() });
    const now = Date.now();
    S = { type, mode, timed, label: timed ? 'Timed test' : 'Practice', questions, i: 0, answers: questions.map(emptyAns), flags: questions.map(() => false),
      spent: questions.map(() => 0), revealed: questions.map(() => false), startedAt: now, shownAt: now, done: false,
      limit: timed ? questions.reduce((a, q) => a + q.targetSeconds, 0) : 0 };
    S.endsAt = S.startedAt + S.limit * 1000;
    D.markSeen(questions.map((q) => q.id));
    return S;
  }

  // ---- time on a question ----
  const now = () => Date.now();
  function leave() { if (!S || S.done || S.revealed[S.i]) return; S.spent[S.i] += (now() - S.shownAt) / 1000; S.shownAt = now(); }
  function enter(k) { S.i = k; S.shownAt = now(); }
  const timeOn = (k) => S.spent[k] + (k === S.i && !S.revealed[k] && !S.done ? (now() - S.shownAt) / 1000 : 0);

  function record(k) {
    const q = S.questions[k], chosen = S.answers[k];
    if (isML(q)) {
      const full = mlPoints(q, chosen) === 2, flaw = chosen.m !== null && chosen.m !== q.mostIndex ? q.options[chosen.m].flaw : null;
      D.addAttempts([{ id: q.id, skill: q.skill, type: q.type, correct: full, seconds: Math.round(S.spent[k]), target: q.targetSeconds, mistake: flaw, mode: S.mode, at: now() }]);
      D.setSrs(E.recordOutcome(D.srs(), q.id, full)); return;
    }
    const correct = chosen === q.answerIndex;
    D.addAttempts([{ id: q.id, skill: q.skill, type: q.type, correct, seconds: Math.round(S.spent[k]), target: q.targetSeconds,
      mistake: !correct && chosen !== null ? q.options[chosen].mistake : null, mode: S.mode, at: now() }]);
    D.setSrs(E.recordOutcome(D.srs(), q.id, correct));
  }

  const fgHtml = (f, id, cls = '') => `<div class="fg ${cls}">${E.figureSvg(f, id)}</div>`;
  const matrixHtml = (q) => `<div class="matrix">${q.data.sequence.map((f, k) => fgHtml(f, `m${S.i}_${k}`)).join('')}<div class="fg q" aria-label="Missing figure">?</div></div>`;
  const seqHtml = (q) => q.data.layout === 'matrix' ? matrixHtml(q) : `<div class="seqrow">${q.data.sequence.map((f, k) => `${fgHtml(f, `s${S.i}_${k}`)}<span class="arr" aria-hidden="true">›</span>`).join('')}<div class="fg q" aria-label="Missing figure">?</div></div>`;
  const leftHtml = (q) => {
    if (q.type === 'verbal') return `<div class="pane"><h3>Passage</h3><p class="passage">${esc(q.data.passage)}</p></div>`;
    if (isML(q)) return '';
    if (q.type === 'situational') return `<div class="pane"><h3>Scenario</h3><p class="scen">${esc(q.data.scenario)}</p></div>`;
    if (q.type === 'logical') return `<div class="pane"><h3>${q.data.layout === 'matrix' ? 'Matrix' : 'Sequence'}</h3>${seqHtml(q)}<p class="small muted" style="margin:14px 0 0">${q.data.layout === 'matrix' ? 'The same rules apply along the rows and down the columns. Find them, then choose the figure that fills the empty cell.' : 'Each figure follows the same rules. Find the rules, then choose the figure that comes next.'}</p></div>`;
    return q.data && q.data.table ? `<div class="pane"><h3>Reference data</h3>${tableHtml(q)}</div>` : '';
  };
  const stemLabel = (q) => (q.type === 'verbal' ? '<p class="qlabel">Statement: is it True, False or Cannot say?</p>' : '');
  const optsML = (q) => {
    const a = S.answers[S.i], shown = S.revealed[S.i], locked = !S.timed && shown;
    return q.options.map((o, k) => {
      let c = 'mlopt'; if (locked) { if (k === q.mostIndex || k === q.leastIndex) c += ' key'; }
      const pill = (r, label) => `<button class="mlpill ${r}${a[r] === k ? ' on' : ''}${locked && ((r === 'm' && k === q.mostIndex) || (r === 'l' && k === q.leastIndex)) ? ' right' : ''}" data-ml="${r}" data-o="${k}"${locked ? ' disabled' : ''}>${label}</button>`;
      return `<div class="${c}"><span class="k">${L[k]}</span><span class="mt">${esc(o.text)}</span><span class="pills">${pill('m', 'Most')}${pill('l', 'Least')}</span></div>`;
    }).join('') + `<p class="mlhelp">Mark one option Most effective and one Least effective. The same option cannot be both.</p><p class="mlhelp">${answered(S.i) ? 'Both marked.' : 'Not answered yet. Pick a most and a least.'}</p>`;
  };
  const optsHtml = (q) => {
    if (isML(q)) return optsML(q);
    const timed = S.timed, shown = S.revealed[S.i];
    const one = (o, k) => {
      let c = 'opt' + (q.type === 'situational' ? ' long' : '');
      if (S.answers[S.i] === k) c += ' sel';
      if (!timed && shown) { if (k === q.answerIndex) c += ' right'; else if (S.answers[S.i] === k) c += ' wrong'; }
      const body = q.type === 'logical' ? `${fgHtml(o.figure, `o${S.i}_${k}`)}<span class="ft">${esc(o.text)}</span>` : `<span>${esc(o.text)}</span>`;
      return `<button class="${c}" data-o="${k}"${!timed && shown ? ' disabled' : ''}><span class="k">${L[k]}</span>${body}</button>`;
    };
    const all = q.options.map(one).join('');
    return q.type === 'logical' ? `<div class="figopts">${all}</div>` : all;
  };

  const tableHtml = (q) => (q.data && q.data.table
    ? `<table class="data"><thead><tr>${q.data.table.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${q.data.table.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '');

  function feedbackML(k) {
    const q = S.questions[k], a = S.answers[k], pts = mlPoints(q, a), t = E.timeAgainstTarget(S.spent[k], q.targetSeconds);
    const order = [...q.options.keys()].sort((x, y) => q.options[x].rank - q.options[y].rank);
    const flaw = a.m !== q.mostIndex ? q.options[a.m].flaw : null;
    return `<div class="fbx"><b class="${pts === 2 ? 'ok' : 'bad'}">${pts} of 2 marks</b> · Most ${a.m === q.mostIndex ? 'correct' : 'was ' + L[q.mostIndex]} · Least ${a.l === q.leastIndex ? 'correct' : 'was ' + L[q.leastIndex]} · ${esc(E.vsTarget(t.seconds, t.target))}
      <p><b>Ranking, best to worst.</b> ${order.map((i) => L[i]).join(' › ')}</p>${order.map((i) => `<p class="small"><b>${L[i]}${i === a.m ? ' (your Most)' : ''}${i === a.l ? ' (your Least)' : ''}.</b> ${esc(q.options[i].why)}</p>`).join('')}
      <p><b>Principle.</b> ${esc(q.principle)}</p>${q.tieBreaker ? `<p><b>What separates the top two.</b> ${esc(q.tieBreaker)}</p>` : ''}
      ${flaw ? `<p class="muted small">Your Most choice was a “${esc(flaw.replace(/-/g, ' '))}” response.</p>` : ''}</div>`;
  }
  function feedbackHtml(k) {
    if (isML(S.questions[k])) return feedbackML(k);
    const q = S.questions[k], chosen = S.answers[k], ok = chosen === q.answerIndex, t = E.timeAgainstTarget(S.spent[k], q.targetSeconds);
    const mistake = !ok && chosen !== null ? q.options[chosen].mistake : null;
    return `<div class="fbx"><b class="${ok ? 'ok' : 'bad'}">${ok ? 'Correct' : 'Not quite'}</b> · ${esc(E.vsTarget(t.seconds, t.target))}${t.status === 'within' ? ', within target' : ', over target'}
      <p><b>Method.</b> ${esc(q.explanation.method)}</p><p><b>Quick check.</b> ${esc(q.explanation.quickCheck)}</p><p><b>Trap.</b> ${esc(q.explanation.trap)}</p>
      ${mistake ? `<p class="muted small">You picked the “${esc(E.mistakeLabel(mistake))}” trap.</p>` : ''}</div>`;
  }

  function timerHtml() {
    const q = S.questions[S.i];
    if (S.timed) { const left = Math.max(0, Math.round((S.endsAt - now()) / 1000)); return { v: mmss(left), of: 'of ' + mmss(S.limit), cls: tcls2(left, S.limit) }; }
    const sec = Math.round(timeOn(S.i));
    return { v: mmss(sec), of: 'of ' + mmss(q.targetSeconds) + ' target', cls: sec <= q.targetSeconds ? 'ok' : sec <= q.targetSeconds * 1.5 ? 'warn' : 'bad' };
  }
  const tcls2 = (left, total) => (left / total > 0.5 ? 'ok' : left / total > 0.2 ? 'warn' : 'bad');

  function render() {
    clearInterval(T.iv);
    if (!S) return;
    if (!S.questions.length) {
      $('#root').innerHTML = `<div class="frame"><div class="test"><div class="tbody" style="grid-template-columns:1fr"><div class="pane"><h3>No questions to practise yet</h3><p>This bank has no reviewed questions. Approve some with <code>npm run review -- --type ${S.type}</code>.</p><a class="btn sm" href="#/practice/employers">Back to practice</a></div></div></div></div>`;
      return;
    }
    const q = S.questions[S.i], N = S.questions.length, shown = S.revealed[S.i], timed = S.timed;
    const left = leftHtml(q), hasTable = !!left;
    const qnav = `<div class="qnav">${S.questions.map((_, k) => `<button class="${k === S.i ? 'cur' : answered(k) ? 'done' : ''} ${S.flags[k] ? 'fl' : ''}" data-q="${k}" aria-label="Question ${k + 1}${S.flags[k] ? ', flagged' : ''}"${timed ? '' : ' disabled'}>${k + 1}</button>`).join('')}</div>`;
    const tm = timerHtml();
    const right = `<div class="pane"><div class="qmeta"><span class="chip blue">Target ${q.targetSeconds} s</span><span>${esc(skillName(q))}</span>${isML(q) ? `<span class="chip ${q.difficulty === 'hard' ? 'red' : q.difficulty === 'medium' ? 'amber' : ''}">${q.difficulty}</span><span class="muted small">Most / least effective</span>` : ''}</div>${isML(q) ? `<p class="scenbox">${esc(q.stem)}</p>` : ''}${stemLabel(q)}<p class="qtext">${esc(isML(q) ? q.question : q.stem)}</p>${optsHtml(q)}<div id="fb">${!timed && shown ? feedbackHtml(S.i) : ''}</div></div>`;
    const last = S.i === N - 1;
    const nextLabel = timed ? (last ? 'Finish test' : 'Next question') : (last ? 'See results' : 'Next question');
    const nextDisabled = !timed && !shown;
    $('#root').innerHTML = `<div class="frame"><div class="test"><div class="thead"><div><div class="t">${NAMES[S.type]} ${timed ? 'timed test' : 'practice'}<small>Practice in the common format, not real test questions</small></div></div><span class="sp"></span>
      <span class="mode m-${timed ? 'test' : 'practice'}">${timed ? 'Test mode' : 'Practice mode'}</span><div class="timer ${tm.cls}" id="tm">${ic('clock')}<span id="tv">${tm.v}</span><small id="tof">${tm.of}</small></div>
      <button class="ib" id="me" aria-label="Account menu">${ic('menu')}</button><div class="menu" id="menu"><a href="#/practice/employers">Pause and exit</a><button class="danger" id="end">End session and see results</button></div></div>
      <div class="tbody ${hasTable ? 'split' : ''}" style="${hasTable ? '' : 'grid-template-columns:1fr'}">${left}${right}</div>
      <div class="tfoot"><div style="font-size:13px;color:var(--ink-2);white-space:nowrap">Question <b>${S.i + 1}</b> of ${N}</div>${qnav}${timed ? `<button class="btn alt sm" id="fl">${S.flags[S.i] ? 'Remove flag' : 'Flag for later'}</button>` : ''}<button class="btn sm" id="nx"${nextDisabled ? ' disabled style="opacity:.45;pointer-events:none"' : ''}>${nextLabel}</button></div></div></div>`;
    bindRun();
  }

  function bindRun() {
    $('#me').onclick = (e) => { e.stopPropagation(); $('#menu').classList.toggle('open'); };
    document.onclick = () => $('#menu') && $('#menu').classList.remove('open');
    $('#end').onclick = () => finish();
    $$('[data-ml]').forEach((b) => (b.onclick = () => pickML(b.dataset.ml, +b.dataset.o)));
    $$('[data-o]:not([data-ml])').forEach((b) => (b.onclick = () => pick(+b.dataset.o)));
    $$('[data-q]').forEach((b) => (b.onclick = () => { if (!S.timed) return; leave(); enter(+b.dataset.q); render(); }));
    const fl = $('#fl'); if (fl) fl.onclick = () => { S.flags[S.i] = !S.flags[S.i]; render(); };
    $('#nx').onclick = next;
    T.iv = setInterval(tick, 1000);
  }

  function pickML(role, k) {
    if (S.done) return;
    const a = S.answers[S.i], other = role === 'm' ? 'l' : 'm';
    if (!S.timed && S.revealed[S.i]) return;
    a[role] = a[role] === k ? null : k;
    if (a[other] === k) a[other] = null;
    if (!S.timed && answered(S.i)) { leave(); S.revealed[S.i] = true; record(S.i); }
    render();
  }
  function pick(k) {
    if (S.done) return;
    if (!S.timed) {
      if (S.revealed[S.i]) return;
      leave(); S.answers[S.i] = k; S.revealed[S.i] = true; record(S.i);
    } else S.answers[S.i] = k;
    render();
  }
  function next() {
    const last = S.i === S.questions.length - 1;
    if (S.timed) { if (last) return finish(); leave(); enter(S.i + 1); render(); return; }
    if (!S.revealed[S.i]) return;
    if (last) return finish();
    enter(S.i + 1); render();
  }
  function tick() {
    if (!S || S.done) return;
    if (S.timed && now() >= S.endsAt) return finish();
    const tm = timerHtml(), v = $('#tv'); if (!v) { clearInterval(T.iv); return; }
    v.textContent = tm.v; $('#tof').textContent = tm.of; $('#tm').className = 'timer ' + tm.cls;
  }
  function finish() {
    if (!S || S.done) return;
    leave();
    if (S.timed) S.questions.forEach((_, k) => record(k));
    S.done = true; S.finishedAt = now();
    clearInterval(T.iv);
    location.hash = '#/results';
  }

  const has = () => !!(S && S.done && S.questions.length);

  function resultsML() {
    const N = S.questions.length, pts = S.questions.reduce((n, q, k) => n + mlPoints(q, S.answers[k]), 0), pct = Math.round((pts / (2 * N)) * 100);
    const used = Math.min(S.limit || Infinity, ((S.finishedAt || now()) - S.startedAt) / 1000), spentSum = S.spent.reduce((a, b) => a + b, 0), tgtSum = S.questions.reduce((a, q) => a + q.targetSeconds, 0);
    const by = {}; S.questions.forEach((q, k) => { const v = by[q.skill] || (by[q.skill] = { p: 0, t: 0 }); v.p += mlPoints(q, S.answers[k]); v.t += 2; });
    const rows = Object.entries(by).map(([s, v]) => `<div class="bar"><div class="top2"><b>${esc(s.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()))}</b><span class="muted small">${v.p} of ${v.t} marks</span></div><div class="track"><i class="${v.p / v.t < 0.65 ? 'low' : ''}" style="width:${(v.p / v.t) * 100}%"></i></div></div>`).join('');
    const review = S.questions.map((q, k) => {
      const a = S.answers[k], p = mlPoints(q, a), order = [...q.options.keys()].sort((x, y) => q.options[x].rank - q.options[y].rank), t = E.timeAgainstTarget(S.spent[k], q.targetSeconds);
      const pick = (i) => (i === null ? 'not marked' : `${L[i]}`);
      return `<div class="rev"><div class="row">${p === 2 ? '<span class="mmpill">2 of 2</span>' : `<span class="chip red">${p} of 2</span>`}<b>Question ${k + 1}</b><span class="muted small">· ${esc(skillName(q))} · ${q.difficulty} · ${esc(E.vsTarget(t.seconds, t.target))}</span></div>
        <p class="small" style="margin:8px 0 0"><i>${esc(q.stem)}</i><br>Your Most: ${pick(a.m)} · Your Least: ${pick(a.l)} · Correct Most: ${L[q.mostIndex]} · Correct Least: ${L[q.leastIndex]}<br><b>Ranking, best to worst:</b> ${order.map((i) => L[i]).join(' › ')}<br>
        ${order.map((i) => `<b>${L[i]}.</b> ${esc(q.options[i].text)} <span class="muted">${esc(q.options[i].why)}</span>`).join('<br>')}<br><b>Principle.</b> ${esc(q.principle)}${q.tieBreaker ? `<br><b>What separates the top two.</b> ${esc(q.tieBreaker)}` : ''}</p></div>`;
    }).join('');
    $('#root').innerHTML = `<div class="frame"><div class="shell"><div class="scroll" style="grid-column:1/-1"><div class="wrap" style="max-width:980px"><div class="crumbs">${NAMES[S.type]} · ${S.timed ? 'Test mode' : 'Practice mode'}</div><h1 class="h1" style="margin-top:0">Your results</h1>
      <div class="cols" style="grid-template-columns:200px 1fr;margin-top:18px"><div class="card" style="display:grid;place-items:center"><div class="ring" style="--p:${pct}"><div><b>${pts}</b><span class="small muted">of ${2 * N}</span></div></div></div>
      <div class="card"><div class="mmkpis" style="grid-template-columns:repeat(3,1fr)"><div><small class="muted">Marks</small><b style="display:block;font-size:26px">${pct}%</b></div><div><small class="muted">${S.timed ? 'Time used' : 'Session'}</small><b style="display:block;font-size:26px">${S.timed ? mmss(Math.round(used)) : N + ' questions'}</b></div><div><small class="muted">Average per question</small><b style="display:block;font-size:26px">${Math.round(spentSum / N)} s <small class="muted" style="font-size:13px;font-weight:400">of ${Math.round(tgtSum / N)} s target</small></b></div></div>
      <p class="small muted" style="margin:14px 0 0">One mark for the right Most and one for the right Least, so two per question. Scores are a draft of the scoring rule, not any employer's.</p></div></div>
      <div class="card" style="margin-top:20px"><h2 class="sh">By scenario type</h2><div class="bars" style="margin-top:14px">${rows}</div></div>
      <div class="card" style="margin-top:20px"><h2 class="sh">Review every question</h2>${review}</div>
      <div class="row" style="margin-top:20px"><a class="btn" href="#/assess?type=${S.type}&mode=${S.timed ? 'test' : 'practice'}&timer=ok">Practise again</a><a class="btn alt" href="#/practice/employers">Back to practice</a></div></div></div></div></div>`;
  }

  function results() {
    if (S.questions.length && isML(S.questions[0])) return resultsML();
    const sc = E.scoreAnswers(S.questions, S.answers), N = S.questions.length;
    const used = Math.min(S.limit || Infinity, ((S.finishedAt || now()) - S.startedAt) / 1000);
    const spentSum = S.spent.reduce((a, b) => a + b, 0), tgtSum = S.questions.reduce((a, q) => a + q.targetSeconds, 0);
    const avg = Math.round(spentSum / N), avgT = Math.round(tgtSum / N);
    const rows = Object.entries(sc.bySkill).map(([skill, v]) => `<div class="bar"><div class="top2"><b>${esc(E.skillLabel(skill))}</b><span class="muted small">${v.correct} of ${v.total} correct</span></div><div class="track"><i class="${v.correct / v.total < 0.65 ? 'low' : ''}" style="width:${(v.correct / v.total) * 100}%"></i></div></div>`).join('');
    const review = S.questions.map((q, k) => {
      const ch = S.answers[k], ok = ch === q.answerIndex, t = E.timeAgainstTarget(S.spent[k], q.targetSeconds);
      const mistake = !ok && ch !== null ? q.options[ch].mistake : null;
      return `<div class="rev"><div class="row">${ok ? '<span class="mmpill">Correct</span>' : `<span class="chip red">${ch === null ? 'Not answered' : 'Wrong'}</span>`}<b>Question ${k + 1}</b><span class="muted small">· ${esc(E.skillLabel(q.skill))} · ${esc(E.vsTarget(t.seconds, t.target))}</span></div>
        <p class="small" style="margin:8px 0 0">${q.type === 'situational' ? `<i>${esc(q.data.scenario)}</i><br>` : q.type === 'verbal' ? `<i>${esc(q.data.passage)}</i><br>` : ''}${esc(q.stem)}<br>
        ${ch === null ? '' : `Your answer: ${esc(q.options[ch].text)}. `}Correct answer: ${esc(q.options[q.answerIndex].text)}.<br>
        <b>Method.</b> ${esc(q.explanation.method)}<br><b>Quick check.</b> ${esc(q.explanation.quickCheck)}<br><b>Trap.</b> ${esc(q.explanation.trap)}${mistake ? `<br><span class="muted">You picked the “${esc(E.mistakeLabel(mistake))}” trap.</span>` : ''}</p></div>`;
    }).join('');
    const timeCell = S.timed ? `<div><small class="muted">Time used</small><b style="display:block;font-size:26px">${mmss(Math.round(used))} <small class="muted" style="font-size:13px;font-weight:400">of ${mmss(S.limit)}</small></b></div>`
      : `<div><small class="muted">Session</small><b style="display:block;font-size:26px">${N} <small class="muted" style="font-size:13px;font-weight:400">questions, untimed</small></b></div>`;
    $('#root').innerHTML = `<div class="frame"><div class="shell"><div class="scroll" style="grid-column:1/-1"><div class="wrap" style="max-width:980px"><div class="crumbs">${NAMES[S.type]} · ${S.timed ? 'Test mode' : 'Practice mode'}</div><h1 class="h1" style="margin-top:0">Your results</h1>
      <div class="cols" style="grid-template-columns:200px 1fr;margin-top:18px"><div class="card" style="display:grid;place-items:center"><div class="ring" style="--p:${sc.percent}"><div><b>${sc.correct}</b><span class="small muted">of ${N}</span></div></div></div>
      <div class="card"><div class="mmkpis" style="grid-template-columns:repeat(3,1fr)"><div><small class="muted">Accuracy</small><b style="display:block;font-size:26px">${sc.percent}%</b></div>${timeCell}<div><small class="muted">Average per question</small><b style="display:block;font-size:26px">${avg} s <small class="muted" style="font-size:13px;font-weight:400">of ${avgT} s target</small></b></div></div>
      <p class="small muted" style="margin:14px 0 0">Accuracy is the share of questions you got right in this session.</p></div></div>
      <div class="card" style="margin-top:20px"><h2 class="sh">By skill</h2><div class="bars" style="margin-top:14px">${rows}</div></div>
      <div class="card" style="margin-top:20px"><h2 class="sh">Review every question</h2>${review}</div>
      <div class="row" style="margin-top:20px"><a class="btn" href="#/assess?type=${S.type}&mode=${S.timed ? 'test' : 'practice'}&timer=ok">Practise again</a><a class="btn alt" href="#/practice/employers">Back to practice</a></div></div></div></div></div>`;
  }

  return { start, render, results, has, get session() { return S; } };
})();
