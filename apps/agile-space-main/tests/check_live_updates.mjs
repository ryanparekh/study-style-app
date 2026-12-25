// Checks live updates (migrations 006 to 008) against the real database. Run from apps/agile-space-main, after npm install:
//   node tests/check_live_updates.mjs
// It makes three temporary students and one project, checks that members hear about changes and an outsider doesn't,
// then deletes everything it made. It never prints keys. They come from .env.local here or in ../interncrawl-main.
import { createClient } from '@supabase/supabase-js'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const read = f => (fs.existsSync(f) ? Object.fromEntries(fs.readFileSync(f, 'utf8').split('\n').filter(l => /^\s*[A-Z_]+=/.test(l)).map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] })) : {})
const env = [path.join(here, '../.env.local'), path.join(here, '../../interncrawl-main/.env.local')].map(read).find(e => e.SUPABASE_URL && e.SUPABASE_ANON_KEY && e.SUPABASE_SERVICE_ROLE_KEY)
if (!env) { console.error('Fill in all three Supabase values in apps/agile-space-main/.env.local first.'); process.exit(1) }

const plain = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, plain)
const ok = ({ data, error }) => { if (error) throw error; return data }
const wait = ms => new Promise(r => setTimeout(r, ms))
let failed = 0
const check = (name, good) => { if (!good) failed++; console.log((good ? 'PASS  ' : 'FAIL  ') + name) }
const people = [], run = crypto.randomUUID().slice(0, 8), password = 'Test-' + crypto.randomUUID()
let group

async function student(name) {
  const email = `agile-test-live-${name}-${run}@example.com`
  const { user } = ok(await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name + ' Test' } }))
  const db = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, plain)
  const p = { id: user.id, db, heard: [] }
  people.push(p)
  ok(await db.auth.signInWithPassword({ email, password }))
  return p
}
async function listen(p) {
  await p.db.realtime.setAuth()
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(false), 10000)
    p.channel = p.db.channel('agile:' + group, { config: { private: true } }).on('broadcast', { event: 'changed' }, m => p.heard.push(m.payload))
      .subscribe(s => { if (s === 'SUBSCRIBED') { clearTimeout(timer); resolve(true) } else if (s !== 'CLOSED') { clearTimeout(timer); resolve(false) } })
  })
}

