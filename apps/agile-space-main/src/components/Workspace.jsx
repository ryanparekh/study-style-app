import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import TopBar from './TopBar.jsx'
import Board from './Board.jsx'
import Huddle from './Huddle.jsx'
import TaskPanel from './TaskPanel.jsx'
import TaskForm from './TaskForm.jsx'
import LinkForm from './LinkForm.jsx'
import ShelfForm from './shelf/ShelfForm.jsx'
import MeetingForm from './meeting/MeetingForm.jsx'
import AskForm from './ask/AskForm.jsx'
import FileForm from './FileForm.jsx'
import ProjectMenu from './ProjectMenu.jsx'
import ProjectDetails from './ProjectDetails.jsx'
import InviteDialog from './InviteDialog.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import StartProject from './StartProject.jsx'
import Dialog from './Dialog.jsx'
import { Cross } from './icons.jsx'
import { COL_LABEL, LINK_NAME, byPosition, placeCard } from './board.js'
import { findHuddle, findTasks } from '../lib/search.js'
import { finishedNow, myVote, plainWhy, pollState, whyDoc } from '../lib/ask.js'
import { dropDraft, leftOverDrafts } from '../lib/drafts.js'
import { boardUrl, noteAddress } from '../lib/whiteboard.js'
import { fileProblem, opensInTab } from '../lib/files.js'
import { Toast, useToast } from './Toast.jsx'
import { firstName, makeNamer, orderPeople } from '../lib/people.js'

// The editor loads when a note, or an idea with more than plain text in it, is first opened.
const NoteEditor = lazy(() => import('./NoteEditor.jsx'))

const FAILED = 'That didn’t save. Check your connection and try again'
// Two people can act on the same card at the same moment. The database says which rule got in the way (007_ask_the_group.sql).
const WHY = {
  AG001: 'Someone has voted, so the question and choices can’t change now',
  AG002: 'This poll has already closed',
  AG003: 'Someone else got there first',
  AG004: 'Someone just changed this idea. Press Save again to use yours',
}
const SYNC = { synced: 'Everything synced', saving: 'Saving…', offline: 'Not connected' }

