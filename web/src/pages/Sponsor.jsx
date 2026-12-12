import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, q, inr, NEEDS } from '../lib/supabase'
import { donate, getSettings } from '../lib/pay'
import { useLoad, useAction, Err, Loading, Empty } from '../components/ui'

export default function Sponsor() {
  const [data, { loading, error, reload }] = useLoad(async () => {
    const [needs, impact, settings] = await Promise.all([
      q(supabase.from('public_sponsorship_needs').select('*').order('created_at')),
      q(supabase.from('impact_summary').select('*')),
      getSettings(),
    ])
    return { needs, impact, settings }
  })
  const [email, setEmail] = useState('')
  const [thanks, setThanks] = useState(null)
  const { busy, error: aerr, act } = useAction()

  const give = (need) => act(async () => {
    await donate(need.id, email)
    setThanks(need)
    reload()
  })

  const totalSessions = data?.impact.reduce((a, r) => a + Number(r.sessions_funded), 0) || 0
  const totalInr = data?.impact.reduce((a, r) => a + Number(r.inr_funded), 0) || 0

  return (
    <div className="landing">
      <header className="top plain">
        <Link to="/" className="brand"><span className="dot" />Shrink Me</Link>
        <nav><Link to="/login" className="btn sm">Sign in</Link></nav>
      </header>
      <main className="page narrow">
        <h1>Sponsor a session</h1>
        <p className="lede">Each need below has been confirmed by a licensed professional. You fund one
          therapy session; the professional is paid directly. You'll never learn who you helped —
          in India, being publicly linked to "needs psychiatric help" can itself cause harm.</p>

        {thanks && (
          <div className="certificate" role="status">
            <p className="eyebrow">Certificate of care</p>
            <h2>Thank you.</h2>
            <p>You sponsored one session of <strong>{NEEDS[thanks.need_category]}</strong> worth{' '}
              <strong>{inr(thanks.amount_inr)}</strong> on {new Date().toLocaleDateString('en-IN')}.</p>
            <button className="btn ghost sm" onClick={() => window.print()}>Print / save as PDF</button>
          </div>
        )}

        <div className="stats">
          <div><strong>{totalSessions}</strong><span>sessions sponsored</span></div>
          <div><strong>{inr(totalInr)}</strong><span>given for care</span></div>
        </div>

        {data?.settings.payments_mode === 'demo' && (
          <p className="notice">Payments are in demo mode — no real money moves yet.</p>
        )}

        <label>Email for your receipt (optional)
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <Err>{error || aerr}</Err>
        {loading ? <Loading /> : data.needs.length === 0 ? (
          <Empty>Every verified need is currently funded. Please check back soon.</Empty>
        ) : (
          <ul className="cards">
            {data.needs.map((n) => (
              <li key={n.id} className="card row-between">
                <div>
                  <strong>{NEEDS[n.need_category]}</strong>
                  <p className="muted">Verified need · one session</p>
                </div>
                <button className="btn" disabled={busy} onClick={() => give(n)}>Sponsor {inr(n.amount_inr)}</button>
              </li>
            ))}
          </ul>
        )}

        {data?.impact.length > 0 && (
          <>
            <h2>Impact so far</h2>
            <table className="tbl">
              <thead><tr><th>Need</th><th>Sessions</th><th>Amount</th></tr></thead>
              <tbody>{data.impact.map((r) => (
                <tr key={r.need_category}><td>{NEEDS[r.need_category]}</td><td>{r.sessions_funded}</td><td>{inr(r.inr_funded)}</td></tr>
              ))}</tbody>
            </table>
          </>
        )}
        <p className="fine">A small platform fee ({data?.settings.donation_fee_pct ?? 7.5}%) covers payment processing and need verification.</p>
      </main>
    </div>
  )
}
