// The sample project from the design (design/agile-space-design.html). Used by ?mock only:
// this file is never part of the production build. "Today" is pinned to Mon 11 Jan 2027.
import storyboard from './storyboard.svg'

export const MOCK_TODAY = '2027-01-11'
export const ME = 'u-ryan'

const p = text => ({ type: 'paragraph', content: [{ type: 'text', text }] })
const doc = (...content) => ({ type: 'doc', content })
const item = (type, text, attrs) => ({ type, ...(attrs ? { attrs } : {}), content: [p(text)] })

export function sampleProject() {
  const members = [
    ['u-ryan', 'Ryan', 'owner', '2026-12-01'], ['u-jas', 'Jas', 'member', '2026-12-02'], ['u-maya', 'Maya', 'member', '2026-12-03'],
    ['u-tom', 'Tom', 'member', '2026-12-04'], ['u-priya', 'Priya', 'member', '2026-12-05'], ['u-leo', 'Leo', 'member', '2026-12-06'],
  ].map(([user_id, full_name, role, joined_at]) => ({ user_id, full_name, role, joined_at }))

  const sections = [
    { id: 's-val', name: 'Valuation', marks: 40 }, { id: 's-pos', name: 'Positioning', marks: 25 },
    { id: 's-sli', name: 'Slides', marks: 10 }, { id: 's-res', name: 'Research', marks: 10 },
  ]
  const task = (id, col, position, title, section_id, owner_id, checker_id, due_on) => ({ id, col, position, title, section_id, owner_id, checker_id, due_on })
  const tasks = [
    task('t1', 'todo', 1, 'Sensitivity table', 's-val', 'u-ryan', 'u-maya', '2027-01-14'),
    task('t2', 'todo', 2, 'Record the intro', 's-sli', 'u-jas', 'u-tom', '2027-01-20'),
    task('t3', 'todo', 3, 'Reference list', 's-res', 'u-leo', 'u-priya', '2027-01-28'),
    task('t4', 'doing', 1, 'DCF model', 's-val', 'u-ryan', 'u-maya', '2027-01-13'),
    task('t6', 'doing', 2, 'Speaker notes', 's-sli', 'u-tom', 'u-jas', '2027-01-09'),
    task('t5', 'review', 1, 'Comparable companies', 's-val', 'u-maya', 'u-ryan', '2027-01-12'),
    task('t7', 'done', 1, 'Business overview', 's-pos', 'u-jas', 'u-priya', '2026-12-18'),
    task('t8', 'done', 2, 'Market and rivals', 's-pos', 'u-priya', 'u-leo', '2026-12-18'),
  ]
  return {
    me: ME,
    group: { id: 'g-rightmove', name: 'Rightmove pitch', module: 'Corporate Finance', due_on: '2027-02-02', created_by: ME },
    members, sections, tasks,
    // In the full app these hold a web link or an uploaded file. The sample has none set.
    nudges: [],
    boards: [{ id: 'b3', name: 'Slide storyboard', picture: storyboard, search_text: 'Rental demand Our valuation What to do next slides 1 to 3 slides 4 to 9 slides 10 to 12' }],
    links: { brief: null, deck: null, first: null, checklist: null },
    meetings: [
      { id: 'm1', title: 'Valuation check-in', date: '2027-01-13', time: '14:00', place: 'library room 4', created_by: 'u-priya',
        replies: { 'u-jas': 'yes', 'u-maya': 'yes', 'u-tom': 'yes', 'u-leo': 'yes' } },
    ],
    ideas: [
      { id: 'i1', title: 'Open with rental demand', created_by: 'u-leo', task_id: null, likes: ['u-jas', 'u-maya', 'u-priya'], version: 1,
        content: doc(p('Start with why renters need Rightmove now, not the company history.')) },
      { id: 'i2', title: 'Record one section at a time', created_by: 'u-tom', task_id: 't2', likes: ['u-jas', 'u-maya', 'u-ryan'], version: 1,
        content: doc(p('Then retakes only take a minute.')) },
    ],
    notes: [
      { id: 'n1', title: 'Slide storyboard', created_by: 'u-priya', updated_by: 'u-priya', updated_at: '2027-01-10T18:20:00Z', version: 1,
        content: doc(
          p('Rough order for the pitch. Move anything around.'),
          { type: 'whiteboard', attrs: { board: 'b3' } },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Still to sort' }] },
          { type: 'taskList', content: [item('taskItem', 'Agree the order', { checked: true }), item('taskItem', 'Pick who speaks first', { checked: false })] },
        ) },
      { id: 'n2', title: 'Friday’s lecture', created_by: 'u-jas', updated_by: 'u-jas', updated_at: '2027-01-08T12:00:00Z', version: 1,
        content: doc({ type: 'bulletList', content: [item('listItem', 'Every claim needs a citation'), item('listItem', 'That includes numbers on charts')] }) },
    ],
    files: [
      { id: 'f1', label: 'Comparables', file_name: 'Comparables v3.xlsx', size: 48211, mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', task_id: 't5', created_by: 'u-maya' },
    ],
  }
}
