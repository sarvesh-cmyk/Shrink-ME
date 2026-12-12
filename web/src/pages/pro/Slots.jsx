import { useState } from 'react'
import { supabase, q } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { useLoad, useAction, Err, Ok, Loading, Empty, Chips } from '../../components/ui'
import { VerificationBanner } from './Home'

const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']]

export default function ProSlots() {
  const { user } = useAuth()
  const [slots, { loading, error, reload }] = useLoad(() =>
    q(supabase.from('availability_slots').select('*').eq('professional_id', user.id)
      .gte('starts_at', new Date().toISOString()).order('starts_at').limit(300)))
  const [days, setDays] = useState([1, 3, 5])
  const [times, setTimes] = useState('18:00, 19:00')
  const [weeks, setWeeks] = useState(2)
  const [mins, setMins] = useState(50)
  const { busy, error: aerr, msg, act } = useAction()

  const generate = () => act(async () => {
    const tl = times.split(',').map((t) => t.trim()).filter(Boolean)
    if (!tl.every((t) => /^\d{1,2}:\d{2}$/.test(t))) throw new Error('Times should look like 18:00, 19:30')
    const rows = []
    const start = new Date(); start.setHours(0, 0, 0, 0)
    for (let i = 0; i < weeks * 7; i++) {
      const d = new Date(start); d.setDate(d.getDate() + i)
      if (!days.includes(d.getDay())) continue
      for (const t of tl) {
        const [h, m] = t.split(':').map(Number)
        const s = new Date(d); s.setHours(h, m, 0, 0)
        if (s < new Date(Date.now() + 60 * 60e3)) continue
        rows.push({ professional_id: user.id, starts_at: s.toISOString(), ends_at: new Date(s.getTime() + mins * 60e3).toISOString() })
      }
    }
    const existing = new Set((slots || []).map((s) => new Date(s.starts_at).getTime()))
    const fresh = rows.filter((r) => !existing.has(new Date(r.starts_at).getTime()))
    if (!fresh.length) throw new Error('Those slots already exist.')
    await q(supabase.from('availability_slots').insert(fresh))
    reload()
    return fresh.length
  }, 'Slots added.')

  const remove = (id) => act(async () => { await q(supabase.from('availability_slots').delete().eq('id', id)); reload() })

  const byDay = {}
  for (const s of slots || []) {
    const k = new Date(s.starts_at).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })
    ;(byDay[k] ||= []).push(s)
  }

  return (
    <div className="narrow">
      <h1>Availability</h1>
      <VerificationBanner />
      <section className="card">
        <h2>Add slots</h2>
        <p className="muted">Days of the week</p>
        <Chips options={DAYS} value={days} onChange={setDays} />
        <div className="grid two">
          <label>Start times (your local time)<input value={times} onChange={(e) => setTimes(e.target.value)} placeholder="10:00, 11:00, 18:30" /></label>
          <label>For the next<select value={weeks} onChange={(e) => setWeeks(+e.target.value)}>
            {[1, 2, 3, 4, 6, 8].map((w) => <option key={w} value={w}>{w} week{w > 1 ? 's' : ''}</option>)}</select></label>
          <label>Session length<select value={mins} onChange={(e) => setMins(+e.target.value)}>
            {[30, 45, 50, 60, 90].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
        </div>
        <Err>{aerr}</Err><Ok>{msg}</Ok>
        <button className="btn" disabled={busy || !days.length} onClick={generate}>Add slots</button>
      </section>

      <h2>Upcoming slots</h2>
      <Err>{error}</Err>
      {loading ? <Loading /> : !slots.length ? <Empty>No slots yet.</Empty> : (
        Object.entries(byDay).map(([k, list]) => (
          <div key={k} className="dayrow"><h4>{k}</h4>
            <div className="chips">{list.map((s) => (
              <span key={s.id} className={'chip static' + (s.is_booked ? ' on' : '')}>
                {new Date(s.starts_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
                {s.is_booked ? ' · booked' : <button className="x" aria-label="Remove slot" onClick={() => remove(s.id)}>×</button>}
              </span>
            ))}</div>
          </div>
        ))
      )}
    </div>
  )
}
