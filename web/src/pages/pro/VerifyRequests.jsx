import { supabase, q, inr, day, NEEDS } from '../../lib/supabase'
import { useLoad, useAction, Err, Ok, Loading, Empty } from '../../components/ui'
import { VerificationBanner } from './Home'

export default function ProVerify() {
  const [rows, { loading, error, reload }] = useLoad(() =>
    q(supabase.from('sponsorship_requests').select('*, profiles:patient_id(display_name)').order('created_at', { ascending: false })))
  const { busy, error: aerr, msg, act } = useAction()
  const review = (id, ok) => act(async () => { await q(supabase.rpc('review_sponsorship', { p_request: id, p_approve: ok })); reload() },
    ok ? 'Confirmed — the need is now visible to donors (anonymously).' : 'Request declined.')

  return (
    <div className="narrow">
      <h1>Sponsorship requests</h1>
      <VerificationBanner />
      <p className="muted">Patients who can't afford a session ask a professional to confirm their need. Once you confirm,
        the need is listed for donors by category only. When funded, the patient can book you and you're paid as normal.
        A short free call to understand their situation is good practice before confirming.</p>
      <Err>{error || aerr}</Err><Ok>{msg}</Ok>
      {loading ? <Loading /> : rows.length === 0 ? <Empty>No requests yet.</Empty> : (
        <ul className="cards">{rows.map((r) => (
          <li key={r.id} className="card">
            <div className="row-between">
              <div>
                <strong>{r.profiles?.display_name}</strong> · {NEEDS[r.need_category]} · {inr(r.amount_inr)}
                <p className="muted">{day(r.created_at)} · {r.status.replace('_', ' ')}</p>
                {r.note_to_verifier && <p className="pre">"{r.note_to_verifier}"</p>}
              </div>
              {r.status === 'pending_verification' && (
                <div className="row">
                  <button className="btn sm" disabled={busy} onClick={() => review(r.id, true)}>Confirm need</button>
                  <button className="btn sm ghost" disabled={busy} onClick={() => review(r.id, false)}>Decline</button>
                </div>
              )}
            </div>
          </li>
        ))}</ul>
      )}
    </div>
  )
}
