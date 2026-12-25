// The rules behind the three Board buttons: the marks map, and which lines of the hand-in checklist tick themselves.
// Nothing here is saved. It is worked out from the project each time, so it can't go out of date.
import { dayLabel, daysBetween, daysLate, lateText, todayISO } from './dates.js'

const marksOf = s => Number(s.marks) || 0
// What Our work shows: things added there, and anything added to a task.
export const isWork = f => f.kind === 'work' || (!!f.task_id && f.kind !== 'brief')
// Where a task ends up when sections are removed one after another. moves: { removed section: the one its tasks went to }.
export const landing = (moves, id) => { while (id && id in moves) id = moves[id]; return id || null }
export const totalMarks = sections => Math.round(sections.reduce((n, s) => n + marksOf(s), 0) * 100) / 100
export const marksText = n => (n === 1 ? '1 mark' : `${n} marks`)

// Leo, Priya, you and 3 others. `names` has you last, if you're in it.
export function andList(names, most = 4) {
  if (names.length > most) names = [...names.slice(0, most - 2), names[names.length - 1], `${names.length - most + 1} others`]
  return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]
}

// ---- sections
// Teamwork marks belong to the whole group. The name decides until someone says otherwise (everyone: true or false).
export const forEveryone = s => s.everyone ?? /\bteam[ -]?work|\bgroup[ -]?work|\bcontributions?\b|\b(as|in) an? (team|group)\b|^\s*(the )?team\s*$/i.test(s.name)
const tasksIn = (s, tasks) => tasks.filter(t => t.section_id === s.id)
// Somebody is on it if they were added to it, or have a task in it. Finished work counts too, even if whoever did it has left.
export const covered = (s, tasks) => forEveryone(s) || s.people?.length > 0 || (list => list.some(t => t.owner_id) || (list.length > 0 && list.every(t => t.col === 'done')))(tasksIn(s, tasks))
const mostMarks = (a, b) => marksOf(b) - marksOf(a)
export const firstEmpty = (sections, tasks) => sections.filter(s => !covered(s, tasks)).sort(mostMarks)[0]

// What the card beside the map says: a section nobody is on, then the unfinished one worth the most. id is the block to open.
export function nextUp(sections, tasks) {
  const empty = firstEmpty(sections, tasks)
  if (empty) return { id: empty.id, title: `Nobody’s on ${empty.name} yet`, text: marksOf(empty) ? `It’s worth ${marksText(empty.marks)}.` : 'Add the first task to get it going.' }
  const left = s => tasksIn(s, tasks).filter(t => t.col !== 'done').length
  const bare = s => !forEveryone(s) && !tasksIn(s, tasks).length // somebody is on it, but there's nothing to do yet
  const next = sections.filter(s => left(s) || bare(s)).sort(mostMarks)[0]
  if (next) { const text = bare(next) ? 'no tasks yet.' : `${left(next)} ${left(next) === 1 ? 'task' : 'tasks'} to go.`; return { id: next.id, title: `Next up: ${next.name}`, text: marksOf(next) ? `${marksText(next.marks)}, and ${text}` : text[0].toUpperCase() + text.slice(1) } }
  if (!tasks.length) return { id: sections[0]?.id, title: 'No tasks yet', text: 'Add one to get going.' }
  const loose = tasks.filter(t => t.col !== 'done').length
  if (loose) return { id: sections[0]?.id, title: 'Every section is done', text: `${loose === 1 ? '1 other task' : loose + ' other tasks'} to go on the Board.` }
  return { id: sections[0]?.id, title: 'Every task is done', text: 'Time to check it over.' }
}

// Blocks sized by marks, each kept as square as it can be: fills the box a row (or column) at a time. Gives percentages.
// Tiny sections are drawn bigger so they can be read, and the rest share what's left. With no marks at all, every block is
// the same size.
export function marksMap(sections, W = 722, H = 300) {
  const all = totalMarks(sections)
  const list = [...sections].sort(mostMarks).map(s => ({ s, v: all ? marksOf(s) / all : 1 / sections.length }))
  const least = Math.min(0.045, 0.8 / sections.length)
  let big = list, room = 1
  for (let small; (small = big.filter(i => i.v < least)).length;) {
    for (const i of small) { i.v = least; room -= least }
    big = big.filter(i => !small.includes(i))
    const left = big.reduce((n, i) => n + i.v, 0)
    for (const i of big) i.v *= room / left
  }
  for (const i of list) i.a = i.v * W * H
  const worst = (row, len) => { const thick = row.reduce((n, i) => n + i.a, 0) / len; return Math.max(...row.map(i => { const long = i.a / thick; return Math.max(thick / long, long / thick) })) }
  let x = 0, y = 0, w = W, h = H
  const out = [], rest = [...list]
  while (rest.length) {
    const len = Math.min(w, h), row = [rest.shift()]
    while (rest.length && worst([...row, rest[0]], len) <= worst(row, len)) row.push(rest.shift())
    const thick = row.reduce((n, i) => n + i.a, 0) / len
    let at = 0
    for (const i of row) {
      const long = i.a / thick
      out.push(h <= w ? { s: i.s, x, y: y + at, w: thick, h: long } : { s: i.s, x: x + at, y, w: long, h: thick })
      at += long
    }
    if (h <= w) { x += thick; w -= thick } else { y += thick; h -= thick }
  }
  const pc = (n, of) => (n / of) * 100 + '%'
  return out.map(b => ({ s: b.s, x: pc(b.x, W), y: pc(b.y, H), w: pc(b.w, W), h: pc(b.h, H), share: all ? Math.round((marksOf(b.s) / all) * 100) : 0 }))
}

