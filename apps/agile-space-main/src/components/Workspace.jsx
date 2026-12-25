import { useEffect, useMemo, useRef, useState } from 'react'
import TopBar from './TopBar.jsx'
import Board from './Board.jsx'
import Huddle from './Huddle.jsx'
import TaskPanel from './TaskPanel.jsx'
import TaskForm from './TaskForm.jsx'
import LinkForm from './LinkForm.jsx'
import MeetingForm from './MeetingForm.jsx'
import FileForm from './FileForm.jsx'
import NoteEditor from './NoteEditor.jsx'
import ProjectMenu from './ProjectMenu.jsx'
import ProjectDetails from './ProjectDetails.jsx'
import InviteDialog from './InviteDialog.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import StartProject from './StartProject.jsx'
import Dialog from './Dialog.jsx'
import { Cross } from './icons.jsx'
import { COL_LABEL, LINK_NAME, byPosition, placeCard } from './board.js'
import { fileProblem, opensInTab } from '../lib/files.js'
import { Toast, useToast } from './Toast.jsx'
import { firstName, makeNamer, orderPeople } from '../lib/people.js'

const FAILED = 'That didn’t save. Check your connection and try again'
const SYNC = { synced: 'Everything synced', saving: 'Saving…', offline: 'Not connected' }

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
  const [linkSlot, setLinkSlot] = useState(null) // which column-top link is being set
  const [editTask, setEditTask] = useState(false)
  const [panel, setPanel] = useState(start.panel || null) // 'invite' | 'details' | 'start'
  const [asking, setAsking] = useState(null) // a ConfirmDialog's words and what to do
  const picked = useRef(null) // the File the student chose, kept until it is uploaded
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

  // Moves a card to just above `before`, or last in the column. It moves at once and goes back if it can't be saved.
  function place(id, col, before = null) {
    const t = tasks.find(x => x.id === id)
    const spot = placeCard(tasks, id, col, before)
    if (!t || (t.col === col && t.position === spot.position)) return
    if (t.col === col && !spot.ids) { // dropped back where it was
      const cards = tasks.filter(x => x.col === col).sort(byPosition)
      if ((cards[cards.indexOf(t) + 1]?.id || null) === before) return
    }
    const was = { col: t.col, position: t.position }
    setLandId(id); setLitId(null)
    const saved = spot.ids ? actions.orderColumn(col, spot.ids) : actions.moveTask(id, col, spot.position)
    saved.catch(() => say('Couldn’t save that move, so the card is back where it was'))
    say(t.col === col ? `${t.title} moved` : `${t.title} moved to ${COL_LABEL[col]}`, 'Undo', () => { setLandId(id); attempt(() => actions.moveTask(id, was.col, was.position)) })
  }
  const move = (id, col) => place(id, col)

  function showTask(id) { setTab('board'); setLitId(id); setLandId(id); setEditor(null); setTaskId(null); setQ(''); clear() }

  // A new tab has to be opened during the click itself, before the private link has been fetched, or the browser blocks it.
  async function openFile(f) {
    const tabbed = opensInTab(f.file_name) ? window.open('', '_blank') : null
    if (tabbed) tabbed.opener = null
    try { const url = await actions.fileUrl(f); if (tabbed) tabbed.location.replace(url); else window.location.assign(url) }
    catch { tabbed?.close(); say('That file didn’t open. Check your connection and try again') }
  }
  function openLink(slot) {
    const link = data.links[slot]
    if (!link) setLinkSlot(slot)
    else if (link.url) window.open(link.url, '_blank', 'noopener,noreferrer')
    else openFile(link)
  }
  async function saveLink(value, onProgress) { await actions.saveLink(linkSlot, value, onProgress); setLinkSlot(null); say(LINK_NAME[linkSlot] + ' saved') }
  async function removeLink() { if (await attempt(() => actions.removeLink(linkSlot))) { setLinkSlot(null); say(LINK_NAME[linkSlot] + ' removed') } }

  async function addTask(fields) {
    let id
    if (!await attempt(async () => { id = await actions.addTask(fields) })) return
    setAdding(false); setTab('board'); setLandId(id)
    say(`${fields.title} added to To do`)
  }
  async function saveTask(fields) { if (await attempt(() => actions.updateTask(task.id, fields))) { setEditTask(false); say('Saved') } }
  const askDeleteTask = () => setAsking({
    title: `Delete ${task.title}?`, yes: 'Delete task', text: 'It goes for the whole group. Its files stay in the Huddle. It can’t be undone.',
    go: async () => { await actions.deleteTask(task.id); setAsking(null); setEditTask(false); setTaskId(null); say('Task deleted') },
  })
  const canDelete = x => isOwner || x.created_by === me
  const DELETE = { meeting: ['Everyone’s replies go with it.', m => actions.deleteMeeting(m.id)], file: ['Nobody in the group will be able to open it.', f => actions.deleteFile(f)] }
  const askDeleteItem = (kind, x) => setAsking({
    title: `Delete ${x.label || x.title || 'this ' + kind}?`, yes: 'Delete', text: DELETE[kind][0] + ' It can’t be undone.',
    go: async () => { await DELETE[kind][1](x); setAsking(null); setEditor(null); say('Deleted') },
  })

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

  // The database allows one nudge per person per task per day, counted in UTC.
  const nudgedToday = t => data.nudges.some(n => n.task_id === t.id && n.from_user === me && n.nudged_on === new Date().toISOString().slice(0, 10))
  async function nudge(t) {
    if (await attempt(() => actions.nudge(t.id))) say(namer.first(t.owner_id) + ' will see it when they next open the project')
  }
  // Nudges for me, about work that is still open.
  const nudges = data.nudges.filter(n => n.to_user === me && !n.seen)
  const nudge1 = nudges.find(n => tasks.some(t => t.id === n.task_id && t.owner_id === me && t.col !== 'done'))
  const seen = () => attempt(() => actions.nudgesSeen(nudges.filter(n => n.task_id === nudge1.task_id).map(n => n.id)))

  function chooseFile(file, taskId = null) {
    const problem = fileProblem(file)
    if (problem) { say(problem); return }
    picked.current = file
    setTaskId(null)
    setEditor({ kind: 'file', id: null, draft: { file_name: file.name, size: file.size, task_id: taskId } })
  }
  async function saveFile(fields, onProgress) {
    if (editor.id) await actions.updateFile(editor.id, fields); else await actions.addFile({ file: picked.current, ...fields }, onProgress)
    closeEditor(); setTab('huddle'); say(editor.id ? 'Saved' : 'File added')
  }

  function addItem(kind) {
    if (kind !== 'meeting' && !actions.saveNote) { say('Notes and ideas arrive in Stage 5'); return }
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
          {nudge1 && (
            <div className="ag-strip" role="status"><span>{namer.first(nudge1.from_user)} nudged you about <b>{tasks.find(t => t.id === nudge1.task_id).title}</b></span>
              <button type="button" className="ag-textlink" onClick={() => { seen(); showTask(nudge1.task_id) }}>See it</button>
              <button type="button" className="ag-x" aria-label="Dismiss" onClick={seen}><Cross /></button></div>
          )}
          {tab === 'board'
            ? <Board tasks={tasks} sections={data.sections} links={data.links} namer={namer} q={q} litId={litId} landId={landId} openId={taskId}
                onOpen={id => { setTaskId(id); setLitId(null) }} onPlace={place} onLink={openLink} onEditLink={setLinkSlot} />
            : <Huddle data={data} namer={namer} q={q}
                onOpen={(kind, id) => setEditor({ kind, id })} onAdd={addItem}
                onReply={reply} onLike={i => attempt(() => actions.toggleLike(i.id))} onMakeTask={makeTask} onShowTask={showTask} onFile={chooseFile} />}
        </main>
      </div>

      {task && <TaskPanel task={task} data={data} namer={namer} nudged={nudgedToday(task)} onEdit={() => setEditTask(true)} onAddFile={chooseFile}
        onClose={() => { setTaskId(null); setEditTask(false) }} onMove={move} onLink={openLink} onNudge={nudge}
        onOpenFile={id => { setTaskId(null); setTab('huddle'); setEditor({ kind: 'file', id }) }}
        onOpenIdea={id => { setTaskId(null); setTab('huddle'); setEditor({ kind: 'idea', id }) }} />}
      {adding && <TaskForm data={data} onClose={() => setAdding(false)} onSave={addTask} />}
      {task && editTask && <TaskForm data={data} task={task} onClose={() => setEditTask(false)} onSave={saveTask} onDelete={isOwner || task.created_by === me ? askDeleteTask : null} />}
      {linkSlot && <LinkForm slot={linkSlot} link={data.links[linkSlot]} onClose={() => setLinkSlot(null)} onSave={saveLink} onRemove={removeLink} />}
      {editor?.kind === 'meeting' && <MeetingForm meeting={item} head={head} onClose={closeEditor}
        onDelete={item && canDelete(item) ? () => askDeleteItem('meeting', item) : null}
        onSave={async m => { if (!await attempt(() => actions.saveMeeting(m))) return; closeEditor(); say(m.id ? 'Saved' : 'Meeting added') }} />}
      {editor?.kind === 'file' && <FileForm file={item || editor.draft} head={head} tasks={tasks} onClose={closeEditor} canDelete={item && canDelete(item)}
        onOpen={() => openFile(item)} onDelete={() => askDeleteItem('file', item)} onShowTask={showTask} onSave={saveFile} />}
      {(editor?.kind === 'note' || editor?.kind === 'idea') && <NoteEditor key={editor.id || 'new'} item={item} head={head} onClose={closeEditor} say={say} />}
      {panel === 'invite' && <InviteDialog api={api} group={group} count={members.length} isOwner={isOwner} onClose={() => setPanel(null)} say={say} />}
      {panel === 'details' && isOwner && <ProjectDetails data={data} onClose={() => setPanel(null)} onSave={saveDetails} onRemove={askRemove} onDelete={() => askDelete(false)} />}
      {panel === 'start' && <Dialog label="Start a group project" onClose={() => setPanel(null)}><h2>Start a group project</h2><StartProject onCreate={onCreate} onInvite={onInvite} onCancel={() => setPanel(null)} /></Dialog>}
      {asking && <ConfirmDialog title={asking.title} text={asking.text} yes={asking.yes} onYes={asking.go} onClose={() => setAsking(null)} />}
      <Toast toast={toast} onClear={clear} />
    </div>
  )
}
