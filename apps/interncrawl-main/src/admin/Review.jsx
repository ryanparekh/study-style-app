import { useMemo, useRef, useState } from 'react'
import FirmLogo from '../FirmLogo.jsx'
import { normName } from '../lib/firmMatch.js'
import { classify, parseCsv, rowToCandidate, TYPE_NAME } from '../lib/sheetImport.js'
import { isoToday, parseDate } from '../lib/format.js'

// Review queue + sheet import. A sheet (or, later, a crawler or the email check) proposes roles here.
// New roles and changes to verified roles wait for you to approve them; nothing reaches students before that.
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dshow = v => { if (!v) return '—'; const d = parseDate(v); return Number.isNaN(+d) ? String(v) : `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` }
const FIELDS = {
  title: ['Title', v => v], type: ['Role type', v => TYPE_NAME[v] || v], locations: ['Locations', v => (v || []).join(', ')],
  opens_on: ['Opens', dshow], deadline: ['Deadline', dshow], deadline_type: ['Deadline kind', v => ({ fixed: 'Fixed date', rolling: 'Rolling', unknown: 'Not listed' }[v] || v)],
  apply_url: ['Link', v => v], cv_requirement: ['CV', v => ({ required: 'Required', not_required: 'Not needed', unknown: 'Unknown' }[v] || v)],
  cover_letter_requirement: ['Cover letter', v => ({ required: 'Required', not_required: 'Not needed', unknown: 'Unknown' }[v] || v)],
  eligibility: ['Eligibility', v => v], stages: ['Steps', v => (v || []).join(' › ')], offers_out: ['Offers out', v => (v ? 'Yes' : 'No')], other_requirements: ['Other requirements', v => v],
}
const show = (k, v) => { const f = FIELDS[k]; const out = f ? f[1](v) : v; return out === null || out === undefined || out === '' ? '—' : String(out) }
const KIND = { new: 'New', changed: 'Changed', update_direct: 'Updated directly', unchanged: 'Unchanged', needs_employer: 'Needs an employer', duplicate: 'Repeated in sheet', skipped: 'Skipped' }

function Diff({ changes }) {
  return (
    <table className="rv-diff"><tbody>
      {Object.entries(changes).map(([k, c]) => (
        <tr key={k}><th scope="row">{FIELDS[k]?.[0] || k}</th><td className="rv-old">{show(k, c.old)}</td><td className="rv-arrow" aria-hidden="true">→</td><td className="rv-new">{show(k, c.new)}</td></tr>
      ))}
    </tbody></table>
  )
}

