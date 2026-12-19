// Demo scenarios for the dashboard flow (dev only: ?demo=s1 or ?demo=s2; never saved, never shown in the UI).
import { rulesFor } from './rules.js';
const a = (name, weight, mark = null, date = '') => ({ name, weight, mark, date });

const sem1 = () => [
  { id: 'fa', code: 'FA', name: 'Financial Accounting', credits: 20, semester: 1, assessments: [a('Coursework', 40, 80, 'Nov 12th'), a('Exam', 60, 75, 'Jan 20th')] },
  { id: 'cf', code: 'CF', name: 'Corporate Finance', credits: 20, semester: 1, assessments: [a('Rightmove pitch group presentation', 40, 88, 'Oct 15th'), a('Corporate Finance exam', 60, 62, 'Jan 31st')] },
  { id: 'pm', code: 'PM', name: 'Portfolio Management', credits: 20, semester: 1, assessments: [a('Coursework', 40, 70, 'Nov 28th'), a('Exam', 60, 80, 'Jan 24th')] },
];
const sem2 = () => [
  { id: 'ma', code: 'MA', name: 'Management Accounting', credits: 20, semester: 2, assessments: [a('Group project', 20, 66, 'Mar 14th'), a('Exam', 80, null, 'June 5th')] },
  { id: 'tf', code: 'TF', name: 'Trends in Finance', credits: 20, semester: 2, assessments: [a('Individual essay', 40, 48, 'March 28th'), a('Exam', 60, null, 'June 2nd')] },
  { id: 'dm', code: 'DM', name: 'Debt Markets', credits: 20, semester: 2, assessments: [a('Coursework', 40, 82, 'Mar 21st'), a('Exam', 60, null, 'June 9th')] },
];

export const DEMOS = ['s1', 's2'];
/** s1: end of Semester 1 (31 Jan). s2: before Semester 2 exams. */
export function demoScenario(name) {
  if (!DEMOS.includes(name)) return null;
  return { version: 1, setupDone: true, setupStep: 0, university: 'reading', course: 'Finance (demo)', year: 2, rules: rulesFor('reading'), modules: name === 's1' ? sem1() : [...sem1(), ...sem2()] };
}
