import { Link } from 'react-router-dom'
import { supabase, q, inr } from '../../lib/supabase'
import { useLoad, Err, Loading } from '../../components/ui'

export default function AdminHome() {
  const [s, { loading, error }] = useLoad(() => q(supabase.rpc('admin_stats')))
  return (
    <div>
      <h1>Overview</h1>
      <p className="muted">Aggregate numbers only — no individual health data is shown to admins.</p>
      <Err>{error}</Err>
      {loading ? <Loading /> : (
        <div className="stats wide">
          <div><strong>{s.patients}</strong><span>patients</span></div>
          <div><strong>{s.pros_approved}</strong><span>verified professionals</span></div>
          <Link to="/admin/pros" className={s.pros_pending ? 'alert' : ''}><strong>{s.pros_pending}</strong><span>awaiting verification</span></Link>
          <Link to="/admin/crisis" className={s.crisis_open ? 'alert' : ''}><strong>{s.crisis_open}</strong><span>open crisis flags</span></Link>
          <div><strong>{s.bookings_30d}</strong><span>sessions (30 days)</span></div>
          <div><strong>{inr(s.gmv_30d)}</strong><span>session value (30 days)</span></div>
          <div><strong>{inr(s.commission_30d)}</strong><span>commission (30 days)</span></div>
          <div><strong>{s.sponsored_total}</strong><span>sponsored sessions</span></div>
        </div>
      )}
    </div>
  )
}