// How far a section has got, and who is on it: people added to it first, then anyone with a task in it. One that belongs to
// everyone has no bar of its own.
export function progress(s, tasks) {
  const all = forEveryone(s), list = tasksIn(s, tasks), done = list.filter(t => t.col === 'done').length
  return { all, done, count: list.length, owners: [...new Set([...(s.people || []), ...list.map(t => t.owner_id).filter(Boolean)])], share: !all && list.length ? done / list.length : 0 }
}

// ---- hand-in checklist
// The key is what a tick is saved against, so keep it the same if the words change.
export const HANDIN = {
  report: { name: 'Report', items: { 'report-words': 'The word count is inside the limit', 'report-sources': 'Every source is in the reference list', 'report-proofread': 'Someone else has proofread it' } },
  slides: { name: 'Presentation', items: { 'slides-sources': 'Every chart has a source', 'slides-spelling': 'Spelling is checked on every slide', 'slides-practised': 'We’ve practised it out loud' } },
  video: { name: 'Video', items: { 'video-sound': 'The sound is clear all the way through', 'video-time': 'It’s inside the time limit', 'video-link': 'The link opens for anyone' } },
}
export const kindsIn = picked => Object.keys(HANDIN).filter(k => picked?.includes(k)) // always in the same order

// The lines that tick themselves. go says where the problem is: { task }, { section }, 'work' or 'board'.
// With no tasks nothing about tasks can be ticked, so an empty project never looks ready.
// people: everyone in the group, you last. first(id) gives a name.
export function selfTicking({ tasks, sections, files, handin }, people, me, first) {
  const any = tasks.length > 0, done = tasks.filter(t => t.col === 'done').length
  const empty = firstEmpty(sections, tasks)
  const free = people.filter(p => !tasks.some(t => t.owner_id === p.user_id))
  const late = tasks.filter(t => daysLate(t) > 0).sort((a, b) => a.due_on.localeCompare(b.due_on))
  const need = Math.max(1, kindsIn(handin?.kinds).length), finals = files.filter(f => isWork(f) && f.final).length
  const freeText = () => { const [f] = free, you = free.length === 1 && f.user_id === me; const t = andList(free.map(p => (p.user_id === me ? 'you' : first(p.user_id)))); return `${you ? 'You' : t} ${free.length > 1 || you ? 'have' : 'has'} nothing yet` }
  const none = 'No tasks yet'
  return [
    { key: 'done', text: 'Every task is done', ok: any && done === tasks.length, why: !any ? none : done < tasks.length ? `${done} of ${tasks.length} so far` : done === 1 ? 'Just the one' : `All ${done} of them`, go: 'board' },
    sections.length > 0 && { key: 'sections', text: 'Every section has someone on it', ok: any && !empty, why: empty ? `${empty.name} needs someone` : !any ? none : sections.length === 1 ? sections[0].name : `All ${sections.length} sections`, go: empty ? { section: empty.id } : 'board' },
    { key: 'people', text: 'Everyone has something to do', ok: any && !free.length, why: !any ? none : free.length ? freeText() : people.length === 1 ? 'Just you' : `All ${people.length} of you`, go: 'board' },
    { key: 'late', text: 'Nothing is late', ok: any && !late.length, why: !any ? none : !late.length ? 'Everything’s on time' : late.length === 1 ? `${late[0].title} is ${lateText(daysLate(late[0]))}` : `${late[0].title} and ${late.length - 1} more`, go: late.length ? { task: late[0].id } : 'board' },
    { key: 'final', text: need > 1 ? 'Final versions are marked' : 'The final version is marked', ok: finals >= need, why: finals >= need ? 'In Our work' : `${finals} of ${need} in Our work`, go: 'work' },
  ].filter(Boolean)
}

// The whole checklist, as the pop-up and the Board's button show it.
export function checklist(data, people, first) {
  const { handin, checks, checkItems, me } = data
  const autos = selfTicking(data, people, me, first)
  const by = new Map(checks.map(c => [c.item, c]))
  const line = (key, text, own) => ({ key, text, own, tick: by.get(key) || null })
  const groups = [
    ...kindsIn(handin?.kinds).map(k => ({ key: k, name: HANDIN[k].name, items: Object.entries(HANDIN[k].items).map(([key, text]) => line(key, text)) })),
    { key: 'own', name: 'From your brief', items: checkItems.map(i => line(i.id, i.text, i)) },
  ]
  const items = groups.flatMap(g => g.items)
  const count = autos.length + items.length, ready = autos.filter(a => a.ok).length + items.filter(i => i.tick).length
  return { autos, groups, count, ready, left: count - ready }
}

export function dueText(due) {
  if (!due) return 'No due date set'
  const n = daysBetween(todayISO(), due)
  return `Due ${dayLabel(due)}, ${n === 0 ? 'that’s today' : n === 1 ? '1 day left' : n > 0 ? `${n} days left` : n === -1 ? '1 day ago' : `${-n} days ago`}`
}
