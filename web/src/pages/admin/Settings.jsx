import { useEffect, useState } from 'react'
import { supabase, q } from '../../lib/supabase'
import { useLoad, useAction, Err, Ok, Loading } from '../../components/ui'

export default function AdminSettings() {
  const [s, { loading, error }] = useLoad(() => q(supabase.from('platform_settings').select('*').single()))
  const [f, setF] = useState(null)
  useEffect(() => { if (s) setF(s) }, [s])
  const { busy, error: aerr, msg, act } = useAction()
  if (loading || !f) return <Loading />
  const save = (e) => {
    e.preventDefault()
    act(async () => {
      if (f.payments_mode === 'razorpay' && s.payments_mode === 'demo' &&
        !confirm('Switch to real Razorpay payments? Make sure the Razorpay keys are set on the server first (see SETUP.md).')) return
      await q(supabase.from('platform_settings').update({
        commission_pct: +f.commission_pct, donation_fee_pct: +f.donation_fee_pct, payments_mode: f.payments_mode, hold_minutes: +f.hold_minutes,
      }).eq('id', true))
    }, 'Settings saved.')
  }
  return (
    <form className="narrow card" onSubmit={save}>
      <h1>Platform settings</h1>
      <Err>{error || aerr}</Err><Ok>{msg}</Ok>
      <label>Session commission (%)<input type="number" min={0} max={50} step={0.5} value={f.commission_pct} onChange={(e) => setF({ ...f, commission_pct: e.target.value })} /></label>
      <label>Donation platform fee (%)<input type="number" min={0} max={20} step={0.5} value={f.donation_fee_pct} onChange={(e) => setF({ ...f, donation_fee_pct: e.target.value })} /></label>
      <label>Hold an unpaid slot for (minutes)<input type="number" min={5} max={60} value={f.hold_minutes} onChange={(e) => setF({ ...f, hold_minutes: e.target.value })} /></label>
      <label>Payments
        <select value={f.payments_mode} onChange={(e) => setF({ ...f, payments_mode: e.target.value })}>
          <option value="demo">Demo — no money moves (for testing)</option>
          <option value="razorpay">Razorpay (test or live keys)</option>
        </select></label>
      <button className="btn" disabled={busy}>Save</button>
    </form>
  )
}
