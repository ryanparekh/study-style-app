// University rules, stored per university. Add more universities here later.
// Anything in `unconfirmed` is a default I have NOT checked against the university's regulations.
export const UNIVERSITIES = {
  reading: {
    id: 'reading',
    name: 'University of Reading',
    verified: false, // set true once checked against the handbook
    yearWeights: { 1: 0, 2: 50, 3: 50, placement: 0 },
    boundaries: { first: 70, upperSecond: 60, lowerSecond: 50, third: 40 },
    settings: {
      roundBeforeBanding: 'none', // UNCONFIRMED. 'none' | 'nearest' (whole number)
      borderlineRule: false,      // UNCONFIRMED. Not modelled yet.
      minModuleMark: null,        // UNCONFIRMED. e.g. 40 for an exam on its own. Not modelled yet.
      resitCaps: false,           // UNCONFIRMED. Not modelled yet.
      groupMarks: 'own-mark',     // UNCONFIRMED. Student enters their own mark.
      provisionalMarks: true,     // marks are provisional until confirmed
    },
    unconfirmed: ['roundBeforeBanding', 'borderlineRule', 'minModuleMark', 'resitCaps', 'groupMarks', 'provisionalMarks'],
  },
};

export const SETTING_LABELS = {
  roundBeforeBanding: 'Rounding before banding',
  borderlineRule: 'Borderline rule',
  minModuleMark: 'Minimum mark inside a module',
  resitCaps: 'Resit caps',
  groupMarks: 'Group project marks',
  provisionalMarks: 'Marks provisional until confirmed',
};

export function settingText(key, value) {
  if (key === 'roundBeforeBanding') return value === 'nearest' ? 'To nearest whole number' : 'None';
  if (key === 'borderlineRule') return value ? 'On' : 'Off';
  if (key === 'minModuleMark') return value == null ? 'Not modelled' : `${value}%`;
  if (key === 'resitCaps') return value ? 'On' : 'Not modelled';
  if (key === 'groupMarks') return 'You enter your own mark';
  if (key === 'provisionalMarks') return value ? 'Yes' : 'No';
  return String(value);
}

export function rulesFor(universityId) {
  const u = UNIVERSITIES[universityId] || UNIVERSITIES.reading;
  return JSON.parse(JSON.stringify({ yearWeights: u.yearWeights, boundaries: u.boundaries, settings: u.settings }));
}

export const yearLabel = (y) => (Number(y) === 3 ? 'Final year' : `Year ${y}`);
