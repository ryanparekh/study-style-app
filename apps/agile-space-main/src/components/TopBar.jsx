import { SearchMark, StudyStyleMark } from './icons.jsx'
import PeopleMenu from './PeopleMenu.jsx'
import { dayLabel, todayISO } from '../lib/dates.js'

// Where the StudyStyle mark goes: the shared home screen that lists every app.
const HOME = import.meta.env.VITE_STUDYSTYLE_SIGNIN_URL || '/signin/'

export default function TopBar({ q, setQ, people, meId, group, tasks, onInvite, peopleOpen }) {
  return (
    <div className="ag-top">
      <a className="ag-home" href={HOME} aria-label="StudyStyle: all your apps"><StudyStyleMark />StudyStyle</a>
      <label className="ag-search">
        <SearchMark />
        <input type="text" enterKeyHint="search" autoComplete="off" value={q} onChange={e => setQ(e.target.value)} aria-label="Search this project" placeholder="Search a task, note or file…" />
      </label>
      <span className="ag-today">{dayLabel(todayISO())}</span>
      <PeopleMenu people={people} meId={meId} groupName={group.name} tasks={tasks} onInvite={onInvite} startOpen={peopleOpen} />
    </div>
  )
}