try {
  const [ann, ben, out] = await Promise.all(['Ann', 'Ben', 'Out'].map(student))
  group = ok(await ann.db.rpc('agile_create_group', { p_name: 'TEST live' }))
  const { code } = ok(await ann.db.from('agile_invites').insert({ group_id: group }).select('code').single())
  ok(await ben.db.rpc('agile_join', { p_code: code }))

  if (!await listen(ben)) { check('A member can listen (if not, run 006_live_updates.sql in Supabase)', false); throw null }
  check('A member can listen', true)
  check('An outsider can’t', !await listen(out))
  const count = async fn => { await wait(300); const n = ben.heard.length; const r = await fn(); for (let i = 0; i < 25 && ben.heard.length === n; i++) await wait(200); return [ben.heard.length > n, r] }
  const [added, task] = await count(async () => ok(await ann.db.from('agile_tasks').insert({ group_id: group, title: 'SECRET words' }).select('id').single()))
  check('They hear when something is added', added)
  check('They hear when it changes', (await count(async () => ok(await ann.db.from('agile_tasks').update({ col: 'doing' }).eq('id', task.id).select('id'))))[0])
  check('They hear when it is deleted', (await count(async () => ok(await ann.db.from('agile_tasks').delete().eq('id', task.id).select('id'))))[0])
  // Ask the group: each table is heard on its own.
  const hears = async (what, fn) => { await wait(300); const n = ben.heard.length, r = await fn(), got = () => ben.heard.slice(n).some(m => m.what === what); for (let i = 0; i < 25 && !got(); i++) await wait(200); return [got(), r] }
  const [polled, poll] = await hears('agile_polls', async () => ok(await ann.db.rpc('agile_save_poll', { p_poll: null, p_group: group, p_title: 'SECRET poll', p_closes_on: null, p_choices: ['Yes', 'No'] })))
  check('They hear about a new poll', polled)
  check('They hear when its choices change', (await hears('agile_poll_choices', async () => ok(await ann.db.rpc('agile_save_poll', { p_poll: poll, p_group: group, p_title: 'SECRET poll', p_closes_on: null, p_choices: ['A', 'B'] }))))[0])
  const [choice] = ok(await ann.db.from('agile_poll_choices').select('id').eq('poll_id', poll))
  check('They hear about a vote', (await hears('agile_poll_votes', async () => ok(await ann.db.rpc('agile_vote', { p_poll: poll, p_choice: choice.id }))))[0])
  check('They hear when it is closed', (await hears('agile_polls', async () => ok(await ann.db.rpc('agile_close_poll', { p_poll: poll }))))[0])
  const [asked, help] = await hears('agile_help_requests', async () => ok(await ann.db.from('agile_help_requests').insert({ group_id: group, title: 'SECRET help' }).select('id').single()))
  check('They hear about a request for help', asked)
  check('They hear when it is sorted', (await hears('agile_help_requests', async () => ok(await ann.db.rpc('agile_sort_help', { p_help: help.id }))))[0])
  // The Board buttons and finding a time.
  const hear = async (name, what, fn) => { const [good, r] = await hears(what, fn); check('They hear ' + name, good); return r }
  const [section] = await hear('when the sections change', 'agile_sections', async () => ok(await ann.db.rpc('agile_save_sections', { p_group: group, p_sections: [{ name: 'SECRET section', marks: 40 }], p_moves: {} })))
  await hear('when someone goes on a section', 'agile_section_people', async () => ok(await ann.db.from('agile_section_people').insert({ group_id: group, section_id: section, user_id: ben.id })))
  await hear('about the brief', 'agile_files', async () => ok(await ann.db.from('agile_files').insert({ group_id: group, label: 'SECRET brief', kind: 'brief', url: 'https://example.com/SECRET' })))
  await hear('what is being handed in', 'agile_handin', async () => ok(await ann.db.rpc('agile_save_kinds', { p_group: group, p_kinds: ['report'] })))
  await hear('about a tick', 'agile_checks', async () => ok(await ann.db.from('agile_checks').insert({ group_id: group, item: 'report-words' })))
  await hear('about a new line', 'agile_check_items', async () => ok(await ann.db.from('agile_check_items').insert({ group_id: group, text: 'SECRET line' })))
  const when = ok(await ann.db.rpc('agile_save_poll', { p_poll: null, p_group: group, p_title: 'SECRET time', p_closes_on: null, p_choices: null, p_slots: [{ date: '2099-01-26', time: '17:00' }, { date: '2099-01-27', time: '10:00' }] }))
  const [slot] = ok(await ann.db.from('agile_poll_choices').select('id').eq('poll_id', when).order('position'))
  await hear('when someone can do a time', 'agile_poll_ticks', async () => ok(await ann.db.rpc('agile_tick_time', { p_poll: when, p_choice: slot.id, p_on: true })))
  await hear('when it’s handed in', 'agile_handin', async () => ok(await ann.db.rpc('agile_hand_in', { p_group: group, p_on: true })))
  check('Messages say nothing about what it was', ben.heard.every(m => m.what && !JSON.stringify(m).includes('SECRET') && !JSON.stringify(m).includes(task.id)))
  check('The outsider heard nothing', out.heard.length === 0)
  const before = ann.heard.length
  await listen(ann)
  await ben.channel.send({ type: 'broadcast', event: 'changed', payload: { what: 'fake' } }); await wait(1500)
  check('Nobody can send a fake message', !ann.heard.slice(before).some(m => m.what === 'fake'))
} catch (e) { if (e) { failed++; console.log('FAIL  Stopped early: ' + (e.message || e)) } } finally {
  await Promise.all(people.map(p => p.db.removeAllChannels()))
  if (group) await admin.from('agile_groups').delete().eq('id', group)
  for (const p of people) await admin.auth.admin.deleteUser(p.id)
  const left = group ? ok(await admin.from('agile_groups').select('id').eq('id', group)).length : 0
  check('Test students and project removed', !left)
  console.log(failed ? `\n${failed} failed` : '\nAll passed')
  process.exit(failed ? 1 : 0)
}
