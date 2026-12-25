import { Cross, SearchMark, StudyStyleMark } from './icons.jsx'
import PeopleMenu from './PeopleMenu.jsx'
import { dayLabel, todayISO } from '../lib/dates.js'
import { HOME } from '../lib/signin.js'

export default function TopBar({ q, setQ, people, meId, group, tasks, onInvite, onPerson, peopleOpen }) {
  return (
    <div className="ag-top">
      <a className="ag-home" href={HOME} aria-label="StudyStyle: all your apps"><StudyStyleMark />StudyStyle</a>
      <label className="ag-search">
        <SearchMark />
        <input type="text" enterKeyHint="search" autoComplete="off" value={q} onChange={e => setQ(e.target.value)} aria-label="Search this project" placeholder="Search a task, note or file…" onKeyDown={e => { if (e.key === 'Escape') setQ('') }} />
        {q && <button type="button" className="ag-clear" aria-label="Clear search" onClick={() => setQ('')}><Cross /></button>}
      </label>
      <span className="ag-today">{dayLabel(todayISO())}</span>
      <PeopleMenu people={people} meId={meId} groupName={group.name} tasks={tasks} onInvite={onInvite} onPick={onPerson} startOpen={peopleOpen} />
    </div>
  )
}
