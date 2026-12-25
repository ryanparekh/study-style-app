// The rules behind the marks map and the hand-in checklist, on their own. No browser or database: node tests/check_handin.mjs
import assert from 'node:assert/strict'
import { andList, checklist, covered, dueText, forEveryone, isWork, kindsIn, landing, marksMap, nextUp, progress, selfTicking, totalMarks } from '../src/lib/handin.js'
import { daysLate, pinToday } from '../src/lib/dates.js'
import { canDo, pollState, slotLabel } from '../src/lib/ask.js'

pinToday('2027-01-11')
let n = 0
const test = (name, fn) => { try { fn(); n++; console.log('PASS  ' + name) } catch (e) { console.log('FAIL  ' + name + '\n      ' + e.message.split('\n').slice(0, 6).join('\n      ')); process.exitCode = 1 } }
const people = (...ids) => ids.map(user_id => ({ user_id })), name = id => ({ a: 'Ana', b: 'Ben', c: 'Cat', me: 'Mo' })[id] || id
const S = (id, marks, more) => ({ id, name: id, marks, ...more }), T = (id, owner_id, col = 'todo', section_id = null, due_on = null) => ({ id, title: 'Task ' + id, owner_id, col, section_id, due_on })
const P = o => ({ tasks: [], sections: [], files: [], handin: { kinds: ['report'] }, checks: [], checkItems: [], me: 'me', ...o })
const run = (p, who = people('a', 'me')) => Object.fromEntries(selfTicking(p, who, 'me', name).map(r => [r.key, r]))
const ticked = r => Object.values(r).filter(x => x.ok).map(x => x.key)
const final = (id, more) => ({ id, kind: 'work', final: true, ...more })

