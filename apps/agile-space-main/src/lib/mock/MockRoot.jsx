// ?mock only (development): the sample project from the design, nothing saved.
// Add &view=board|huddle|task|note|file|people for the screen that matches each design frame, or
// &as=jas (or maya, tom, priya, leo) shows it as that person sees it. &view=start|projects|details|invite, or &invite=ok|full|expired|cancelled|unknown for the group screens.
import Home from '../../components/Home.jsx'
import { mockApi, noProjects } from './mockApi.js'
import { ME, MOCK_TODAY, moreAsks, moreMeetings, sampleStage } from './data.js'
import { pinToday } from '../dates.js'

pinToday(MOCK_TODAY)

const VIEWS = {
  huddle: { tab: 'huddle' },
  'ask-states': { tab: 'huddle' }, // every way a poll, idea or request can look
  meetings: { tab: 'huddle' }, // one that has gone, one that was moved, and a poll for finding a time
  task: { taskId: 't5' },
  note: { tab: 'huddle' },
  file: { tab: 'huddle', editor: { kind: 'file', id: null, draft: { file_name: 'Pitch deck.pptx', label: 'Pitch deck', task_id: 't4', size: 2400000, mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' } } },
  people: { tab: 'huddle', peopleOpen: true },
  projects: { projectsOpen: true },
  details: { panel: 'details' },
  invite: { panel: 'invite' },
  // the three Board buttons
  marks: { shelf: { name: 'marks' } }, map: { shelf: { name: 'map' } }, work: { shelf: { name: 'work' } }, 'hand-in': { shelf: { name: 'pick' } }, checklist: { shelf: { name: 'check' } },
}
const view = new URLSearchParams(window.location.search).get('view')
if (view === 'start') noProjects()
if (view === 'ask-states') moreAsks()
if (view === 'meetings') moreMeetings()
if (view === 'empty' || view === 'handed-in') sampleStage(view)
if (view === 'note') window.history.replaceState(null, '', window.location.search + '&project=g-rightmove&note=n1')

export default function MockRoot() {
  return <Home api={mockApi} me={ME} start={VIEWS[view] || {}} onSignOut={() => window.location.assign('/signin/')} />
}
