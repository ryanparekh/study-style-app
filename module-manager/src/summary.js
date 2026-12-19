// Everything the status card and the dashboard tile show, computed in one place.
import { yearAverages, gapLines, statusFor, bandOf, fmtDown, tenthsDown, needAll, neededText, remainingCount, isMarked } from './maths.js';

function describe(avg, rules) {
  if (avg == null) return { avg: null, text: '–', status: { key: 'none', label: 'Add marks to see your status' }, gaps: [], band: null };
  return { avg, tenths: tenthsDown(avg), text: fmtDown(avg), status: statusFor(avg, rules), gaps: gapLines(avg, rules), band: bandOf(avg, rules) };
}

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const countWord = (n) => WORDS[n] ?? String(n);

/** "exams" when every unmarked part is an exam, otherwise a neutral word. */
export function remainingNoun(modules, n) {
  const unmarked = modules.flatMap((m) => m.assessments.filter((x) => !isMarked(x)));
  const allExams = unmarked.length > 0 && unmarked.every((x) => /exam|test/i.test(x.name));
  return allExams ? (n === 1 ? 'exam' : 'exams') : (n === 1 ? 'remaining assessment' : 'remaining assessments');
}

export function summarise(state, sliders = {}) {
  const { modules, rules } = state;
  const y = yearAverages(modules, sliders);
  const n = remainingCount(modules);
  const upper = needAll(modules, rules.boundaries.upperSecond);
  const first = needAll(modules, rules.boundaries.first);
  const moved = Object.keys(sliders).some((id) => modules.some((m) => m.id === id));
  return {
    marked: y.marked,
    total: y.total,
    current: describe(y.current, rules),
    whatIf: moved ? describe(y.projected, rules) : null,
    remaining: n,
    noun: remainingNoun(modules, n),
    needed: first || upper ? {
      upper: upper && neededText(upper, 'a 2:1'),
      first: first && neededText(first, 'a First'),
    } : null,
  };
}
