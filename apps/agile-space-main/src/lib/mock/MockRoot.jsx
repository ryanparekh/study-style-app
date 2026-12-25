// ?mock only (development): the sample project from the design, nothing saved.
// Add &view=board|huddle|task|note|file|people to open the screen that matches each design frame.
import Workspace from '../../components/Workspace.jsx'
import { useMockProject } from './useMockProject.js'
import { MOCK_TODAY } from './data.js'
import { pinToday } from '../dates.js'

pinToday(MOCK_TODAY)

const VIEWS = {
  board: {},
  huddle: { tab: 'huddle' },
  task: { taskId: 't5' },
  note: { tab: 'huddle', editor: { kind: 'note', id: 'n1' } },
  file: { tab: 'huddle', editor: { kind: 'file', id: null, draft: { file_name: 'Pitch deck.pptx', label: 'Pitch deck', task_id: 't4', size: 2400000, mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' } } },
  people: { tab: 'huddle', peopleOpen: true },
}

export default function MockRoot() {
  const { data, actions, sync } = useMockProject()
  const view = new URLSearchParams(window.location.search).get('view')
  return <Workspace data={data} actions={actions} sync={sync} start={VIEWS[view] || {}} />
}
