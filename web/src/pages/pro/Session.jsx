import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { supabase, q, inr, when, day } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { MOODS } from '../patient/Mood'
import { useLoad, useAction, Err, Ok, Loading } from '../../components/ui'

export default function ProSession() {
  const { id } = useParams()
  const { user } = useAuth()
  const [d, { loading, error, reload }] = useLoad(async () => {
    const b = await q(supabase.from('bookings').select('*, profiles:patient_id(display_name), enrol:package_enrolments(sessions_used, packages(title, session_count))').eq('id', id).single())
    const [note, consents, moods, scr, journal, history] = await Promise.all([
      q(supabase.from('session_notes').select('*').eq('booking_id', id).maybeSingle()),
      q(supabase.from('consents').select('scope').eq('patient_id', b.patient_id).is('revoked_at', null)),
      q(supabase.from('mood_entries').select('*').eq('patient_id', b.patient_id).order('created_at', { ascending: false }).limit(14)),
      q(supabase.from('screenings').select('*').eq('patient_id', b.patient_id).order('created_at', { ascending: false }).limit(6)),
      q(supabase.from('journal_entries').select('*').eq('patient_id', b.patient_id).order('created_at', { ascending: false }).limit(10)),
      q(supabase.from('bookings').select('id, starts_at, status').eq('patient_id', b.patient_id).order('starts_at', { ascending: false })),
    ])
    return { b, note, scopes: consents.map((c) => c.scope), moods, scr, journal, history }
  }, [id])
  const [body, setBody] = useState('')
  useEffect(() => { if (d?.note) setBody(d.note.body) }, [d?.note])
  const { busy, error: aerr, msg, act } = useAction()

  if (loading) return <Loading />
  if (error) return <Err>{error}</Err>
  const { b, scopes } = d
  const started = new Date(b.starts_at) < new Date()

  const saveNote = () => act(async () => {
    await q(supabase.from('session_notes').upsert({ booking_id: b.id, professional_id: user.id, body, updated_at: new Date().toISOString() }))
  }, 'Notes saved. Only you can read them.')
  const close = (status) => act(async () => { await q(supabase.rpc('close_booking', { p_booking: b.id, p_status: status })); reload() }, 'Session updated.')
  const cancel = () => confirm('Cancel this session? The patient will be able to rebook.') &&
    act(async () => { await q(supabase.rpc('cancel_booking', { p_booking: b.id })); reload() }, 'Session cancelled.')

  return (
    <div>
      <Link to="/pro" className="muted">← Dashboard</Link>
      <h1>{b.profiles?.display_name}</h1>
      <p>{when(b.starts_at)} · <strong>{b.status.replace('_', ' ')}</strong> · fee {inr(b.fee_inr)} · your payout {inr(b.payout_inr)}
        {b.enrol && <> · {b.enrol.packages.title} ({b.enrol.sessions_used}/{b.enrol.packages.session_count})</>}</p>
      <div className="row">
        {b.status === 'confirmed' && <Link className="btn" to={`/session/${b.id}`}>Join video</Link>}
        {b.status === 'confirmed' && started && <>
          <button className="btn ghost" disabled={busy} onClick={() => close('completed')}>Mark completed</button>
          <button className="btn ghost" disabled={busy} onClick={() => close('no_show')}>Patient didn't join</button></>}
        {b.status === 'confirmed' && !started && <button className="btn ghost" disabled={busy} onClick={cancel}>Cancel session</button>}
      </div>
      <Err>{aerr}</Err><Ok>{msg}</Ok>

      <div className="grid two">
        <section className="card">
          <h2>Private session notes</h2>
          <p className="muted">Visible only to you — not to the patient or our admins.</p>
          <textarea rows={12} value={body} onChange={(e) => setBody(e.target.value)} />
          <button className="btn sm" disabled={busy} onClick={saveNote}>Save notes</button>
        </section>

        <section className="card">
          <h2>Shared by patient</h2>
          {scopes.length === 0 && <p className="muted">The patient hasn't shared any self-care data with you. They control this from their Privacy settings.</p>}
          {scopes.includes('screenings') && (
            <>
              <h3>Screenings</h3>
              {d.scr.length === 0 ? <p className="muted">None yet.</p> : d.scr.map((s) => (
                <p key={s.id}>{s.tool === 'phq9' ? 'PHQ-9' : 'GAD-7'}: <strong>{s.score}</strong> ({s.severity})
                  {s.risk_item_positive && <span className="flag"> · item 9 positive</span>} — {day(s.created_at)}</p>
              ))}
            </>
          )}
          {scopes.includes('mood') && (
            <>
              <h3>Recent moods</h3>
              {d.moods.length === 0 ? <p className="muted">None yet.</p> : (
                <p className="moodline">{d.moods.slice().reverse().map((m) => <span key={m.id} title={day(m.created_at) + (m.tags.length ? ' · ' + m.tags.join(', ') : '')}>{MOODS[m.mood - 1][1]}</span>)}</p>
              )}
            </>
          )}
          {scopes.includes('journal') && (
            <>
              <h3>Journal</h3>
              {d.journal.length === 0 ? <p className="muted">None yet.</p> : d.journal.map((j) => (
                <details key={j.id}><summary>{day(j.created_at)}</summary><p className="pre">{j.body}</p></details>
              ))}
            </>
          )}
          <h3>Sessions together</h3>
          <p className="muted">{d.history.filter((h) => h.status === 'completed').length} completed · {d.history.length} total</p>
        </section>
      </div>
    </div>
  )
}
