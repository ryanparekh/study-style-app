// The sample project from the design (design/agile-space-design.html). Used by ?mock only:
// this file is never part of the production build. "Today" is pinned to Mon 11 Jan 2027.
import storyboard from './storyboard.svg'

export const MOCK_TODAY = '2027-01-11'
export const ME = 'u-' + (new URLSearchParams(window.location.search).get('as') || 'ryan') // &as=jas sees it as Jas does

const p = text => ({ type: 'paragraph', content: [{ type: 'text', text }] })
const doc = (...content) => ({ type: 'doc', content })
const item = (type, text, attrs) => ({ type, ...(attrs ? { attrs } : {}), content: [p(text)] })

// &view=empty is a project nobody has put anything in yet; &view=handed-in is one that's finished.
let stage = null
export const sampleStage = s => { stage = s }
// &view=ask-states adds a card for every other way a poll, idea or request can look.
let more = false
export const moreAsks = () => { more = true }
// &view=meetings adds a meeting that has gone, one that was moved, and a poll for finding a time.
let times = false
export const moreMeetings = () => { times = true }
const slot = (id, date, time, label) => ({ id, date, time, label })
const poll = (id, title, created_by, at, labels, votes, rest) => ({ id, title, created_by, created_at: at, closes_on: null, closed_at: null, winner_id: null, task_id: null, ...rest,
  choices: labels.map((label, i) => ({ id: `${id}-${i}`, label })), votes: Object.entries(votes).map(([u, i]) => ({ user_id: 'u-' + u, choice_id: `${id}-${i}` })) })
const help = (id, title, created_by, at, rest) => ({ id, title, created_by, created_at: at, task_id: null, to_user: null, helper_id: null, sorted_by: null, sorted_at: null, asked_seen: false, offer_seen: false, ...rest })