export default function ReviewTab({ data, busy, run, db, sample }) {
  const [file, setFile] = useState(null) // { name, cands, problems }
  const [choice, setChoice] = useState({}) // typed employer name -> firm id | 'new' | 'skip'
  const [filter, setFilter] = useState('all')
  const [readErr, setReadErr] = useState('')
  const inp = useRef(null)
  const today = isoToday()
  const missing = data.candidates === null

  async function loadSample() { const m = await import('./sampleSheet.js'); await readText(m.default, 'sample-sheet.csv') }
  async function onFile(f) { setReadErr(''); setChoice({}); if (f) await readText(await f.text(), f.name) }
  async function readText(text, name) {
    setReadErr(''); setChoice({})
    try {
      const rows = parseCsv(text)
      if (!rows.length || !('Company' in rows[0]) || !('Job title' in rows[0])) { setFile(null); setReadErr('That does not look like the sheet. It needs "Company" and "Job title" columns. Export it with File > Download > CSV.'); return }
      const out = rows.map((r, i) => rowToCandidate(r, i + 2, today))
      setFile({ name, cands: out.filter(c => !c.problem), problems: out.filter(c => c.problem).map(c => c.problem) })
    } catch (e) { setFile(null); setReadErr(`Could not read that file: ${e.message}`) }
  }

  const result = useMemo(() => (file ? classify(file.cands, { firms: data.firms, aliases: data.aliases, liveRoles: data.roles, firmChoice: choice }) : []), [file, data.firms, data.aliases, data.roles, choice])
  const count = k => result.filter(r => r.kind === k).length
  // The employers we need you to pick. Worked out without your choices, so a row stays on screen after you pick.
  const unknown = useMemo(() => {
    if (!file) return []
    const m = new Map()
    for (const r of classify(file.cands, { firms: data.firms, aliases: data.aliases, liveRoles: data.roles })) {
      if (r.kind !== 'needs_employer') continue
      if (!m.has(r.firmName)) m.set(r.firmName, { name: r.firmName, rows: 0, suggestions: r.suggestions })
      m.get(r.firmName).rows++
    }
    return [...m.values()]
  }, [file, data.firms, data.aliases, data.roles])
  const autoMatched = useMemo(() => { const m = new Map(); for (const r of result) if (r.firm && ['alias', 'core'].includes(r.how) && normName(r.firmName) !== normName(r.firm.name) && !m.has(r.firmName)) m.set(r.firmName, r.firm.name); return [...m] }, [result])
  const queueN = count('new') + count('changed'), directN = count('update_direct')
  const blocked = count('needs_employer') > 0

  async function send() {
    if (blocked || (!queueN && !directN)) return
    const msg = `Send ${queueN} to the review queue${directN ? ` and update ${directN} unverified role${directN === 1 ? '' : 's'} directly` : ''}? Nothing reaches students until you approve it.`
    if (!window.confirm(msg)) return
    await run('Import', async () => {
      // 1. Employers you chose to add as new.
      const newNames = [...new Set(result.filter(r => choice[r.firmName] === 'new').map(r => r.firmName))]
      if (newNames.length) {
        const first = Object.fromEntries(result.map(r => [r.firmName, r.siteType]))
        const { error } = await db.from('firms').insert(newNames.map(name => ({ name, site_type: first[name] || 'unknown' })))
        if (error) return { error }
      }
      const { data: firmRows, error: fe } = await db.from('firms').select('id, name')
      if (fe) return { error: fe }
      const idOf = name => firmRows.find(f => f.name === name)?.id
      // 2. Remember the matches you confirmed by hand, so next time they are automatic.
      const aliases = Object.entries(choice).filter(([, v]) => v !== 'new' && v !== 'skip').map(([name, firm_id]) => ({ alias_norm: normName(name), firm_id }))
      if (aliases.length) {
        const { error } = await db.from('firm_aliases').upsert(aliases, { onConflict: 'alias_norm' })
        if (error) return { error }
      }
      // 3. A new import replaces the sheet proposals that were still waiting.
      const del = await db.from('role_candidates').delete().eq('status', 'pending').eq('source', 'sheet')
      if (del.error) return { error: del.error }
      const rows = result.filter(r => r.kind === 'new' || r.kind === 'changed').map(r => ({
        ref: r.ref, kind: r.kind, source: 'sheet', source_note: `${file.name}, row ${r.n}`, firm_id: r.firm?.id || idOf(r.firmName),
        role_id: r.live?.id || null, payload: r.role, changes: r.changes || {}, admin_notes: r.notes,
      }))
      if (rows.length) { const { error } = await db.from('role_candidates').insert(rows); if (error) return { error } }
      // 4. Roles you have not verified yet are updated straight away.
      for (const r of result.filter(x => x.kind === 'update_direct')) {
        const patch = { last_checked_on: r.role.last_checked_on }
        for (const k of Object.keys(r.changes)) patch[k] = r.role[k]
        const { error } = await db.from('roles').update(patch).eq('id', r.live.id)
        if (error) return { error }
        if (r.notes) { const n = await db.from('role_admin_notes').upsert({ role_id: r.live.id, notes: r.notes }, { onConflict: 'role_id' }); if (n.error) return { error: n.error } }
      }
      return { error: null }
    })
    setFile(null); setChoice({}); if (inp.current) inp.current.value = ''
  }

  const pending = data.candidates || []
  const shown = pending.filter(c => filter === 'all' || c.kind === filter)
  const firmOf = id => data.firms.find(f => f.id === id)
  const approve = c => run('Approve', () => db.rpc('approve_role_candidate', { p_id: c.id }))
  const skip = c => run('Skip', () => db.from('role_candidates').update({ status: 'skipped', decided_at: new Date().toISOString() }).eq('id', c.id))
  const approveAllNew = () => {
    const list = pending.filter(c => c.kind === 'new')
    if (!list.length || !window.confirm(`Approve all ${list.length} new roles? They are added as unverified, so students still will not see them until you tick Verified.`)) return
    run(`Approved ${list.length} roles`, async () => { for (const c of list) { const { error } = await db.rpc('approve_role_candidate', { p_id: c.id }); if (error) return { error } } return { error: null } })
  }

  if (missing) return <section className="ad-card"><h2 className="rv-h">Review queue</h2><p className="ad-sub">The review queue is not set up in your database yet. Run <b>014_role_queue.sql</b> in the Supabase SQL editor, then refresh this page.</p></section>

  return (
    <div className="rv">
      <section className="ad-card" aria-label="Import a sheet">
        <h2 className="rv-h">Import a sheet</h2>
        <p className="ad-sub">Export the sheet with File › Download › Comma-separated values. Nothing is saved until you press Send, and nothing reaches students until you approve it.</p>
        <label className="ad-btn ghost ad-file rv-pick">{file ? 'Choose a different file' : 'Choose CSV file'}
          <input ref={inp} type="file" accept=".csv,text/csv" disabled={busy} onChange={e => onFile(e.target.files?.[0])} /></label>
        {sample && <button type="button" className="ad-btn" style={{ marginLeft: 8 }} disabled={busy} onClick={loadSample}>Load sample sheet</button>}
        {file && <span className="rv-fname">{file.name}</span>}
        {readErr && <p className="ad-msg ad-err" role="alert">{readErr}</p>}

        {file && (
          <div className="rv-prev">
            <p className="rv-sum" role="status"><b>{file.cands.length + file.problems.length}</b> rows read:
              {' '}<b>{count('new')}</b> new · <b>{count('changed')}</b> changed (waiting for you) · <b>{directN}</b> updated directly · <b>{count('unchanged')}</b> unchanged
              {count('needs_employer') ? <> · <b className="ad-warn">{count('needs_employer')} need an employer</b></> : null}
              {count('duplicate') ? <> · {count('duplicate')} repeated</> : null}</p>
            {file.problems.length > 0 && <ul className="rv-list ad-warn">{file.problems.map(p => <li key={p}>{p}</li>)}</ul>}

            {unknown.length > 0 && (
              <div className="rv-firms">
                <h3>Employers we don't recognise</h3>
                <p className="ad-sub">Pick the employer each one really is, so we don't create a second "Goldman Sachs". We remember what you pick, so it is automatic next time.</p>
                {unknown.map(u => (
                  <label key={u.name} className="rv-firm">
                    <span><b>{u.name}</b> <small>{u.rows} {u.rows === 1 ? 'role' : 'roles'}</small></span>
                    <select value={choice[u.name] || ''} onChange={e => setChoice(c => ({ ...c, [u.name]: e.target.value }))}>
                      <option value="">Choose…</option>
                      {u.suggestions.length > 0 && <optgroup label="Best matches">{u.suggestions.map(s => <option key={s.firm.id} value={s.firm.id}>{s.firm.name} ({Math.round(s.score * 100)}% alike)</option>)}</optgroup>}
                      <optgroup label="Other choices"><option value="new">Add “{u.name}” as a new employer</option><option value="skip">Skip these roles</option></optgroup>
                      <optgroup label="All employers">{data.firms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</optgroup>
                    </select>
                  </label>
                ))}
              </div>
            )}
            {autoMatched.length > 0 && (
              <details className="rv-auto"><summary>{autoMatched.length} employer name{autoMatched.length === 1 ? ' was' : 's were'} matched automatically</summary>
                <ul className="rv-list">{autoMatched.map(([a, b]) => <li key={a}>“{a}” → <b>{b}</b></li>)}</ul></details>
            )}
            {result.some(r => r.kind === 'update_direct') && (
              <details className="rv-auto"><summary>{directN} unverified role{directN === 1 ? '' : 's'} will be updated directly</summary>
                {result.filter(r => r.kind === 'update_direct').map(r => <div key={r.ref} className="rv-item"><b>{r.firm.name}</b> · {r.role.title}<Diff changes={r.changes} /></div>)}</details>
            )}
            <div className="ad-actions">
              <button type="button" className="ad-btn" disabled={busy || blocked || (!queueN && !directN)} onClick={send}>Send to review queue</button>
              <button type="button" className="ad-btn ghost" onClick={() => { setFile(null); setChoice({}); if (inp.current) inp.current.value = '' }}>Cancel</button>
              {blocked && <span className="ad-sub">Choose an employer for each one above first.</span>}
              {!blocked && !queueN && !directN && <span className="ad-sub">Nothing to send: every row already matches a live role.</span>}
            </div>
          </div>
        )}
      </section>

      <section className="ad-card" aria-label="Waiting for review">
        <div className="rv-head">
          <h2 className="rv-h">Waiting for review <span className="rv-badge">{pending.length}</span></h2>
          <div className="rv-filters" role="group" aria-label="Show">
            {[['all', 'All'], ['new', 'New'], ['changed', 'Changed']].map(([id, l]) => <button key={id} type="button" aria-pressed={filter === id} className={'rv-f' + (filter === id ? ' is-on' : '')} onClick={() => setFilter(id)}>{l}</button>)}
          </div>
          {pending.some(c => c.kind === 'new') && <button type="button" className="ad-btn ghost" disabled={busy} onClick={approveAllNew}>Approve all new</button>}
        </div>
        {shown.length === 0 && <p className="ad-muted rv-empty">{pending.length ? 'Nothing in this view.' : 'Nothing waiting. Import a sheet above, and new roles and changes to verified roles will appear here.'}</p>}
        <ul className="rv-queue">
          {shown.map(c => {
            const f = firmOf(c.firm_id); const p = c.payload || {}
            return (
              <li key={c.id} className="rv-q">
                <FirmLogo className="rv-logo" name={f?.name} url={f?.logo_url} />
                <div className="rv-body">
                  <p className="rv-t"><b>{f?.name || 'Employer'}</b> · {p.title}<span className={'rv-kind rv-' + c.kind}>{KIND[c.kind]}</span></p>
                  {c.kind === 'changed'
                    ? <Diff changes={c.changes} />
                    : <p className="rv-meta">{[TYPE_NAME[p.type], (p.locations || []).join(', '), p.deadline_type === 'rolling' ? 'Rolling' : p.deadline ? `Closes ${dshow(p.deadline)}` : p.opens_on ? `Opens ${dshow(p.opens_on)}` : null].filter(Boolean).join(' · ')}</p>}
                  <p className="rv-src">{c.source_note || c.source}{p.apply_url && <> · <a className="ad-link" href={p.apply_url} target="_blank" rel="noopener noreferrer">Open link ↗</a></>}</p>
                </div>
                <div className="rv-btns">
                  <button type="button" className="ad-btn" disabled={busy} onClick={() => approve(c)}>Approve</button>
                  <button type="button" className="ad-btn ghost" disabled={busy} onClick={() => skip(c)}>Skip</button>
                </div>
              </li>
            )
          })}
        </ul>
        {pending.length > 0 && <p className="ad-sub rv-foot">Approving a new role adds it as <b>not verified</b>. Open it in the Roles tab, check it against the employer's page, then tick Verified so students can see it.</p>}
      </section>
    </div>
  )
}