test('an empty project has nothing ticked', () => assert.deepEqual(ticked(run(P())), []))
test('nor does one with sections, even if they are all for everyone', () => { assert.deepEqual(ticked(run(P({ sections: [S('x', 10)] }))), []); assert.deepEqual(ticked(run(P({ sections: [S('Teamwork', 10)] }))), []) })
test('the sections line is left out when there are no sections', () => { assert.equal(run(P()).sections, undefined); assert.ok(run(P({ sections: [S('x', 1)] })).sections) })
test('a one-person group can get everything ticked', () => { const r = run(P({ tasks: [T(1, 'me', 'done', 'x')], sections: [S('x', 10)], files: [final(1)] }), people('me')); assert.deepEqual(ticked(r), ['done', 'sections', 'people', 'late', 'final']); assert.equal(r.people.why, 'Just you') })
test('one person with no task of their own is told so', () => assert.equal(run(P({ tasks: [T(1, null)] }), people('me')).people.why, 'You have nothing yet'))
test('every task done, or how many so far', () => { assert.equal(run(P({ tasks: [T(1, 'a', 'done'), T(2, 'a')] })).done.why, '1 of 2 so far'); assert.ok(run(P({ tasks: [T(1, 'a', 'done'), T(2, 'me', 'done')] })).done.ok) })
test('a section needs somebody on it', () => { const p = P({ sections: [S('x', 5), S('y', 50)], tasks: [T(1, 'a', 'todo', 'x')] }); assert.equal(run(p).sections.why, 'y needs someone'); assert.deepEqual(run(p).sections.go, { section: 'y' }) })
test('a task nobody owns does not count, unless it is finished', () => { assert.equal(covered(S('x', 5), [T(1, null, 'todo', 'x')]), false); assert.equal(covered(S('x', 5), [T(1, null, 'done', 'x')]), true) })
test('teamwork is for everyone by name, and a choice beats the name', () => {
  for (const s of ['Teamwork', 'Team work', 'Group work', 'Groupwork and process', 'Individual contribution', 'Working as a team']) assert.equal(forEveryone({ name: s }), true, s)
  for (const s of ['Steam engines', 'Management team analysis', 'Valuation', 'Target group']) assert.equal(forEveryone({ name: s }), false, s)
  assert.equal(forEveryone({ name: 'Teamwork', everyone: false }), false); assert.equal(forEveryone({ name: 'Slides', everyone: true }), true); assert.equal(forEveryone({ name: 'Teamwork', everyone: null }), true)
})
test('a section for everyone is never empty, and has no bar', () => { const s = S('Teamwork', 15); assert.equal(covered(s, []), true); assert.equal(progress(s, [T(1, 'a', 'done', 'Teamwork')]).share, 0); assert.equal(progress(S('x', 5), [T(1, 'a', 'done', 'x'), T(2, 'a', 'todo', 'x')]).share, .5) })
test('adding someone to a section means somebody is on it', () => { const s = S('x', 40, { people: ['b'] }); assert.equal(covered(s, []), true); assert.deepEqual(progress(s, [T(1, 'a', 'todo', 'x'), T(2, 'b', 'todo', 'x')]).owners, ['b', 'a']); assert.deepEqual(nextUp([s], []), { id: 'x', title: 'Next up: x', text: '40 marks, and no tasks yet.' }); assert.equal(covered(S('x', 40, { people: [] }), []), false) })
test('everyone has something to do', () => { const r = run(P({ tasks: [T(1, 'a')] }), people('c', 'a', 'b', 'me')); assert.equal(r.people.why, 'Cat, Ben and you have nothing yet'); assert.equal(run(P({ tasks: [T(1, 'me')] })).people.why, 'Ana has nothing yet') })
test('late means past its day and not done', () => { assert.deepEqual(run(P({ tasks: [T(1, 'a', 'todo', null, '2027-01-09')] })).late.go, { task: 1 }); assert.ok(run(P({ tasks: [T(1, 'a', 'todo', null, '2027-01-11')] })).late.ok); assert.ok(run(P({ tasks: [T(1, 'a', 'done', null, '2027-01-01')] })).late.ok); assert.equal(run(P({ tasks: [T(1, 'a', 'todo', null, '2027-01-10')] })).late.why, 'Task 1 is 1 day late') })
test('one final version for each thing you are handing in', () => {
  const f = (kinds, files) => run(P({ handin: { kinds }, files })).final.ok
  assert.equal(f(['slides', 'video'], [final(1)]), false); assert.equal(f(['slides', 'video'], [final(1), final(2)]), true)
  assert.equal(f([], []), false); assert.equal(f([], [final(1)]), true); assert.equal(f(['report'], [final(1, { kind: null })]), false)
})
test('changing what you hand in keeps the ticks on what stays', () => { const checks = [{ item: 'report-words', user_id: 'a' }, { item: 'slides-sources', user_id: 'a' }]; const on = kinds => checklist(P({ handin: { kinds }, checks }), people('a', 'me'), name).groups.flatMap(g => g.items).filter(i => i.tick).map(i => i.key); assert.deepEqual(on(['report', 'slides']), ['report-words', 'slides-sources']); assert.deepEqual(on(['slides']), ['slides-sources']) })
test('the count is every line on show', () => { const l = checklist(P({ handin: { kinds: ['video', 'slides', 'nonsense'] }, checkItems: [{ id: 'k', text: 'Harvard' }], checks: [{ item: 'k', user_id: 'gone' }] }), people('me'), name); assert.equal(l.count, 4 + 6 + 1); assert.equal(l.ready, 1); assert.deepEqual(kindsIn(['video', 'report']), ['report', 'video']) })

