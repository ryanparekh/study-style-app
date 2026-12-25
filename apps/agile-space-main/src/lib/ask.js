// Ask the group: working out where a poll, idea or request for help has got to.
import { clockLabel, dayLabel, todayISO } from './dates.js'

// A poll is open until everyone has voted, its day has passed, or the person who asked closes it. Then it is decided, a tie,
// or nobody voted. Only votes from people still in the group count.
export function pollState(poll, members) {
  const here = new Set(members.map(m => m.user_id))
  const votes = poll.votes.filter(v => here.has(v.user_id))
  const count = id => votes.filter(v => v.choice_id === id).length
  const top = Math.max(0, ...poll.choices.map(c => count(c.id)))
  const leaders = top ? poll.choices.filter(c => count(c.id) === top) : []
  const closed = !!poll.closed_at || (!!poll.closes_on && poll.closes_on < todayISO())
  const winner = closed ? poll.choices.find(c => c.id === poll.winner_id) || (leaders.length === 1 ? leaders[0] : null) : null
  return { votes: new Set(votes.map(v => v.user_id)).size, count, top, leaders, winner, state: !closed ? 'open' : winner ? 'decided' : leaders.length ? 'tie' : 'none' }
}
// Closing a poll, breaking a tie and so on are for whoever asked. If they have left, the project's owner does it instead.
export function askerOf(x, members) { return members.some(m => m.user_id === x.created_by) ? x.created_by : members.find(m => m.role === 'owner')?.user_id }
// A poll for finding a time (poll.times): people tick every time they can do, and names show beside each one.
export const canDo = (poll, choice, members) => members.filter(m => poll.votes.some(v => v.user_id === m.user_id && v.choice_id === choice)).map(m => m.user_id)
export const slotLabel = s => `${dayLabel(s.date)}, ${clockLabel(s.time)}`
export const myVote = (poll, me) => poll.votes.find(v => v.user_id === me)?.choice_id || null

const finished = (kind, x, members) => (kind === 'poll' ? pollState(x, members).state === 'decided' : kind === 'help' ? !!x.sorted_at : !!x.task_id)
const all = ({ polls, ideas, helps }) => [...polls.map(x => ['poll', x]), ...ideas.map(x => ['idea', x]), ...helps.map(x => ['help', x])]
// What was already finished when the project opened. Only these go to the bottom, so nothing moves while you are looking at it.
export const finishedNow = data => new Set(all(data).filter(([k, x]) => finished(k, x, data.members)).map(([, x]) => x.id))
export function askList(data, atBottom) {
  return all(data).map(([kind, x]) => ({ kind, x })).sort((a, b) => atBottom.has(a.x.id) - atBottom.has(b.x.id) || (b.x.created_at || '').localeCompare(a.x.created_at || ''))
}

// An idea's "Why would it help?" is stored as a note's document. Gives its words, or null if it holds more than plain text
// (a sketch, a checklist, bold words), which only the full editor can show.
export const WHY_MAX = 600
export function plainWhy(doc) {
  const out = []
  for (const n of doc?.content || []) {
    if (n.type !== 'paragraph' || n.attrs?.style) return null
    let line = ''
    for (const t of n.content || []) { if (t.type === 'hardBreak') line += '\n'; else if (t.type === 'text' && !t.marks?.length) line += t.text; else return null }
    out.push(line)
  }
  const text = out.join('\n').trim()
  return text.length > WHY_MAX ? null : text
}
export const whyDoc = text => ({ type: 'doc', content: text.trim().split('\n').map(l => (l ? { type: 'paragraph', content: [{ type: 'text', text: l }] } : { type: 'paragraph' })) })
