import { matches } from '../components/board.js'
import { searchText } from './content.js'
import { askList } from './ask.js'

// What the search box finds. Words can be anywhere: titles, people, the text of a note, or on its boards.
export function findTasks({ tasks, sections }, namer, q) {
  return tasks.filter(t => matches(q, t.title, namer.first(t.owner_id), sections.find(s => s.id === t.section_id)?.name || ''))
}
function askWords({ kind, x }, { sections, tasks, boards }, namer) {
  if (kind === 'poll') return x.choices.map(c => c.label)
  if (kind === 'idea') return [searchText(x.content, boards), sections.find(s => s.id === x.section_id)?.name]
  return [tasks.find(t => t.id === x.task_id)?.title, x.helper_id && namer.first(x.helper_id), x.to_user && namer.first(x.to_user)]
}
export function findHuddle(data, namer, q, atBottom) {
  const { meetings, ideas, notes, files, tasks, boards } = data
  return {
    meetings: meetings.filter(m => matches(q, m.title, m.place, namer.first(m.created_by))),
    ...(data.polls ? { asks: askList(data, atBottom).filter(a => matches(q, a.x.title, namer.first(a.x.created_by), ...askWords(a, data, namer))) } : { ideas: ideas.filter(i => matches(q, i.title, namer.first(i.created_by), searchText(i.content, boards))) }),
    notes: notes.filter(n => matches(q, n.title, namer.first(n.created_by), searchText(n.content, boards))),
    files: files.filter(f => matches(q, f.label, f.file_name, namer.first(f.created_by), tasks.find(t => t.id === f.task_id)?.title || '')),
  }
}