// One open project: the top bar, the Board and Huddle tabs, and every panel and form.
// `actions` is the database layer (or the ?mock stand-in); this component never talks to Supabase itself.
export default function Workspace({ data, actions, sync = 'synced', start = {}, api, address, go, groups, welcome, onWelcomed, onOpen, onCreate, onInvite, onChanged, onSignOut }) {
  const { me, group, members, tasks, meetings, ideas, notes, files, polls, helps } = data
  const [tab, setTab] = useState(start.tab || 'board')
  const [q, setQ] = useState('')
  const [taskId, setTaskId] = useState(start.taskId || null)
  const [adding, setAdding] = useState(false)
  const [editor, setEditor] = useState(start.editor || null) // { kind: 'meeting'|'file'|'ask'|'poll'|'idea'|'help', id, draft }
  const [fresh, setFresh] = useState(null) // a note being started: { kind, id }
  const [litId, setLitId] = useState(null)
  const [landId, setLandId] = useState(null)
  const [linkSlot, setLinkSlot] = useState(null) // which column-top link is being set
  const [editTask, setEditTask] = useState(false)
  const [panel, setPanel] = useState(start.panel || null) // 'invite' | 'details' | 'start'
  const [asking, setAsking] = useState(null) // a ConfirmDialog's words and what to do
  const askDraft = useRef(null) // what was typed in Ask something, if they clicked away by accident
  const [atBottom] = useState(() => finishedNow(data))
  const picked = useRef(null) // the File the student chose, kept until it is uploaded
  const { toast, say, clear } = useToast()

  const namer = useMemo(() => makeNamer(members, me), [members, me])
  const people = useMemo(() => orderPeople(members, me), [members, me])
  const isOwner = members.some(m => m.user_id === me && m.role === 'owner')
  const task = tasks.find(t => t.id === taskId)
  const done = tasks.filter(t => t.col === 'done').length
  const huddleCount = meetings.length + ideas.length + polls.length + helps.length + notes.length + files.length

  useEffect(() => {
    if (!welcome) return
    onWelcomed()
    if (welcome === 'invite') setPanel('invite'); else say(`You’re in. Welcome to ${group.name}`)
  }, [welcome, onWelcomed, say, group.name])

  // Runs a change and says so if it didn't save. Gives back whether it worked.
  async function attempt(fn) { try { await fn(); return true } catch (e) { say(WHY[e.code] || FAILED); return false } }

  // ---- notes and ideas. The page address says which one is open, so it can be refreshed, shared or come back to.
  const written = address.note ? { kind: 'note', id: address.note } : address.idea ? { kind: 'idea', id: address.idea } : fresh
  const writtenItem = written && (written.kind === 'note' ? notes : ideas).find(x => x.id === written.id)
  const openDoc = (kind, id, full, replace) => { setTab('huddle'); go({ project: group.id, [kind]: id, full: full ? '1' : null }, { replace }) }
  const closeDoc = () => { setFresh(null); go({ project: group.id }, { replace: true }) }
  const lost = written && !writtenItem && written.id !== fresh?.id
  useEffect(() => { if (lost) { say('That isn’t in this project any more'); go({ project: group.id }, { replace: true }) } }, [lost, say, go, group.id])
  useEffect(() => { if (address.note || address.idea) setTab('huddle') }, [address.note, address.idea])
  // Writing that never got saved, from a dropped connection or a closed tab, goes in now.
  const rescuing = useRef(false)
  const openId = written?.id
  const rescue = useCallback(async () => {
    if (rescuing.current) return
    rescuing.current = true
    try {
      for (const d of await leftOverDrafts(me, group.id)) {
        if (d.id === openId) continue
        let r = await actions.saveDoc(d.kind, d)
        if (r.status !== 'saved') r = await actions.saveDoc(d.kind, { ...d, id: crypto.randomUUID(), version: null, title: d.title.slice(0, 185) + ' (my version)' })
        if (r.status !== 'saved') continue
        dropDraft(me, group.id, d.kind, d.id)
        say(`${r.row.title} is saved now`)
      }
    } catch { /* still not connected: it stays on this device for next time */ }
    rescuing.current = false
  }, [actions, group.id, me, openId, say])
  useEffect(() => { if (sync === 'synced') rescue() }, [sync, rescue])
  // A sketch is drawn on inside its note, or in the Whiteboard app in a new tab (this one, if the browser blocks that).
  const toBoard = api.boardUrl || boardUrl
  const boardFrame = useCallback(id => toBoard(id, { small: 1 }), [toBoard])
  function openBoard(board, id, tab) {
    const back = noteAddress(group.id, written.kind, id, full)
    if (!tab) { window.location.assign(toBoard(board, { back })); return }
    tab.location.replace(new URL(toBoard(board, { back, tab: 1 }), window.location.href))
    // Whiteboard saves its last picture as they leave it, so look once more just after they come back.
    const again = () => { if (document.visibilityState !== 'visible') return; document.removeEventListener('visibilitychange', again); setTimeout(() => actions.boardDrawn(board, null), 3000) }
    document.addEventListener('visibilitychange', again)
  }
  const askDeleteDoc = forget => setAsking({
    title: `Delete ${writtenItem.title}?`, yes: 'Delete', text: 'It goes for the whole group. Any boards in it are kept in Whiteboard. It can’t be undone.',
    go: async () => { await actions.deleteDoc(written.kind, written.id); forget(); setAsking(null); closeDoc(); say('Deleted') },
  })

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
    if (f.url) { window.open(f.url, '_blank', 'noopener,noreferrer'); return }
    const tabbed = opensInTab(f.file_name) ? window.open('', '_blank') : null
    if (tabbed) tabbed.opener = null
    try { const url = await actions.fileUrl(f); if (tabbed) tabbed.location.replace(url); else window.location.assign(url) }
    catch { tabbed?.close(); say('That file didn’t open. Check your connection and try again') }
  }
  // The brief and Our work are files (or shared links) with a mark on them, so they show in the Huddle's Files as well.
  // Only in ?mock so far: the real app keeps its plain links until the database can hold the mark.
  const brief = files.find(f => f.kind === 'brief'), work = files.filter(f => f.kind === 'work')
  const links = data.shelves ? { ...data.links, brief, deck: work.length ? { list: true } : null } : data.links
  const shelf = data.shelves && { brief: 'brief', deck: 'work' }[linkSlot]
  async function saveShelf(items, onProgress, onDone) {
    for (const [i, item] of items.entries()) {
      await actions.addFile({ ...item, kind: shelf, task_id: null }, p => onProgress((i + p) / items.length))
      onDone(item)
    }
    setLinkSlot(null)
    say(shelf === 'brief' ? 'Brief added. It’s in Files too' : `${items.length === 1 ? items[0].label : items.length + ' things'} added to Our work`, 'See in Files', () => { goTab('huddle'); clear() })
  }
  function openLink(slot) {
    clear() // an old message would sit on top of the form's button on a phone
    if (data.shelves && slot === 'deck') { setLinkSlot(slot); return }
    const link = links[slot]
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
    setTimeout(() => document.querySelector(`[data-card="${id}"]`)?.scrollIntoView({ block: 'nearest' }), 60) // it goes last, which may be out of view
    say(`${fields.title} added to To do`)
  }
  async function saveTask(fields) { if (await attempt(() => actions.updateTask(task.id, fields))) { setEditTask(false); say('Saved') } }
  const askDeleteTask = () => setAsking({
    title: `Delete ${task.title}?`, yes: 'Delete task', text: 'It goes for the whole group. Its files stay in the Huddle. It can’t be undone.',
    go: async () => { await actions.deleteTask(task.id); setAsking(null); setEditTask(false); setTaskId(null); say('Task deleted') },
  })
  const canDelete = x => isOwner || x.created_by === me
  const DELETE = {
    poll: ['Everyone’s votes go with it.', p => actions.deletePoll(p.id)], idea: ['Its likes go with it.', i => actions.deleteDoc('idea', i.id)], help: ['It goes for the whole group.', h => actions.deleteHelp(h.id)],
    meeting: ['Everyone’s replies go with it.', m => actions.deleteMeeting(m.id)], file: ['Nobody in the group will be able to open it.', f => actions.deleteFile(f)],
  }
  const askDeleteItem = (kind, x) => setAsking({
    title: ['poll', 'idea', 'help'].includes(kind) ? `Delete this ${kind === 'help' ? 'request' : kind}?` : `Delete ${x.label || x.title || 'this ' + kind}?`, yes: 'Delete', text: DELETE[kind][0] + ' It can’t be undone.',
    go: async () => { await DELETE[kind][1](x); setAsking(null); setEditor(null); setLinkSlot(null); say('Deleted') },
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

  // ---- Ask the group
  function showAsk(id) {
    setTab('huddle'); setEditor(null); setTaskId(null); setQ(''); setLitId(null); setLandId(null); clear()
    setTimeout(() => { setLandId(id); document.querySelector(`[data-ask="${id}"]`)?.scrollIntoView({ block: 'nearest' }) }, 60)
  }
  const ask = {
    landId,
    // Ideas are the group's. A poll or request opens for whoever asked, and for the project's owner, who can delete it.
    canOpen: (kind, x) => kind === 'idea' || canDelete(x),
    on: {
      open: (kind, x) => (kind === 'idea' && plainWhy(x.content) === null ? openDoc('idea', x.id) : setEditor({ kind, id: x.id })),
      showTask, like: i => attempt(() => actions.toggleLike(i.id)), ideaTask: makeTask,
      async vote(p, choice) {
        let now
        if (!await attempt(async () => { now = await actions.vote(p.id, myVote(p, me) === choice ? null : choice) })) return
        if (!now) return // it wasn't the last vote needed
        const s = pollState(now, members)
        say('Everyone’s voted. ' + (s.winner ? s.winner.label + ' it is' : 'It’s a tie'), 'Undo', () => attempt(() => actions.undoVote(p.id)))
      },
      async close(p) {
        if (await attempt(() => actions.closePoll(p.id))) say(pollState(p, members).leaders.length > 1 ? 'Poll closed. It’s a tie' : 'Poll closed', 'Undo', () => attempt(() => actions.reopenPoll(p.id)))
      },
      async pickWinner(p, c) { if (await attempt(() => actions.pickWinner(p.id, c.id))) say(`${c.label} it is`, 'Undo', () => attempt(() => actions.pickWinner(p.id, null))) },
      async reopen(p) { if (await attempt(() => actions.reopenPoll(p.id))) say('The poll is open again') },
      async pollTask(p) {
        let id
        if (await attempt(async () => { id = await actions.pollToTask(p.id) })) say('Added to To do on the Board', 'See it', () => showTask(id))
      },
      async offer(h, yes) {
        if (await attempt(() => actions.offerHelp(h.id, yes)) && yes) say(namer.member(h.created_by) ? `We’ll let ${namer.first(h.created_by)} know` : 'You’re helping', 'Undo', () => attempt(() => actions.offerHelp(h.id, false)))
      },
      async sorted(h) {
        if (await attempt(() => actions.sortHelp(h.id, true))) say(h.created_by === me ? 'Marked as sorted' : 'Marked as sorted. Nice one', 'Undo', () => attempt(() => actions.sortHelp(h.id, false)))
      },
    },
  }
  async function saveAsk(kind, f) {
    const old = editor.id ? { id: editor.id } : {}
    let id, problem
    if (!await attempt(async () => {
      try {
        if (kind === 'poll') id = await actions.savePoll({ ...old, title: f.title, closes_on: f.closes_on, choices: f.choices })
        else if (kind === 'idea') id = await actions.saveIdea({ ...old, title: f.title, content: whyDoc(f.why), section_id: f.section_id, version: f.version })
        else id = await actions.saveHelp({ ...old, title: f.title, task_id: f.task_id, to_user: f.to_user })
      } catch (e) { problem = e.code; throw e }
    })) return problem
    askDraft.current = null; closeEditor()
    if (old.id) { say('Saved'); return }
    showAsk(id)
    say({ poll: 'Poll added', idea: 'Idea added', help: `We’ll let ${f.to_user ? namer.first(f.to_user) : 'the group'} know` }[kind])
  }
  // Someone asked me for help, or offered to help me. Shown in the same strip as nudges, one at a time.
  const asked = helps.find(h => h.to_user === me && !h.asked_seen && !h.sorted_at && !h.helper_id)
  const offered = helps.find(h => h.created_by === me && h.helper_id && !h.offer_seen && !h.sorted_at)

  // The database allows one nudge per person per task per day, counted in UTC.
  const nudgedToday = t => data.nudges.some(n => n.task_id === t.id && n.from_user === me && n.nudged_on === new Date().toISOString().slice(0, 10))
  async function nudge(t) {
    if (await attempt(() => actions.nudge(t.id))) say(namer.first(t.owner_id) + ' will see it when they next open the project')
  }
  // Nudges for me, about work that is still open.
  const nudges = data.nudges.filter(n => n.to_user === me && !n.seen)
  const nudge1 = nudges.find(n => tasks.some(t => t.id === n.task_id && t.owner_id === me && t.col !== 'done'))
  const seen = () => attempt(() => actions.nudgesSeen(nudges.filter(n => n.task_id === nudge1.task_id).map(n => n.id)))

  const news = nudge1 ? { text: namer.first(nudge1.from_user) + ' nudged you about', what: tasks.find(t => t.id === nudge1.task_id).title, seen, go: () => showTask(nudge1.task_id) }
    : asked ? { text: namer.first(asked.created_by) + ' asked you for help:', what: asked.title, seen: () => attempt(() => actions.helpSeen(asked.id)), go: () => showAsk(asked.id) }
    : offered ? { text: namer.first(offered.helper_id) + ' can help you with', what: offered.title, seen: () => attempt(() => actions.helpSeen(offered.id)), go: () => showAsk(offered.id) } : null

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
    if (kind !== 'note') setEditor({ kind, id: null }); else setFresh({ kind, id: crypto.randomUUID() })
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
    const parts = [n(tasks.length, 'task'), n(meetings.length, 'meeting'), n(polls.length, 'poll'), n(ideas.length, 'idea'), n(helps.length, 'request for help', 'requests for help'), n(notes.length, 'note'), n(files.length, 'file'), n(boards, 'whiteboard')].filter(Boolean)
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

  // Search looks through the whole project. Each tab shows its own matches and points to the other's.
  const foundTasks = useMemo(() => findTasks(data, namer, q), [data, namer, q])
  const foundHuddle = useMemo(() => findHuddle(data, namer, q, atBottom), [data, namer, q, atBottom])
  const elsewhere = !q.trim() ? 0 : tab === 'board' ? Object.values(foundHuddle).reduce((n, l) => n + l.length, 0) : foundTasks.length
  const other = tab === 'board' ? 'huddle' : 'board'

  const list = { meeting: meetings, file: files, poll: polls, idea: ideas, help: helps, ask: [] }
  const item = editor?.id ? list[editor.kind].find(x => x.id === editor.id) : null
  const head = !editor ? '' : item
    ? (item.created_by === me ? 'Your ' : namer.first(item.created_by) + '’s ') + (editor.kind === 'help' ? 'request' : editor.kind)
    : editor.kind === 'file' ? 'Label your file' : 'New ' + editor.kind
  const closeEditor = () => setEditor(null)

  const full = !!address.full && !!writtenItem
  const doc = written && !lost && (
    <Suspense fallback={null}>
      <NoteEditor key={written.id} kind={written.kind} id={written.id} item={writtenItem} full={full} me={me} groupId={group.id} groupName={group.name} boards={data.boards} namer={namer} actions={actions} say={say}
        head={!writtenItem ? 'New ' + written.kind : (writtenItem.created_by === me ? 'Your ' : namer.first(writtenItem.created_by) + '’s ') + written.kind}
        onSaved={() => openDoc(written.kind, written.id, false, true)} onFull={next => openDoc(written.kind, written.id, next)}
        boardFrame={boardFrame} onOpenBoard={openBoard}
        onDelete={writtenItem && canDelete(writtenItem) ? askDeleteDoc : null} onClose={closeDoc} />
    </Suspense>
  )
  const asks = asking && <ConfirmDialog title={asking.title} text={asking.text} yes={asking.yes} onYes={asking.go} onClose={() => setAsking(null)} />
  if (full) return <>{doc}{asks}<Toast toast={toast} onClear={clear} /></>

  return (
    <div className="ag-root">
      <div className="ag-shell">
        <TopBar q={q} setQ={setQ} people={people} meId={me} group={group} tasks={tasks} peopleOpen={start.peopleOpen}
          onInvite={() => setPanel('invite')} />
        <main className="ag-main">
          <header className="ag-head">
            <h1>Agile<span>Space</span></h1>
            <span className={'ag-sync' + (sync === 'offline' ? ' warn' : '')} role="status">{SYNC[sync]}</span>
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
          {news && (
            <div className="ag-strip" role="status"><span>{news.text} <b>{news.what}</b></span>
              <button type="button" className="ag-textlink" onClick={() => { news.seen(); news.go() }}>See it</button>
              <button type="button" className="ag-x" aria-label="Dismiss" onClick={news.seen}><Cross /></button></div>
          )}
          {elsewhere > 0 && <div className="ag-strip calm" role="status"><span>{elsewhere === 1 ? '1 match' : `${elsewhere} matches`} {tab === 'board' ? 'in the Huddle' : 'on the Board'}</span><button type="button" className="ag-textlink" onClick={() => goTab(other)}>Show {elsewhere === 1 ? 'it' : 'them'}</button></div>}
          {tab === 'board'
            ? <Board tasks={tasks} found={foundTasks} sections={data.sections} links={links} namer={namer} q={q} litId={litId} landId={landId} openId={taskId}
                onOpen={id => { setTaskId(id); setLitId(null) }} onAdd={() => setAdding(true)} onPlace={place} onLink={openLink} onEditLink={setLinkSlot} />
            : <Huddle data={data} found={foundHuddle} namer={namer} q={q}
                onOpen={(kind, id) => (kind === 'note' ? openDoc(kind, id) : setEditor({ kind, id }))} onAdd={addItem}
                onReply={reply} onFile={chooseFile} ask={ask} />}
        </main>
      </div>

      {task && <TaskPanel task={task} data={data} namer={namer} nudged={nudgedToday(task)} onEdit={() => setEditTask(true)} onAddFile={chooseFile}
        onClose={() => { setTaskId(null); setEditTask(false) }} onMove={move} onLink={openLink} onNudge={nudge}
        onOpenFile={id => { setTaskId(null); setTab('huddle'); setEditor({ kind: 'file', id }) }} onShowAsk={showAsk} />}
      {adding && <TaskForm data={data} onClose={() => setAdding(false)} onSave={addTask} />}
      {task && editTask && <TaskForm data={data} task={task} onClose={() => setEditTask(false)} onSave={saveTask} onDelete={isOwner || task.created_by === me ? askDeleteTask : null} />}
      {shelf && <ShelfForm shelf={shelf} have={shelf === 'brief' ? [brief].filter(Boolean) : work} me={me} namer={namer} onSave={saveShelf} onOpen={openFile} onClose={() => setLinkSlot(null)}
        onDelete={shelf === 'brief' && brief && canDelete(brief) ? () => askDeleteItem('file', brief) : null} />}
      {linkSlot && !shelf && <LinkForm slot={linkSlot} link={data.links[linkSlot]} onClose={() => setLinkSlot(null)} onSave={saveLink} onRemove={removeLink} />}
      {editor?.kind === 'meeting' && <MeetingForm meeting={item} head={head} onClose={closeEditor}
        onDelete={item && canDelete(item) ? () => askDeleteItem('meeting', item) : null}
        onSave={async m => { if (!await attempt(() => actions.saveMeeting(m))) return; closeEditor(); say(m.id ? 'Saved' : 'Meeting added') }} />}
      {editor && ['ask', 'poll', 'idea', 'help'].includes(editor.kind) && (editor.kind === 'ask' || item) && <AskForm key={editor.id || 'new'} item={item} kind={editor.kind} draft={askDraft.current} data={data} people={people} namer={namer} head={head}
        onSave={saveAsk} onDelete={item && canDelete(item) ? () => askDeleteItem(editor.kind, item) : null} onClose={d => { if (!editor.id) askDraft.current = d; closeEditor() }} />}
      {editor?.kind === 'file' && <FileForm file={item || editor.draft} head={head} tasks={tasks} onClose={closeEditor} canDelete={item && canDelete(item)}
        onOpen={() => openFile(item)} onDelete={() => askDeleteItem('file', item)} onShowTask={showTask} onSave={saveFile} />}
      {!full && doc}
      {panel === 'invite' && <InviteDialog api={api} group={group} count={members.length} isOwner={isOwner} onClose={() => setPanel(null)} say={say} />}
      {panel === 'details' && isOwner && <ProjectDetails data={data} onClose={() => setPanel(null)} onSave={saveDetails} onRemove={askRemove} onDelete={() => askDelete(false)} />}
      {panel === 'start' && <Dialog label="Start a group project" onClose={() => setPanel(null)}><h2>Start a group project</h2><StartProject onCreate={onCreate} onInvite={onInvite} onCancel={() => setPanel(null)} /></Dialog>}
      {asks}
      <Toast toast={toast} onClear={clear} />
    </div>
  )
}
