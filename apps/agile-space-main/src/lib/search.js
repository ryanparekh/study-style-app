import { matches } from '../components/board.js'
import { searchText } from './content.js'

// What the search box finds. Words can be anywhere: titles, people, the text of a note, or on its boards.
export function findTasks({ tasks, sections }, namer, q) {
  return tasks.filter(t => matches(q, t.title, namer.first(t.owner_id), sections.find(s => s.id === t.section_id)?.name || ''))
}
export function findHuddle({ meetings, ideas, notes, files, tasks, boards }, namer, q) {
  return {
    meetings: meetings.filter(m => matches(q, m.title, m.place, namer.first(m.created_by))),
    ideas: ideas.filter(i => matches(q, i.title, namer.first(i.created_by), searchText(i.content, boards))),
    notes: notes.filter(n => matches(q, n.title, namer.first(n.created_by), searchText(n.content, boards))),
    files: files.filter(f => matches(q, f.label, f.file_name, namer.first(f.created_by), tasks.find(t => t.id === f.task_id)?.title || '')),
  }
}
