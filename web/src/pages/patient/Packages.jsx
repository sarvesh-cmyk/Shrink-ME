import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, q, inr, PRO_KINDS } from '../../lib/supabase'
import { useLoad, useAction, Err, Ok, Loading, Empty } from '../../components/ui'

export default function Packages() {
  const [d, { loading, error, reload }] = useLoad(async () => {
    const [pk, pros, mine] = await Promise.all([
      q(supabase.from('packages').select('*').eq('active', true).order('title')),
      q(supabase.from('professionals').select('id, full_name, kind, fee_inr').eq('verification', 'approved').order('full_name')),
      q(supabase.from('package_enrolments').select('*, packages(*), professionals(full_name)').order('created_at', { ascending: false })),
    ])
    return { pk, pros, mine }
  })
  const [chosen, setChosen] = useState({})
  const { busy, error: aerr, msg, act } = useAction()

  const enrol = (p) => act(async () => {
    if (!chosen[p.id]) throw new Error('Choose a professional for this package first.')
    await q(supabase.rpc('enrol_package', { p_package: p.id, p_professional: chosen[p.id] }))
    reload()
  }, 'Enrolled. Book each session from the professional\'s page — the package discount applies automatically.')

  return (
    <div>
      <h1>Outcome packages</h1>
      <p className="muted">Multi-session tracks built around a life situation, with exercises between sessions.</p>
      <Err>{error || aerr}</Err><Ok>{msg}</Ok>
      {loading ? <Loading /> : (
        <>
          {d.mine.length > 0 && (
            <>
              <h2>My packages</h2>
              {d.mine.map((e) => (
                <div key={e.id} className="card">
                  <div className="row-between">
                    <div><strong>{e.packages.title}</strong> with {e.professionals.full_name}
                      <p className="muted">{e.sessions_used} of {e.packages.session_count} sessions used</p></div>
                    <Link className="btn sm" to={`/app/pro/${e.professional_id}`}>Book next session</Link>
                  </div>
                  <div className="progress"><div style={{ width: `${(100 * e.sessions_used) / e.packages.session_count}%` }} /></div>
                  {e.packages.exercises?.length > 0 && (
                    <details><summary>Between-session exercises</summary>
                      <ol className="exercises">{e.packages.exercises.map((x, i) => (
                        <li key={i}><strong>Week {x.week}: {x.title}</strong><p>{x.body}</p></li>
                      ))}</ol></details>
                  )}
                </div>
              ))}
            </>
          )}
          <h2>Available packages</h2>
          {d.pk.length === 0 ? <Empty>No packages yet.</Empty> : (
            <div className="grid">{d.pk.map((p) => {
              const fits = d.pros.filter((x) => !p.pro_kinds.length || p.pro_kinds.includes(x.kind))
              return (
                <section key={p.id} className="card">
                  <h3>{p.title}</h3>
                  <p>{p.summary}</p>
                  <p className="muted">{p.session_count} sessions · {p.weeks} weeks · {p.discount_pct}% off each session</p>
                  {fits.length === 0 ? <p className="muted">Professionals for this package are coming soon.</p> : (
                    <>
                      <select value={chosen[p.id] || ''} onChange={(e) => setChosen({ ...chosen, [p.id]: e.target.value })}>
                        <option value="">Choose a professional…</option>
                        {fits.map((x) => <option key={x.id} value={x.id}>{x.full_name} — {PRO_KINDS[x.kind]}, {inr(Math.round(x.fee_inr * (1 - p.discount_pct / 100)))}/session</option>)}
                      </select>
                      <button className="btn sm" disabled={busy} onClick={() => enrol(p)}>Start package</button>
                    </>
                  )}
                </section>
              )
            })}</div>
          )}
        </>
      )}
    </div>
  )
}
