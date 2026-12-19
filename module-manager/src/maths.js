// All grade maths. Pure functions, full precision; round only through the helpers below.
//
// Rounding rule (never in the student's favour):
//   marks NEEDED round UP (50.85 -> 50.9), averages / projected marks round DOWN (69.96 -> 69.9).
// EPS stops floating-point noise (50.8499999 / 50.8000001) tipping a value across a rounding point.

export const EPS = 1e-7;
export const tenthsDown = (x) => Math.floor(x * 10 + EPS);
export const tenthsUp = (x) => Math.ceil(x * 10 - EPS);
export const fmtTenths = (t) => `${(t / 10).toFixed(1)}%`;
export const fmtDown = (x) => fmtTenths(tenthsDown(x));
export const fmtUp = (x) => fmtTenths(tenthsUp(x));
export const fmtNearest = (x) => `${(Math.round(x * 10 + 1e-9) / 10).toFixed(1)}%`;

const TOL = 1e-9;
export const isMarked = (a) => a.mark !== null && a.mark !== undefined && a.mark !== '' && Number.isFinite(Number(a.mark));
export const weightTotal = (m) => m.assessments.reduce((s, a) => s + (Number(a.weight) || 0), 0);
export const weightWarning = (m) => {
  const t = weightTotal(m);
  return Math.abs(t - 100) < 1e-6 ? null : `Weightings add up to ${+t.toFixed(2)}%, not 100%`;
};
// Weights are normalised to fractions summing to 1, so odd totals never break the maths.
const frac = (m, a) => {
  const t = weightTotal(m);
  return t > 0 ? (Number(a.weight) || 0) / t : 0;
};

/** E = marks banked (in mark points), R = share still to come, soFar = mark so far. */
export function moduleStats(m) {
  let E = 0, R = 0, markedFrac = 0, marked = 0;
  for (const a of m.assessments) {
    const f = frac(m, a);
    if (isMarked(a)) { E += Number(a.mark) * f; markedFrac += f; marked++; } else R += f;
  }
  return { E, R, markedFrac, marked, total: m.assessments.length, soFar: markedFrac > 0 ? E / markedFrac : null };
}

/** Mark the module finishes on: unmarked parts at x (the slider), or the mark so far if x is absent. */
export function projectedMark(m, x) {
  const s = moduleStats(m);
  if (s.R <= TOL) return s.soFar;
  const fill = x ?? s.soFar;
  return fill == null ? null : s.E + s.R * fill;
}

/** Mark needed in the unmarked parts for the module to finish on target T. */
export function neededMark(m, T) {
  const s = moduleStats(m);
  if (s.R <= TOL) return null;
  const value = (T - s.E) / s.R;
  return { value, status: value <= TOL ? 'secured' : value > 100 + TOL ? 'out' : 'ok' };
}

export function wavg(items) {
  let c = 0, t = 0;
  for (const { credits, mark } of items) if (mark != null) { c += credits; t += credits * mark; }
  return c > 0 ? t / c : null;
}

export function yearAverages(modules, sliders = {}) {
  const current = wavg(modules.map((m) => ({ credits: m.credits, mark: moduleStats(m).soFar })));
  const projected = wavg(modules.map((m) => ({ credits: m.credits, mark: projectedMark(m, sliders[m.id]) })));
  const marked = modules.reduce((s, m) => s + moduleStats(m).marked, 0);
  const total = modules.reduce((s, m) => s + m.assessments.length, 0);
  return { current, projected, marked, total };
}

export function semesterStats(modules, n, sliders = {}) {
  const mods = modules.filter((m) => m.semester === n);
  const finished = mods.length > 0 && mods.every((m) => { const s = moduleStats(m); return s.R <= TOL && s.marked > 0; });
  return {
    mods, finished,
    current: wavg(mods.map((m) => ({ credits: m.credits, mark: moduleStats(m).soFar }))),
    projected: wavg(mods.map((m) => ({ credits: m.credits, mark: projectedMark(m, sliders[m.id]) }))),
  };
}

/** The same score x in every unmarked assessment that lands the credit-weighted average on T. */
export function needAll(modules, T) {
  let credits = 0, secured = 0, remaining = 0;
  for (const m of modules) {
    const s = moduleStats(m);
    credits += m.credits; secured += m.credits * s.E; remaining += m.credits * s.R;
  }
  if (remaining <= 1e-12) return null;
  const value = (T * credits - secured) / remaining;
  return { value, status: value <= TOL ? 'secured' : value > 100 + TOL ? 'out' : 'ok' };
}
export const remainingCount = (modules) => modules.reduce((s, m) => s + m.assessments.filter((a) => !isMarked(a)).length, 0);

/** Overall = sum(year weight x year average) over counting years that have marks. */
export function overall(years) {
  const used = years.filter((y) => y.weight > 0 && y.average != null);
  if (!used.length) return null;
  const w = used.reduce((s, y) => s + y.weight, 0);
  return { average: used.reduce((s, y) => s + y.weight * y.average, 0) / w, onlyYear: used.length === 1 ? used[0].year : null };
}

/** Percentage points of the whole degree an assessment is worth. */
export function worth(yearWeightPct, module, assessment, yearCredits) {
  return (yearWeightPct / 100) * (module.credits / yearCredits) * frac(module, assessment) * 100;
}

// ---- classes, status, gap lines ----
const banded = (x, rules) => (rules.settings?.roundBeforeBanding === 'nearest' ? Math.round(x) : x);

export function bandOf(mark, rules) {
  const v = banded(mark, rules) + TOL, b = rules.boundaries;
  if (v >= b.first) return { key: 'first', label: 'First' };
  if (v >= b.upperSecond) return { key: 'u21', label: '2:1' };
  if (v >= b.lowerSecond) return { key: 'u22', label: '2:2' };
  if (v >= b.third) return { key: 'third', label: 'Third' };
  return { key: 'fail', label: 'Fail' };
}

export function statusFor(avg, rules) {
  const b = rules.boundaries, v = banded(avg, rules) + TOL;
  if (v >= b.first) return { key: 'first', label: 'On track for a First' };
  if (v >= b.first - 2) return { key: 'close-first', label: 'Close to a First' };
  if (v >= b.upperSecond) return { key: 'u21', label: 'On track for a 2:1' };
  if (v >= b.upperSecond - 2) return { key: 'close-21', label: 'Close to a 2:1' };
  if (v >= b.lowerSecond) return { key: 'u22', label: 'At risk of a 2:2' };
  if (v >= b.third) return { key: 'third', label: 'At risk of a Third' };
  return { key: 'fail', label: 'At risk of failing' };
}

/** Gap lines come from the DISPLAYED (rounded-down) average, so the numbers on screen add up. */
export function gapLines(avg, rules) {
  const d = tenthsDown(avg), b = rules.boundaries;
  const list = [['a Third', b.third], ['a 2:2', b.lowerSecond], ['a 2:1', b.upperSecond], ['a First', b.first]]
    .map(([label, v]) => ({ label, v, t: Math.round(v * 10) }));
  const next = list.find((x) => x.t > d);
  const prev = [...list].reverse().find((x) => x.t <= d);
  const out = [];
  if (next) out.push(`${fmtTenths(next.t - d)} short of ${next.label} (${next.v}%)`);
  if (prev) out.push(`${fmtTenths(d - prev.t)} above ${prev.label} (${prev.v}%)`);
  return out;
}

export function neededText(info, label) {
  if (info.status === 'secured') return `${label} is already secured`;
  if (info.status === 'out') return `${label} is out of reach`;
  return `${fmtUp(info.value)} for ${label}`;
}
