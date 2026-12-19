// Pure display rules for the dashboard flow. Bands come from the rules object (Reading: 70 / 60 / 50 / 40).
// Everything compares the UNROUNDED value with the band edge; only the displayed number is rounded down.
import { fmtDown, fmtUp, isMarked, weightTotal, tenthsDown, neededMark } from './maths.js';

const TOL = 1e-9;
export const BAR_MIN = 40, BAR_MAX = 90; // grade bar scale: 40% to 90%

/** Where the marker sits on the grade bar, 0..1, clamped at both ends. */
export const markerPos = (avg) => (avg == null ? 0 : Math.min(1, Math.max(0, (avg - BAR_MIN) / (BAR_MAX - BAR_MIN))));

const bandKey = (x, b) => (x + TOL >= b.first ? 'first' : x + TOL >= b.upperSecond ? 'u21' : x + TOL >= b.lowerSecond ? 'u22' : x + TOL >= b.third ? 'third' : 'below');

/** Status chip under an average. */
export function statusChip(avg, rules) {
  if (avg == null) return null;
  const k = bandKey(avg, rules.boundaries);
  const text = { first: 'On track for 1st', u21: 'On track for 2:1', u22: 'Current status: 2:2', third: 'Current status: 2:2', below: 'Current status: Below a Third' }[k];
  return { key: k, text };
}

/** Result chip on a marked assessment. */
export function resultChip(mark, rules) {
  if (mark == null) return null;
  const k = bandKey(mark, rules.boundaries);
  const text = { first: 'You scored a 1st!', u21: 'You scored a 2:1', u22: 'You scored a 2:2', third: 'You scored a 2:2', below: 'Below a Third' }[k];
  return { key: k, text };
}

export const BOUNDARY_NOTE = 'You are on a boundary, keep the grades up to maintain the status';
/** Shown only while the average is within 1.0 percentage point above a boundary. */
export function boundaryNote(avg, rules) {
  if (avg == null) return null;
  const b = rules.boundaries;
  return [b.first, b.upperSecond, b.lowerSecond, b.third].some((edge) => avg + TOL >= edge && avg - edge <= 1 + TOL) ? BOUNDARY_NOTE : null;
}

const ORD = { 1: ['1ST', '1st'], 2: ['2ND', '2nd'], 3: ['3RD', '3rd'] };
const ord = (y, i) => ORD[y]?.[i] ?? (i ? `${y}th` : `${y}TH`);
export const yearCaption = (y) => `YOUR ${ord(y, 0)} YEAR AVERAGE`;
export const yearButton = (y) => `View ${ord(y, 1)} Year`;

/** Text for the displayed average: one decimal, rounded down. */
export const pctText = (x) => (x == null ? '—' : fmtDown(x));

/**
 * Year average so far: every marked assessment counts by its weight in its module (and the module's credits).
 * sum(credits x mark x weight share) / sum(credits x weight share), so a module with only 20% marked
 * counts for 20% of its credits, not all of them. For equal-credit modules this is sum(mark x weight) / total marked weight.
 */
export function yearAverageMarked(modules) {
  let num = 0, den = 0;
  for (const m of modules) {
    const tot = weightTotal(m);
    if (!(tot > 0)) continue;
    for (const a of m.assessments) {
      if (!isMarked(a)) continue;
      const share = (Number(a.weight) || 0) / tot;
      num += m.credits * share * Number(a.mark);
      den += m.credits * share;
    }
  }
  return den > 0 ? num / den : null;
}

/**
 * Class and progress for the glass selector. Unrounded value against the band edges, then how far through the band.
 * seg: which of the three segments (0 = 2:2, 1 = 2:1, 2 = 1st) the pill sits over. Third and below 40 sit over 2:2.
 */
export function classOf(v, rules) {
  if (v == null) return null;
  const b = rules.boundaries, W = 10, frac = (lo) => Math.min(1, Math.max(0, (v - lo) / W));
  if (v + TOL >= b.first) return { key: 'first', label: '1st', seg: 2, frac: frac(b.first), edge: b.first };
  if (v + TOL >= b.upperSecond) return { key: 'u21', label: '2:1', seg: 1, frac: frac(b.upperSecond), edge: b.upperSecond };
  if (v + TOL >= b.lowerSecond) return { key: 'u22', label: '2:2', seg: 0, frac: frac(b.lowerSecond), edge: b.lowerSecond };
  if (v + TOL >= b.third) return { key: 'third', label: '2:2', seg: 0, frac: frac(b.third), edge: b.third };
  return { key: 'below', label: 'Below 40%', seg: 0, frac: 0, edge: null };
}

/** Screen-reader text, e.g. "72.6%, 1st band, 2.6% above the 70% boundary". Differences round down. */
export function classAria(v, rules) {
  const k = classOf(v, rules);
  if (!k) return 'No marks yet';
  const head = pctText(v);
  if (k.key === 'below') return `${head}, below 40%`;
  return `${head}, ${k.label} band, ${(tenthsDown(v - k.edge) / 10).toFixed(1)}% above the ${k.edge}% boundary`;
}

/** "You need X%" line for a module and a target mark. status: ok | secured | out (null when nothing is left to mark). */
export function needLine(m, target) {
  const n = neededMark(m, target);
  if (!n) return null;
  if (n.status === 'secured') return { status: 'secured', text: 'Already secured' };
  if (n.status === 'out') return { status: 'out', text: 'Out of reach with the marks left' };
  return { status: 'ok', value: n.value, text: fmtUp(n.value) };
}

/**
 * Check one assessment edit before saving. `others` are the module's other assessments (their weightings may be edited too).
 * Weightings in a module must total 100.
 */
export function checkAssessment({ name, weight, mark }, others) {
  const errors = {};
  if (!String(name ?? '').trim()) errors.name = 'Give it a name';
  const w = Number(weight);
  if (weight === '' || weight == null || !Number.isFinite(w) || w <= 0) errors.weight = 'Enter a weighting above 0';
  if (mark !== '' && mark != null && !(Number.isFinite(Number(mark)) && Number(mark) >= 0 && Number(mark) <= 100)) errors.mark = 'A mark is 0 to 100, or leave it blank';
  const total = (Number.isFinite(w) ? w : 0) + others.reduce((s, o) => s + (Number(o.weight) || 0), 0);
  const balanced = Math.abs(total - 100) < 1e-6;
  const weights = balanced ? null : `Weightings add up to ${+total.toFixed(2)}%, not 100%`;
  return { ok: Object.keys(errors).length === 0 && balanced, errors, total, weights };
}
