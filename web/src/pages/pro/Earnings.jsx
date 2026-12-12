import { supabase, q, inr } from '../../lib/supabase'
import { useLoad, Err, Loading, Empty } from '../../components/ui'

export default function ProEarnings() {
  const [d, { loading, error }] = useLoad(async () => {
    const [months, settings] = await Promise.all([q(supabase.rpc('my_earnings')), q(supabase.from('platform_settings').select('commission_pct').single())])
    return { months, settings }
  })
  return (
    <div className="narrow">
      <h1>Earnings</h1>
      <Err>{error}</Err>
      {loading ? <Loading /> : (
        <>
          <p className="muted">You set your own fee. Shrink Me keeps a {d.settings.commission_pct}% platform commission; the rest is settled to you.
            Sponsored sessions are paid to you in full from the donation pool, minus the same commission.</p>
          {d.months.length === 0 ? <Empty>No paid sessions yet.</Empty> : (
            <table className="tbl">
              <thead><tr><th>Month</th><th>Sessions</th><th>Fees</th><th>Your payout</th></tr></thead>
              <tbody>{d.months.map((m) => (
                <tr key={m.month}><td>{new Date(m.month).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</td>
                  <td>{m.sessions}</td><td>{inr(m.gross_inr)}</td><td><strong>{inr(m.payout_inr)}</strong></td></tr>
              ))}</tbody>
            </table>
          )}
        </>
      )}
    </div>
  )
}
