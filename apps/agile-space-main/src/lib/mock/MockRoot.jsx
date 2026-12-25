// ?mock only (development): the sample project from the design, nothing saved.
// Add &view=board|huddle|task|note|file|people for the screen that matches each design frame, or
// &view=start|projects|details|invite, or &invite=ok|full|expired|cancelled|unknown for the group screens.
import Home from '../../components/Home.jsx'
import { mockApi, noProjects } from './mockApi.js'
import { ME, MOCK_TODAY, moreAsks, stockFiles } from './data.js'
import { pinToday } from '../dates.js'

pinToday(MOCK_TODAY)

const VIEWS = {
  huddle: { tab: 'huddle' },
  'ask-states': { tab: 'huddle' }, // every way a poll, idea or request can look
  task: { taskId: 't5' },
  note: { tab: 'huddle' },
  file: { tab: 'huddle', editor: { kind: 'file', id: null, draft: { file_name: 'Pitch deck.pptx', label: 'Pitch deck', task_id: 't4', size: 2400000, mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' } } },
  people: { tab: 'huddle', peopleOpen: true },
  projects: { projectsOpen: true },
  details: { panel: 'details' },
  invite: { panel: 'invite' },
}
const view = new URLSearchParams(window.location.search).get('view')
if (view === 'start') noProjects()
if (view === 'ask-states') moreAsks()
if (view === 'board-files') stockFiles() // a brief and some work already added
if (view === 'note') window.history.replaceState(null, '', window.location.search + '&project=g-rightmove&note=n1')

export default function MockRoot() {
  return <Home api={mockApi} me={ME} start={VIEWS[view] || {}} onSignOut={() => window.location.assign('/signin/')} />
}
