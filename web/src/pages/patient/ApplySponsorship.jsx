import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, q, inr, day, NEEDS, PRO_KINDS } from '../../lib/supabase'
import { useLoad, useAction, Err, Ok, Loading } from '../../components/ui'

const STATUS = {
  pending_verification: 'Waiting for the professional to confirm',
  listed: 'Confirmed — waiting for a donor',
  funded: 'Funded! Book your session',
  used: 'Used',
  rejected: 'Not approved',
}

export default function ApplySponsorship() {
  const [d, { loading, error, reload }] = useLoad(async () => {
    const [mine, pros] = await Promise.all([
      q(supabase.from('sponsorship_requests').select('*, professionals:verifier_id(full_name)').order('created_at', { ascending: false })),
      q(supabase.from('professionals').select('id, full_name, kind, fee_inr').eq('verification', 'approved').order('fee_inr')),
    ])
    return { mine, pros }
  })
  const [need, setNeed] = useState('general')
  const [amount, setAmount] = useState(1000)
  const [verifier, setVerifier] = useState('')
  const [note, setNote] = useState('')
  const { busy, error: aerr, msg, act } = useAction()

  const open = d?.mine.find((r) => ['pending_verification', 'listed', 'funded'].includes(r.status))
  const submit = (e) => {
    e.preventDefault()
    act(async () => {
      await q(supabase.from('sponsorship_requests').insert({
        need_category: need, amount_inr: amount, verifier_id: verifier, note_to_verifier: note.trim() || null,
      }))
      reload()
    }, 'Request sent to the professional for confirmation.')
  }

  return (
    <div className="narrow">
      <h1>Sponsored sessions</h1>
      <p>If cost is what's stopping you, you can apply for a session funded by a donor.
        A professional you choose confirms the need (not a form you fill alone). Donors only ever see the
        category — never your name.</p>
      <Err>{error || aerr}</Err><Ok>{msg}</Ok>
      {loading ? <Loading /> : (
        <>
          {d.mine.length > 0 && (
            <ul className="cards">{d.mine.map((r) => (
              <li key={r.id} className="card">
                <strong>{NEEDS[r.need_category]}</strong> · {inr(r.amount_inr)} · <small className="muted">{day(r.created_at)}</small>
                <p>{STATUS[r.status]}{r.status === 'funded' && <> — <Link to="/app/find">choose a time</Link></>}</p>
              </li>
            ))}</ul>
          )}
          {!open && (
            <form className="card" onSubmit={submit}>
              <h2>Apply</h2>
              <label>What's it for?
                <select value={need} onChange={(e) => setNeed(e.target.value)}>
                  {Object.entries(NEEDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select></label>
              <label>Amount needed for one session
                <select value={amount} onChange={(e) => setAmount(+e.target.value)}>
                  {[500, 750, 1000, 1500, 2000].map((a) => <option key={a} value={a}>{inr(a)}</option>)}
                </select></label>
              <label>Professional who will confirm your need
                <select required value={verifier} onChange={(e) => setVerifier(e.target.value)}>
                  <option value="">Choose…</option>
                  {d.pros.map((p) => <option key={p.id} value={p.id}>{p.full_name} — {PRO_KINDS[p.kind]} ({inr(p.fee_inr)})</option>)}
                </select>
                <small>Pick someone whose fee is within the amount, so you can book them once funded.</small>
              </label>
              <label>A short note for them (optional)
                <textarea rows={3} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)}
                  placeholder="Only this professional will see it." /></label>
              <button className="btn" disabled={busy}>Send request</button>
            </form>
          )}
        </>
      )}
    </div>
  )
}
