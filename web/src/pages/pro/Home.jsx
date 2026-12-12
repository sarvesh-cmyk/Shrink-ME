import { Link } from 'react-router-dom'
import { supabase, q, inr, when } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { useLoad, Loading, Empty, Err } from '../../components/ui'

export function VerificationBanner() {
  const { pro } = useAuth()
  if (!pro || pro.verification === 'approved') return null
  if (pro.verification === 'rejected') return (
    <div className="notice">Your verification was not approved{pro.rejection_reason ? `: ${pro.rejection_reason}` : ''}.
      Update your licence details in <Link to="/pro/profile">Profile &amp; licence</Link> and we'll review again.</div>
  )
  return (
    <div className="notice">Your profile is hidden from patients until our team verifies your registration.
      Make sure your <Link to="/pro/profile">licence details and document</Link> are submitted.</div>
  )
}

export default function ProHome() {
  const { pro } = useAuth()
  const [d, { loading, error }] = useLoad(async () => {
    const now = new Date().toISOString()
    const [upcoming, recent, pending] = await Promise.all([
      q(supabase.from('bookings').select('*, profiles:patient_id(display_name)').eq('status', 'confirmed')
        .gte('ends_at', now).order('starts_at').limit(20)),
      q(supabase.from('bookings').select('*, profiles:patient_id(display_name)').eq('status', 'confirmed')
        .lt('ends_at', now).order('starts_at', { ascending: false }).limit(10)),
      q(supabase.from('sponsorship_requests').select('id').eq('status', 'pending_verification')),
    ])
    return { upcoming, recent, pending: pending.length }
  })

  return (
    <div>
      <h1>Welcome, {pro?.full_name}</h1>
      <VerificationBanner />
      <Err>{error}</Err>
      {loading ? <Loading /> : (
        <>
          {d.pending > 0 && <p className="notice"><Link to="/pro/requests">{d.pending} sponsorship request{d.pending > 1 ? 's' : ''}</Link> waiting for your confirmation.</p>}
          {d.recent.length > 0 && (
            <>
              <h2>Needs closing</h2>
              <p className="muted">Mark these as completed or missed so payouts and package progress are correct.</p>
              <SessionList rows={d.recent} />
            </>
          )}
          <h2>Upcoming sessions</h2>
          {d.upcoming.length === 0 ? <Empty>No sessions booked yet. <Link to="/pro/slots">Add availability</Link> so patients can book you.</Empty>
            : <SessionList rows={d.upcoming} />}
        </>
      )}
    </div>
  )
}

function SessionList({ rows }) {
  return (
    <ul className="cards">{rows.map((b) => (
      <li key={b.id} className="card row-between">
        <div>
          <strong>{b.profiles?.display_name}</strong>
          <p>{when(b.starts_at)} · {b.sponsorship_id ? 'Sponsored' : b.enrolment_id ? 'Package' : 'Single'} · payout {inr(b.payout_inr)}</p>
        </div>
        <div className="row">
          <Link to={`/session/${b.id}`} className="btn sm">Join</Link>
          <Link to={`/pro/session/${b.id}`} className="btn sm ghost">Notes &amp; details</Link>
        </div>
      </li>
    ))}</ul>
  )
}