test('what is next: the empty section worth the most, then the unfinished one', () => {
  const s = [S('x', 10), S('y', 40), S('Teamwork', 90)]
  assert.equal(nextUp(s, []).title, 'Nobody’s on y yet'); assert.equal(nextUp(s, [T(1, 'a', 'todo', 'y')]).title, 'Nobody’s on x yet')
  assert.deepEqual(nextUp(s, [T(1, 'a', 'todo', 'y'), T(2, 'a', 'todo', 'x')]), { id: 'y', title: 'Next up: y', text: '40 marks, and 1 task to go.' })
  assert.equal(nextUp(s, [T(1, 'a', 'done', 'y'), T(2, 'a', 'done', 'x')]).title, 'Every task is done'); assert.equal(nextUp(s, [T(1, 'a', 'done', 'y'), T(2, 'a', 'done', 'x'), T(3, 'a')]).text, '1 other task to go on the Board.')
})
const box = b => ['x', 'y', 'w', 'h'].map(k => parseFloat(b[k])), area = b => { const [, , w, h] = box(b); return w * h }
const whole = l => { assert.ok(Math.abs(l.reduce((t, b) => t + area(b), 0) - 1e4) < .01); for (const b of l) { const [x, y, w, h] = box(b); assert.ok(x > -.01 && y > -.01 && x + w < 100.01 && y + h < 100.01) } }
test('the map is filled exactly, and more marks is a bigger block', () => { const l = marksMap([S('a', 40), S('b', 25), S('c', 15), S('d', 10), S('e', 10)]); whole(l); assert.deepEqual(l.map(b => b.s.id), ['a', 'b', 'c', 'd', 'e']); assert.ok(Math.abs(area(l[0]) / area(l[3]) - 4) < .01) })
test('no marks at all: every block is the same size', () => { const l = marksMap([S('a', null), S('b', null), S('c', 0)]); whole(l); assert.ok(l.every(b => Math.abs(area(b) - area(l[0])) < .01)) })
test('a tiny section is still big enough to read, among twelve too', () => { const l = marksMap([S('big', 88), ...Array.from({ length: 11 }, (_, i) => S('s' + i, 1))]); whole(l); for (const b of l) { const [, , w, h] = box(b); assert.ok(w * 7.22 > 70 && h * 3 > 60, `${w * 7.22} by ${h * 3}`) } })
test('marks can be parts', () => assert.equal(totalMarks([S('a', 12.5), S('b', .1), S('c', .2)]), 12.8))
test('long lists of names are cut short, keeping you', () => { assert.equal(andList(['A', 'B', 'you']), 'A, B and you'); assert.equal(andList(['A', 'B', 'C', 'D', 'E', 'you']), 'A, B, you and 3 others') })
test('days left', () => { assert.equal(dueText('2027-02-02'), 'Due Tue 2 Feb, 22 days left'); assert.equal(dueText('2027-01-11'), 'Due Mon 11 Jan, that’s today'); assert.equal(dueText('2027-01-10'), 'Due Sun 10 Jan, 1 day ago'); assert.equal(dueText(null), 'No due date set') })
if (!process.exitCode) test('files added to a task count as our work; the brief doesn’t', () => { assert.ok(isWork({ task_id: 't' }) && isWork({ kind: 'work' })); assert.ok(!isWork({ kind: 'brief', task_id: 't' }) && !isWork({ kind: null, task_id: null })); assert.ok(run(P({ tasks: [T('1', 'a', 'done')], files: [{ id: 'f', task_id: '1', final: true }] })).final.ok) })
test('tasks follow a section that was removed, even twice', () => { const m = { a: 'b', b: 'c', d: null }; assert.equal(landing(m, 'a'), 'c'); assert.equal(landing(m, 'd'), null); assert.equal(landing(m, 'x'), 'x'); assert.equal(landing(m, null), null) })
test('nothing is late once the project is handed in', () => { const t = T('1', 'a', 'todo', null, '2027-01-01'); assert.equal(daysLate(t), 10); assert.equal(daysLate({ ...t, handed: true }), 0) })
test('finding a time counts people, not ticks', () => {
  const who = people('a', 'b', 'me'), v = (user_id, choice_id) => ({ user_id, choice_id }), p = { times: true, choices: [{ id: 'x' }, { id: 'y' }], votes: [v('a', 'x'), v('a', 'y'), v('b', 'y'), v('gone', 'x')], closed_at: null }
  assert.equal(pollState(p, who).votes, 2); assert.equal(pollState(p, who).state, 'open'); assert.deepEqual(canDo(p, 'y', who), ['a', 'b']); assert.deepEqual(canDo(p, 'x', who), ['a'])
  assert.equal(pollState({ ...p, closed_at: 'now' }, who).winner.id, 'y'); assert.equal(slotLabel({ date: '2027-01-26', time: '17:00' }), 'Tue 26 Jan, 5pm')
})
console.log(`\n${n} passed`)
