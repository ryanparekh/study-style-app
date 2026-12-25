import { useMemo, useRef, useState } from 'react'
import TopBar from './TopBar.jsx'
import Board from './Board.jsx'
import Huddle from './Huddle.jsx'
import TaskPanel from './TaskPanel.jsx'
import AddTaskForm from './AddTaskForm.jsx'
import MeetingForm from './MeetingForm.jsx'
import FileForm from './FileForm.jsx'
import NoteEditor from './NoteEditor.jsx'
import { COL_LABEL, COL_LINK } from './board.js'
import { Toast, useToast } from './Toast.jsx'
import { dayLabel } from '../lib/dates.js'
import { makeNamer, orderPeople } from '../lib/people.js'

const SYNC = { synced: 'Everything synced', saving: 'Saving…', offline: 'Not connected' }
const LINK_NAME = Object.fromEntries(Object.values(COL_LINK).map(l => [l.slot, l.label]))

// One open project: the top bar, the Board and Huddle tabs, and every panel and form.
// `actions` is the database layer (or the ?mock stand-in); this component never talks to Supabase itself.
export default function Workspace({ data, actions, sync = 'synced', start = {} }) {
  const { me, group, members, tasks, meetings, ideas, notes, files } = data
  const [tab, setTab] = useState(start.tab || 'board')
  const [q, setQ] = useState('')
  const [taskId, setTaskId] = useState(start.taskId || null)
  const [adding, setAdding] = useState(false)
  const [editor, setEditor] = useState(start.editor || null) // { kind: 'meeting'|'idea'|'note'|'file', id, draft }
  const [litId, setLitId] = useState(null)
  const [landId, setLandId] = useState(null)
  const [nudged, setNudged] = useState(() => new Set())
  const picked = useRef(null) // the File the student chose, kept until it is uploaded (Stage 5)
  const { toast, say, clear } = useToast()

  const namer = useMemo(() => makeNamer(members, me), [members, me])
  const people = useMemo(() => orderPeople(members, me), [members, me])
  const task = tasks.find(t => t.id === taskId)
  const done = tasks.filter(t => t.col === 'done').length
  const huddleCount = meetings.length + ideas.length + notes.length + files.length

  function goTab(next) { setTab(next); setLitId(null); setLandId(null) }

  function move(id, col, position) {
    const t = tasks.find(x => x.id === id)
    if (!t || (t.col === col && position == null)) return
    const before = { col: t.col, position: t.position }
    setLandId(id); setLitId(null)
    actions.moveTask(id, col, position).catch(() => {
      actions.moveTask(id, before.col, before.position)
      say('Couldn’t save that move, so the card is back where it was')
    })
    say(`${t.title} moved to ${COL_LABEL[col]}`, 'Undo', () => { setLandId(id); actions.moveTask(id, before.col, before.position) })
  }

  function showTask(id) { setTab('board'); setLitId(id); setLandId(id); setEditor(null); setTaskId(null); setQ(''); clear() }

  function openLink(slot) {
    const link = data.links?.[slot]
    if (link?.url) window.open(link.url, '_blank', 'noopener,noreferrer')
    else say(`No ${LINK_NAME[slot].toLowerCase()} has been added yet`)
  }

  async function addTask(fields) {
    const id = await actions.addTask(fields)
    setAdding(false); setTab('board'); setLandId(id)
    say(`${fields.title} added to To do`)
  }

  async function makeTask(idea) {
    const id = await actions.ideaToTask(idea.id)
    say('Added to To do on the Board', 'See it', () => showTask(id))
  }

  function reply(meeting, answer) {
    actions.setReply(meeting.id, answer)
    // There is no StudyStyle calendar yet, so nothing is added anywhere. When there is one,
    // connect it in this one place.
    if (answer === 'yes') say('You’re going')
  }

  function nudge(t) {
    actions.nudge(t.id)
    setNudged(s => new Set(s).add(t.id))
    say(namer.first(t.owner_id) + ' has been nudged')
  }

  function chooseFile(file) {
    picked.current = file
    setEditor({ kind: 'file', id: null, draft: { file_name: file.name, size: file.size, mime: file.type || 'application/octet-stream' } })
  }

  const list = { meeting: meetings, idea: ideas, note: notes, file: files }
  const item = editor?.id ? list[editor.kind].find(x => x.id === editor.id) : null
  const head = !editor ? '' : item
    ? (item.created_by === me ? 'Your ' : namer.first(item.created_by) + '’s ') + editor.kind
    : editor.kind === 'file' ? 'Label your file' : 'New ' + editor.kind
  const closeEditor = () => setEditor(null)

  return (
    <div className="ag-root">
      <div className="ag-shell">
        <TopBar q={q} setQ={setQ} people={people} meId={me} group={group} tasks={tasks} peopleOpen={start.peopleOpen}
          onInvite={() => say('Invite links arrive in Stage 3')} />
        <main className="ag-main">
          <header className="ag-head">
            <h1>Agile<span>Space</span></h1>
            <span className={'ag-sync' + (sync === 'offline' ? ' warn' : '')} role="status">{SYNC[sync]}</span>
            {tab === 'board' && <button type="button" className="ag-cta" onClick={() => setAdding(true)}><span aria-hidden="true">+</span>Add</button>}
          </header>
          <div className="ag-sub">
            <div className="ag-tabs" role="tablist" aria-label="Agile Space views">
              <span className="ag-pill" aria-hidden="true" style={{ transform: tab === 'board' ? 'translateX(0)' : 'translateX(100%)' }} />
              <button type="button" role="tab" className="ag-tab" aria-selected={tab === 'board'} onClick={() => goTab('board')}>Board<span className="ag-count">{tasks.length}</span></button>
              <button type="button" role="tab" className="ag-tab" aria-selected={tab === 'huddle'} onClick={() => goTab('huddle')}>Huddle<span className="ag-count">{huddleCount}</span></button>
            </div>
            <div className="ag-proj">
              <div className="ag-proj-name"><b>{group.name}</b>{group.due_on && <>, due {dayLabel(group.due_on)}</>}</div>
              <div className="ag-prog">
                <span className="ag-prog-track" aria-hidden="true"><span className="ag-prog-fill ag-bar" style={{ width: tasks.length ? Math.round((done / tasks.length) * 100) + '%' : 0 }} /></span>
                <span>{done} of {tasks.length} done</span>
              </div>
            </div>
          </div>
          {tab === 'board'
            ? <Board tasks={tasks} sections={data.sections} namer={namer} q={q} litId={litId} landId={landId} openId={taskId}
                onOpen={id => { setTaskId(id); setLitId(null) }} onMove={move} onLink={openLink} />
            : <Huddle data={data} namer={namer} q={q}
                onOpen={(kind, id) => setEditor({ kind, id })} onAdd={kind => setEditor({ kind, id: null })}
                onReply={reply} onLike={i => actions.toggleLike(i.id)} onMakeTask={makeTask} onShowTask={showTask} onFile={chooseFile} />}
        </main>
      </div>

      {task && <TaskPanel task={task} data={data} namer={namer} nudged={nudged.has(task.id)} say={say}
        onClose={() => setTaskId(null)} onMove={move} onLink={openLink} onNudge={nudge}
        onOpenFile={id => { setTaskId(null); setTab('huddle'); setEditor({ kind: 'file', id }) }}
        onOpenIdea={id => { setTaskId(null); setTab('huddle'); setEditor({ kind: 'idea', id }) }} />}
      {adding && <AddTaskForm data={data} onClose={() => setAdding(false)} onAdd={addTask} />}
      {editor?.kind === 'meeting' && <MeetingForm meeting={item} head={head} onClose={closeEditor}
        onSave={async m => { await actions.saveMeeting(m); closeEditor(); say(m.id ? 'Saved' : 'Meeting added') }} />}
      {editor?.kind === 'file' && <FileForm file={item || editor.draft} head={head} tasks={tasks} onClose={closeEditor}
        onSave={async f => { await actions.saveFile(f); closeEditor(); say(f.id ? 'Saved' : 'File added') }} />}
      {(editor?.kind === 'note' || editor?.kind === 'idea') && <NoteEditor key={editor.id || 'new'} item={item} head={head} onClose={closeEditor} say={say} />}
      <Toast toast={toast} onClear={clear} />
    </div>
  )
}
