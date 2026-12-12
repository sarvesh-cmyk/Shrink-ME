import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { supabase, q, inr, PRO_KINDS } from '../../lib/supabase'
import { payForBooking } from '../../lib/pay'
import { useLoad, useAction, Err, Loading, Empty } from '../../components/ui'

export default function ProDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const [d, { loading, error, reload }] = useLoad(async () => {
    const [pro, slots, sponsorship, enrolments] = await Promise.all([
      q(supabase.from('professionals').select('*').eq('id', id).single()),
      q(supabase.from('availability_slots').select('*').eq('professional_id', id).eq('is_booked', false)
        .gte('starts_at', new Date(Date.now() + 30 * 60e3).toISOString()).order('starts_at').limit(60)),
      q(supabase.from('sponsorship_requests').select('*').eq('status', 'funded').limit(1)),
      q(supabase.from('package_enrolments').select('*, packages(title, session_count, discount_pct)')
        .eq('professional_id', id).eq('status', 'active')),
    ])
    return { pro, slots, sponsorship: sponsorship[0], enrolment: enrolments.find((e) => e.sessions_used < e.packages.session_count) }
  }, [id])
  const [slot, setSlot] = useState(null)
  const [useSponsor, setUseSponsor] = useState(true)
  const [usePackage, setUsePackage] = useState(true)
  const { busy, error: aerr, act } = useAction()

  if (loading) return <Loading />
  if (error) return <Err>{error}</Err>
  const { pro, slots, sponsorship, enrolment } = d

  const byDay = {}
  for (const s of slots) {
    const k = new Date(s.starts_at).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
    ;(byDay[k] ||= []).push(s)
  }
  const sponsorFits = sponsorship && sponsorship.amount_inr >= pro.fee_inr
  const pkgFee = enrolment ? Math.round(pro.fee_inr * (1 - enrolment.packages.discount_pct / 100)) : null
  const willSponsor = sponsorFits && useSponsor
  const willPackage = !willSponsor && enrolment && usePackage
  const price = willSponsor ? 0 : willPackage ? pkgFee : pro.fee_inr

  const book = () => act(async () => {
    const b = await q(supabase.rpc('book_slot', {
      p_slot: slot.id,
      p_sponsorship: willSponsor ? sponsorship.id : null,
      p_enrolment: willPackage ? enrolment.id : null,
    }))
    if (b.status === 'pending_payment') {
      try { await payForBooking(b) } catch (e) {
        reload(); throw new Error(e.message + ' Your slot is held for 15 minutes — you can pay from Sessions.')
      }
    }
    nav('/app/bookings?booked=1')
  })

  return (
    <div className="narrow">
      <Link to="/app/find" className="muted">← All professionals</Link>
      <div className="card prohead">
        <div className="avatar lg" aria-hidden>{pro.full_name.replace(/^Dr\.?\s*/i, '')[0]}</div>
        <div>
          <h1>{pro.full_name} <span className="badge">Verified</span></h1>
          <p className="muted">{PRO_KINDS[pro.kind]}{pro.years_experience ? ` · ${pro.years_experience} years` : ''} · {pro.languages.join(', ')}</p>
          <p><strong>{inr(pro.fee_inr)}</strong> per 50-minute video session</p>
        </div>
      </div>
      {pro.bio && <p className="pre">{pro.bio}</p>}
      {pro.specializations.length > 0 && <p className="tags">{pro.specializations.map((s) => <span key={s}>{s}</span>)}</p>}

      <h2>Pick a time</h2>
      {slots.length === 0 ? <Empty>No open slots right now. Please check back soon.</Empty> : (
        <div className="days">
          {Object.entries(byDay).map(([k, list]) => (
            <div key={k}><h4>{k}</h4>
              <div className="chips">{list.map((s) => (
                <button key={s.id} className={'chip' + (slot?.id === s.id ? ' on' : '')} onClick={() => setSlot(s)}>
                  {new Date(s.starts_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
                </button>
              ))}</div>
            </div>
          ))}
        </div>
      )}

      {slot && (
        <div className="card confirm">
          <h3>Confirm booking</h3>
          <p>{new Date(slot.starts_at).toLocaleString('en-IN', { dateStyle: 'full', timeStyle: 'short' })}</p>
          {sponsorship && (sponsorFits ? (
            <label className="check"><input type="checkbox" checked={useSponsor} onChange={(e) => setUseSponsor(e.target.checked)} />
              <span>Use my sponsored session (covers up to {inr(sponsorship.amount_inr)})</span></label>
          ) : <p className="muted">Your sponsored session covers up to {inr(sponsorship.amount_inr)} — choose a professional within that fee to use it.</p>)}
          {enrolment && !willSponsor && (
            <label className="check"><input type="checkbox" checked={usePackage} onChange={(e) => setUsePackage(e.target.checked)} />
              <span>Use my {enrolment.packages.title} package ({enrolment.packages.session_count - enrolment.sessions_used} left, {inr(pkgFee)})</span></label>
          )}
          <p className="total">To pay: <strong>{price === 0 ? 'Free (sponsored)' : inr(price)}</strong></p>
          <p className="fine">Free cancellation up to 24 hours before. You'll join by video from the Sessions page.</p>
          <Err>{aerr}</Err>
          <button className="btn lg" disabled={busy} onClick={book}>{busy ? 'Booking…' : price === 0 ? 'Confirm' : 'Book & pay'}</button>
        </div>
      )}
    </div>
  )
}
