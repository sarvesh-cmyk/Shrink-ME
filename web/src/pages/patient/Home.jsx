import { Link } from 'react-router-dom'
import { supabase, q, when, day } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { useLoad, Loading } from '../../components/ui'
import { QuickMood } from './Mood'

export default function PatientHome() {
  const { profile } = useAuth()
  const [d, { loading, reload }] = useLoad(async () => {
    const [next, scr, sp, moods] = await Promise.all([
      q(supabase.from('bookings').select('*, professionals(full_name, kind)')
        .in('status', ['confirmed', 'pending_payment']).gte('ends_at', new Date().toISOString())
        .order('starts_at').limit(1)),
      q(supabase.from('screenings').select('*').order('created_at', { ascending: false }).limit(2)),
      q(supabase.from('sponsorship_requests').select('*').order('created_at', { ascending: false }).limit(1)),
      q(supabase.from('mood_entries').select('created_at').order('created_at', { ascending: false }).limit(1)),
    ])
    return { next: next[0], scr, sp: sp[0], lastMood: moods[0] }
  })

  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const loggedToday = d?.lastMood && new Date(d.lastMood.created_at).toDateString() === new Date().toDateString()

  return (
    <div>
      <h1>{greet}, {profile?.display_name}</h1>
      {loading ? <Loading /> : (
        <div className="grid">
          <section className="card">
            <h2>How are you today?</h2>
            {loggedToday ? <p className="muted">You've checked in today. <Link to="/app/mood">See your week</Link></p>
              : <QuickMood onSaved={reload} />}
          </section>

          <section className="card">
            <h2>Your next session</h2>
            {d.next ? (
              <>
                <p><strong>{d.next.professionals?.full_name}</strong><br />{when(d.next.starts_at)}</p>
                {d.next.status === 'pending_payment'
                  ? <Link to="/app/bookings" className="btn sm">Complete payment</Link>
                  : <Link to={`/session/${d.next.id}`} className="btn sm">Session room</Link>}
              </>
            ) : (
              <>
                <p className="muted">Nothing booked yet.</p>
                <Link to="/app/find" className="btn sm">Find a professional</Link>
              </>
            )}
          </section>

          <section className="card">
            <h2>Talk it through</h2>
            <p className="muted">Not sure what you're feeling, or getting ready for a session? Start with your companion.</p>
            <Link to="/app/companion" className="btn sm">Open companion</Link>
          </section>

          <section className="card">
            <h2>Check-ins</h2>
            {d.scr.length ? d.scr.map((s) => (
              <p key={s.id}>{s.tool === 'phq9' ? 'Mood (PHQ-9)' : 'Anxiety (GAD-7)'}: <strong>{s.score}</strong> — {s.severity}
                <br /><small className="muted">{day(s.created_at)}</small></p>
            )) : <p className="muted">Two short questionnaires doctors use to understand how you've been.</p>}
            <div className="row">
              <Link to="/app/screening/phq9" className="btn ghost sm">Mood check</Link>
              <Link to="/app/screening/gad7" className="btn ghost sm">Anxiety check</Link>
            </div>
          </section>

          <section className="card">
            <h2>Can't afford a session?</h2>
            {d.sp ? <p>Your sponsorship request: <strong>{d.sp.status.replace('_', ' ')}</strong>
              {d.sp.status === 'funded' && <> — <Link to="/app/find">book your sponsored session</Link></>}</p>
              : <p className="muted">Apply privately for a donor-sponsored session.</p>}
            <Link to="/app/sponsorship" className="btn ghost sm">Sponsorship</Link>
          </section>
        </div>
      )}
    </div>
  )
}
