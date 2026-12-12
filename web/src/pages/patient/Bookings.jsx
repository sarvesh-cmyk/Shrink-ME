import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase, q, inr, when, PRO_KINDS } from '../../lib/supabase'
import { payForBooking } from '../../lib/pay'
import { useLoad, useAction, Err, Ok, Loading, Empty } from '../../components/ui'
import { ConsentToggles } from './Settings'

const LABEL = { pending_payment: 'Awaiting payment', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled', no_show: 'Missed' }

export default function MyBookings() {
  const [params] = useSearchParams()
  const [rows, { loading, error, reload }] = useLoad(() =>
    q(supabase.from('bookings').select('*, professionals(full_name, kind)').order('starts_at', { ascending: false })))
  const { busy, error: aerr, msg, act } = useAction()
  const now = Date.now()
  const live = (rows || []).filter((b) => ['pending_payment', 'confirmed'].includes(b.status) && new Date(b.ends_at) > now
    && !(b.status === 'pending_payment' && new Date(b.hold_expires_at) < now))
  const past = (rows || []).filter((b) => !live.includes(b))

  return (
    <div>
      <h1>Sessions</h1>
      {params.get('booked') && <Ok>Booked. You'll find the session room here when it's time.</Ok>}
      <Err>{error || aerr}</Err><Ok>{msg}</Ok>
      {loading ? <Loading /> : (
        <>
          <h2>Upcoming</h2>
          {live.length === 0 ? <Empty>No upcoming sessions. <Link to="/app/find">Find a professional</Link></Empty> : (
            <ul className="cards">{live.reverse().map((b) => (
              <li key={b.id} className="card">
                <div className="row-between">
                  <div>
                    <strong>{b.professionals?.full_name}</strong> <span className="muted">· {PRO_KINDS[b.professionals?.kind]}</span>
                    <p>{when(b.starts_at)} · <span className={'status ' + b.status}>{LABEL[b.status]}</span>
                      {b.sponsorship_id ? ' · Sponsored' : ` · ${inr(b.fee_inr)}`}</p>
                  </div>
                  <div className="row">
                    {b.status === 'pending_payment' && (
                      <button className="btn sm" disabled={busy} onClick={() => act(async () => { await payForBooking(b); reload() }, 'Payment received — you\'re booked.')}>Pay {inr(b.fee_inr)}</button>
                    )}
                    {b.status === 'confirmed' && <Link className="btn sm" to={`/session/${b.id}`}>Session room</Link>}
                    <button className="btn sm ghost" disabled={busy}
                      onClick={() => confirm('Cancel this session?') && act(async () => { await q(supabase.rpc('cancel_booking', { p_booking: b.id })); reload() }, 'Session cancelled.')}>Cancel</button>
                  </div>
                </div>
                {b.status === 'confirmed' && (
                  <details><summary>What {b.professionals?.full_name} can see</summary>
                    <ConsentToggles professionalId={b.professional_id} /></details>
                )}
              </li>
            ))}</ul>
          )}

          <h2>Past</h2>
          {past.length === 0 ? <Empty>Nothing yet.</Empty> : (
            <ul className="cards">{past.map((b) => (
              <li key={b.id} className="card">
                <strong>{b.professionals?.full_name}</strong> · {when(b.starts_at)} · <span className={'status ' + b.status}>{LABEL[b.status] || 'Expired'}</span>
                {b.status === 'completed' && <Feedback b={b} onSaved={reload} />}
              </li>
            ))}</ul>
          )}
        </>
      )}
    </div>
  )
}

function Feedback({ b, onSaved }) {
  const [rating, setRating] = useState(b.patient_rating || 0)
  const [text, setText] = useState(b.patient_feedback || '')
  const { busy, error, msg, act } = useAction()
  if (b.patient_rating) return <p className="muted">Your rating: {'★'.repeat(b.patient_rating)}</p>
  return (
    <div className="feedback">
      <span>How was it?</span>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} className={'star' + (n <= rating ? ' on' : '')} aria-label={`${n} stars`} onClick={() => setRating(n)}>★</button>
      ))}
      <input placeholder="Private feedback (optional)" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} />
      <button className="btn sm" disabled={!rating || busy} onClick={() => act(async () => {
        await q(supabase.from('bookings').update({ patient_rating: rating, patient_feedback: text || null }).eq('id', b.id)); onSaved()
      }, 'Thanks for your feedback.')}>Send</button>
      <Err>{error}</Err><Ok>{msg}</Ok>
    </div>
  )
}