export function sampleProject() {
  const members = [
    ['u-ryan', 'Ryan', 'owner', '2026-12-01'], ['u-jas', 'Jas', 'member', '2026-12-02'], ['u-maya', 'Maya', 'member', '2026-12-03'],
    ['u-tom', 'Tom', 'member', '2026-12-04'], ['u-priya', 'Priya', 'member', '2026-12-05'], ['u-leo', 'Leo', 'member', '2026-12-06'],
  ].map(([user_id, full_name, role, joined_at]) => ({ user_id, full_name, role, joined_at }))

  const sections = [
    { id: 's-val', name: 'Valuation', marks: 40 }, { id: 's-pos', name: 'Positioning', marks: 25 }, { id: 's-team', name: 'Teamwork', marks: 15 },
    { id: 's-sli', name: 'Slides', marks: 10 }, { id: 's-res', name: 'Research', marks: 10 },
  ]
  const task = (id, col, position, title, section_id, owner_id, checker_id, due_on) => ({ id, col, position, title, section_id, owner_id, checker_id, due_on })
  const tasks = [
    task('t1', 'todo', 1, 'Sensitivity table', 's-val', 'u-ryan', 'u-maya', '2027-01-14'),
    task('t2', 'todo', 2, 'Record the intro', 's-sli', 'u-jas', 'u-tom', '2027-01-20'),
    task('t3', 'todo', 3, 'Reference list', 's-res', 'u-leo', 'u-priya', '2027-01-28'),
    task('t4', 'doing', 1, 'DCF model', 's-val', 'u-ryan', 'u-maya', '2027-01-13'),
    task('t6', 'doing', 2, 'Speaker notes', 's-sli', 'u-tom', 'u-jas', '2027-01-09'),
    task('t5', 'doing', 3, 'Comparable companies', 's-val', 'u-maya', 'u-ryan', '2027-01-12'),
    task('t7', 'done', 1, 'Business overview', 's-pos', 'u-jas', 'u-priya', '2026-12-18'),
    task('t8', 'done', 2, 'Market and rivals', 's-pos', 'u-priya', 'u-leo', '2026-12-18'),
  ]
  for (const t of tasks) if (t.col === 'done') { t.done_by = t.owner_id; t.done_on = t.due_on }
  const project = {
    me: ME,
    group: { id: 'g-rightmove', name: 'Rightmove pitch', module: 'Corporate Finance', due_on: '2027-02-02', created_by: 'u-ryan' },
    members, sections, tasks,
    nudges: [],
    boards: [{ id: 'b3', name: 'Slide storyboard', picture: storyboard, search_text: 'Rental demand Our valuation What to do next slides 1 to 3 slides 4 to 9 slides 10 to 12' }],
    shelves: true, // the three Board buttons; the real app has them once the database can hold them
    // What the group is handing in, who has ticked what, and the lines they added themselves.
    handin: { kinds: ['slides', 'video'], handed_at: null, handed_by: null },
    checks: [{ item: 'slides-sources', user_id: 'u-priya' }, { item: 'video-time', user_id: 'u-leo' }],
    checkItems: [{ id: 'k1', text: '15 minutes at most', created_by: 'u-ryan' }, { id: 'k2', text: 'Harvard references', created_by: 'u-jas' }],
    links: { brief: null, deck: null, first: null, checklist: null },
    meetings: [
      { id: 'm1', title: 'Valuation check-in', date: '2027-01-13', time: '14:00', place: 'library room 4', created_by: 'u-priya',
        replies: { 'u-jas': 'yes', 'u-maya': 'yes', 'u-tom': 'yes', 'u-leo': 'yes' } },
      ...(!times ? [] : [
        { id: 'm2', title: 'First catch-up', date: '2027-01-06', time: '13:00', place: 'Library cafe', created_by: 'u-ryan', replies: { 'u-ryan': 'yes', 'u-jas': 'yes', 'u-leo': 'yes', 'u-tom': 'no' } },
        { id: 'm3', title: 'Slides run-through', date: '2027-01-15', time: '16:00', place: 'https://meet.google.com/abc-defg-hij', created_by: 'u-jas', replies: { 'u-jas': 'yes', 'u-tom': 'no' }, moved_from: { date: '2027-01-14', time: '11:00' }, moved_by: 'u-jas' },
      ]),
    ],
    ideas: [
      { id: 'i1', title: 'Record one section at a time', created_by: 'u-leo', created_at: '2027-01-10T09:00', section_id: null, task_id: null, likes: ['u-jas', 'u-maya', 'u-priya'], version: 1,
        content: doc(p('Then retakes only take a minute.')) },
      ...(!more ? [] : [
        { id: 'i2', title: 'Open with rental demand', created_by: 'u-leo', created_at: '2027-01-09T09:00', section_id: 's-pos', task_id: 't2', likes: ['u-jas', 'u-ryan'], version: 1, content: doc(p('Start with why renters need Rightmove now, not the company history.')) },
        { id: 'i3', title: 'An older idea with a sketch', created_by: 'u-maya', created_at: '2027-01-08T09:00', section_id: null, task_id: null, likes: [], version: 1, content: doc(p('This one opens in the full editor.'), { type: 'whiteboard', attrs: { board: 'b3' } }) },
      ]),
    ],
    polls: [
      poll('p1', 'Who do we compare?', 'u-priya', '2027-01-11T09:00', ['OnTheMarket', 'Zoopla', 'Auto Trader'], { priya: 0, jas: 0, maya: 0, tom: 1, leo: 2 }, { closes_on: '2027-01-14' }),
      ...(!times ? [] : [{ ...poll('p8', 'Final rehearsal', 'u-ryan', '2027-01-11T09:30', [], {}), times: true,
        choices: [slot('p8-0', '2027-01-26', '17:00', 'Tue 26 Jan, 5pm'), slot('p8-1', '2027-01-27', '10:00', 'Wed 27 Jan, 10am'), slot('p8-2', '2027-01-28', '14:30', 'Thu 28 Jan, 2.30pm')],
        votes: [['jas', 0], ['jas', 2], ['maya', 0], ['tom', 1], ['tom', 0], ['leo', 2]].map(([u, i]) => ({ user_id: 'u-' + u, choice_id: 'p8-' + i })) }]),
      ...(!more ? [] : [
        poll('p2', 'Which day do we rehearse?', 'u-ryan', '2027-01-11T08:50', ['Saturday morning', 'Sunday afternoon', 'Monday night'], { ryan: 0, tom: 1, leo: 1, maya: 2 }, {}),
        poll('p3', 'What colour are the slides?', 'u-ryan', '2027-01-11T08:40', ['Navy', 'White'], { ryan: 0, jas: 0, tom: 1, leo: 1, maya: 0, priya: 1 }, { closed_at: '2027-01-11T08:45' }),
        poll('p4', 'Who speaks first?', 'u-tom', '2027-01-11T08:30', ['Jas', 'Leo', 'Maya'], { jas: 0, leo: 0, maya: 1, priya: 1 }, { closed_at: '2027-01-11T08:35' }),
        poll('p5', 'Do we need a handout?', 'u-ryan', '2027-01-09T08:30', ['Yes', 'No'], {}, { closes_on: '2027-01-10' }),
        poll('p6', 'Which tool for the charts?', 'u-jas', '2027-01-07T08:30', ['Excel', 'Google Sheets'], { ryan: 0, jas: 0, tom: 0, leo: 1, maya: 0, priya: 1 }, { closed_at: '2027-01-08T08:35', winner_id: 'p6-0' }),
      ]),
    ],
    helps: [
      help('h1', 'What discount rate?', 'u-tom', '2027-01-11T08:00', { task_id: 't4' }),
      ...(!more ? [] : [
        help('h2', 'How do I lay out the appendix?', 'u-jas', '2027-01-11T07:50', { to_user: 'u-ryan', task_id: 't7' }),
        help('h3', 'How do I lock the first row?', 'u-ryan', '2027-01-11T07:40', { task_id: 't1', helper_id: 'u-maya' }),
        help('h4', 'Where is the 2025 report?', 'u-leo', '2027-01-11T07:30', { helper_id: 'u-priya' }),
        help('h5', 'Can someone check my sums?', 'u-maya', '2027-01-06T07:30', { task_id: 't5', helper_id: 'u-leo', sorted_by: 'u-leo', sorted_at: '2027-01-07T07:30' }),
      ]),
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
      ...[
        { id: 'f2', kind: 'brief', label: 'Assignment brief', file_name: 'FIN204 group brief.pdf', size: 312000, task_id: null, created_by: 'u-priya' },
        { id: 'f3', kind: 'work', label: 'Pitch slides', file_name: 'Pitch slides v2.pptx', size: 2400000, task_id: null, created_by: 'u-leo', final: false },
        { id: 'f4', kind: 'work', label: 'DCF model', file_name: 'DCF model.xlsx', size: 88000, task_id: 't4', created_by: 'u-tom', final: false },
        { id: 'f5', kind: 'work', label: 'Written notes', file_name: null, url: 'https://docs.google.com/document/d/sample/edit', size: null, task_id: null, created_by: 'u-jas', final: false },
      ],
    ],
  }
  if (stage === 'empty') return { ...project, ...nothingYet }
  if (stage === 'handed-in') return { ...project, tasks: tasks.map(t => ({ ...t, col: 'done' })), files: project.files.map(f => ({ ...f, final: f.id === 'f3' || f.id === 'f5' })),
    handin: { ...project.handin, handed_at: '2027-01-11T12:00:00Z', handed_by: 'u-priya' },
    checks: ['slides-sources', 'slides-spelling', 'slides-practised', 'video-sound', 'video-time', 'video-link', 'k1', 'k2'].map((item, i) => ({ item, user_id: members[i % 6].user_id })) }
  return project
}
export const nothingYet = { sections: [], tasks: [], meetings: [], ideas: [], polls: [], helps: [], notes: [], files: [], nudges: [], boards: [], links: {}, checks: [], checkItems: [], handin: null }
