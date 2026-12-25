import { useEffect, useMemo, useRef, useState } from 'react'
import TopBar from './TopBar.jsx'
import Board from './Board.jsx'
import Huddle from './Huddle.jsx'
import TaskPanel from './TaskPanel.jsx'
import AddTaskForm from './AddTaskForm.jsx'
import MeetingForm from './MeetingForm.jsx'
import FileForm from './FileForm.jsx'
import NoteEditor from './NoteEditor.jsx'
import ProjectMenu from './ProjectMenu.jsx'
import ProjectDetails from './ProjectDetails.jsx'
import InviteDialog from './InviteDialog.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import StartProject from './StartProject.jsx'
import Dialog from './Dialog.jsx'
import { COL_LABEL, COL_LINK } from './board.js'
import { Toast, useToast } from './Toast.jsx'
import { firstName, makeNamer, orderPeople } from '../lib/people.js'

const FAILED = 'That didn’t save. Check your connection and try again'
const SYNC = { synced: 'Everything synced', saving: 'Saving…', offline: 'Not connected' }
const LINK_NAME = Object.fromEntries(Object.values(COL_LINK).map(l => [l.slot, l.label]))

// One open project: the top bar, the Board and Huddle tabs, and every panel and form.
// `actions` is the database layer (or the ?mock stand-in); this component never talks to Supabase itself.
export default function Workspace({ data, actions, sync = 'synced', start = {}, api, groups, welcome, onWelcomed, onOpen, onCreate, onInvite, onChanged, onSignOut }) {
  const { me, group, members, tasks, meetings, ideas, notes, files } = data
  const [tab, setTab] = useState(start.tab || 'board')
  const [q, setQ] = useState('')
  const [taskId, setTaskId] = useState(start.taskId || null)
  const [adding, setAdding] = useState(false)
  const [editor, setEditor] = useState(start.editor || null) // { kind: 'meeting'|'idea'|'note'|'file', id, draft }
  const [litId, setLitId] = useState(null)
  const [landId, setLandId] = useState(null)
  const [nudged, setNudged] = useState(() => new Set())
  const [panel, setPanel] = useState(start.panel || null) // 'invite' | 'details' | 'start'
  const [asking, setAsking] = useState(null) // a ConfirmDialog's words and what to do
  const picked = useRef(null) // the File the student chose, kept until it is uploaded (Stage 5)
  const { toast, say, clear } = useToast()

  const namer = useMemo(() => makeNamer(members, me), [members, me])
  const people = useMemo(() => orderPeople(members, me), [members, me])
  const isOwner = members.some(m => m.user_id === me && m.role === 'owner')
  const task = tasks.find(t => t.id === taskId)
  const done = tasks.filter(t => t.col === 'done').length
  const huddleCount = meetings.length + ideas.length + notes.length + files.length

  useEffect(() => {
    if (!welcome) return
    onWelcomed()
    if (welcome === 'invite') setPanel('invite'); else say(`You’re in. Welcome to ${group.name}`)
  }, [welcome, onWelcomed, say, group.name])

  // Runs a change and says so if it didn't save. Gives back whether it worked.
  async function attempt(fn) { try { await fn(); return true } catch { say(FAILED); return false } }

  function goTab(next) { setTab(next); setLitId(null); setLandId(null) }

  function move(id, col, position) {
    const t = tasks.find(x => x.id === id)
    if (!t || (t.col === col && position == null)) return
    const before = { col: t.col, position: t.position }
    setLandId(id); setLitId(null)
    actions.moveTask(id, col, position).catch(() => {
      say('Couldn’t save that move, so the card is back where it was')
    })
    say(`${t.title} moved to ${COL_LABEL[col]}`, 'Undo', () => { setLandId(id); attempt(() => actions.moveTask(id, before.col, before.position)) })
  }

  function showTask(id) { setTab('board'); setLitId(id); setLandId(id); setEditor(null); setTaskId(null); setQ(''); clear() }

  function openLink(slot) {
    const link = data.links?.[slot]
    if (link?.url) window.open(link.url, '_blank', 'noopener,noreferrer')
    else say(`No ${LINK_NAME[slot].toLowerCase()} has been added yet`)
  }

  async function addTask(fields) {
    let id
    if (!await attempt(async () => { id = await actions.addTask(fields) })) return
    setAdding(false); setTab('board'); setLandId(id)
    say(`${fields.title} added to To do`)
  }

  async function makeTask(idea) {
    let id
    if (!await attempt(async () => { id = await actions.ideaToTask(idea.id) })) return
    say('Added to To do on the Board', 'See it', () => showTask(id))
  }

  async function reply(meeting, answer) {
    if (!await attempt(() => actions.setReply(meeting.id, answer))) return
    // There is no StudyStyle calendar yet, so nothing is added anywhere. When there is one,
    // connect it in this one place.
    if (answer === 'yes') say('You’re going')
  }

  async function nudge(t) {
    if (!await attempt(() => actions.nudge(t.id))) return
    setNudged(s => new Set(s).add(t.id))
    say(namer.first(t.owner_id) + ' has been nudged')
  }

  function chooseFile(file) {
    if (!actions.saveFile) { say('Adding files arrives in Stage 5'); return }
    picked.current = file
    setEditor({ kind: 'file', id: null, draft: { file_name: file.name, size: file.size, mime: file.type || 'application/octet-stream' } })
  }

  function addItem(kind) {
    if (kind !== 'meeting' && !actions.saveFile) { say('Notes and ideas arrive in Stage 5'); return }
    setEditor({ kind, id: null })
  }

  // ---- the project itself
  async function saveDetails(fields, sections) {
    await actions.saveDetails(fields, sections)
    setPanel(null); say('Saved'); onChanged()
  }
  const askRemove = m => setAsking({
    title: `Remove ${m.full_name || 'this person'}?`, yes: 'Remove',
    text: 'They won’t be able to open the project any more. Their work stays, and any invite links are turned off.',
    go: async () => { await actions.removeMember(m.user_id); setAsking(null); say(`${firstName(m.full_name) || 'They'} has been removed`) },
  })
  async function askDelete(leaving) {
    let boards = 0
    if (!await attempt(async () => { boards = await api.countBoards(group.id) })) return
    const n = (count, one, many = one + 's') => count > 0 && `${count} ${count === 1 ? one : many}`
    const parts = [n(tasks.length, 'task'), n(meetings.length, 'meeting'), n(ideas.length, 'idea'), n(notes.length, 'note'), n(files.length, 'file'), n(boards, 'whiteboard')].filter(Boolean)
    const what = parts.length ? `the project and its ${parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0]}` : 'the project'
    setAsking({
      title: `${leaving ? 'Leave' : 'Delete'} ${group.name}?`, yes: 'Delete project',
      text: `${leaving ? 'You’re the only one here, so leaving deletes' : 'This deletes'} ${what}${members.length > 1 ? ', for everyone' : ''}. It can’t be undone.`,
      go: async () => { await api.deleteGroup(group.id); await onChanged(true) },
    })
  }
  function askLeave() {
    if (members.length === 1) { askDelete(true); return }
    const next = members.filter(m => m.user_id !== me).sort((a, b) => a.joined_at.localeCompare(b.joined_at))[0]
    setAsking({
      title: `Leave ${group.name}?`, yes: 'Leave',
      text: `You won’t be able to open it unless someone invites you back. Your work stays.${isOwner ? ` ${firstName(next.full_name) || 'The longest-standing member'} will become the owner.` : ''}`,
      go: async () => { await api.removeMember(group.id, me); await onChanged(true) },
    })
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
          onInvite={() => setPanel('invite')} />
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
              <ProjectMenu group={group} groups={groups} isOwner={isOwner} startOpen={start.projectsOpen} onOpen={onOpen}
                onStart={() => setPanel('start')} onDetails={() => setPanel('details')} onLeave={askLeave} onSignOut={onSignOut} />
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
                onOpen={(kind, id) => setEditor({ kind, id })} onAdd={addItem}
                onReply={reply} onLike={i => attempt(() => actions.toggleLike(i.id))} onMakeTask={makeTask} onShowTask={showTask} onFile={chooseFile} />}
        </main>
      </div>

      {task && <TaskPanel task={task} data={data} namer={namer} nudged={nudged.has(task.id)} say={say}
        onClose={() => setTaskId(null)} onMove={move} onLink={openLink} onNudge={nudge}
        onOpenFile={id => { setTaskId(null); setTab('huddle'); setEditor({ kind: 'file', id }) }}
        onOpenIdea={id => { setTaskId(null); setTab('huddle'); setEditor({ kind: 'idea', id }) }} />}
      {adding && <AddTaskForm data={data} onClose={() => setAdding(false)} onAdd={addTask} />}
      {editor?.kind === 'meeting' && <MeetingForm meeting={item} head={head} onClose={closeEditor}
        onSave={async m => { if (!await attempt(() => actions.saveMeeting(m))) return; closeEditor(); say(m.id ? 'Saved' : 'Meeting added') }} />}
      {editor?.kind === 'file' && <FileForm file={item || editor.draft} head={head} tasks={tasks} onClose={closeEditor}
        onSave={async f => { await actions.saveFile(f); closeEditor(); say(f.id ? 'Saved' : 'File added') }} />}
      {(editor?.kind === 'note' || editor?.kind === 'idea') && <NoteEditor key={editor.id || 'new'} item={item} head={head} onClose={closeEditor} say={say} />}
      {panel === 'invite' && <InviteDialog api={api} group={group} count={members.length} isOwner={isOwner} onClose={() => setPanel(null)} say={say} />}
      {panel === 'details' && isOwner && <ProjectDetails data={data} onClose={() => setPanel(null)} onSave={saveDetails} onRemove={askRemove} onDelete={() => askDelete(false)} />}
      {panel === 'start' && <Dialog label="Start a group project" onClose={() => setPanel(null)}><h2>Start a group project</h2><StartProject onCreate={onCreate} onInvite={onInvite} onCancel={() => setPanel(null)} /></Dialog>}
      {asking && <ConfirmDialog title={asking.title} text={asking.text} yes={asking.yes} onYes={asking.go} onClose={() => setAsking(null)} />}
      <Toast toast={toast} onClear={clear} />
    </div>
  )
}
