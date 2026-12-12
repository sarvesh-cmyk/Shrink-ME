import { useState } from 'react'
import { supabase, q, inr, day, PRO_KINDS } from '../../lib/supabase'
import { useLoad, useAction, Err, Ok, Loading, Empty } from '../../components/ui'

const LOOKUP = {
  RCI: 'https://rehabcouncil.nic.in',
  NMC: 'https://www.nmc.org.in/information-desk/indian-medical-register/',
  'State Medical Council': 'https://www.nmc.org.in/information-desk/indian-medical-register/',
}

export default function AdminPros() {
  const [tab, setTab] = useState('pending')
  const [rows, { loading, error, reload }] = useLoad(async () => {
    const pros = await q(supabase.from('professionals').select('*, professional_credentials(*)').eq('verification', tab).order('created_at'))
    return pros
  }, [tab])
  const { busy, error: aerr, msg, act } = useAction()

  const openDoc = (path) => act(async () => {
    const { data, error: e } = await supabase.storage.from('licences').createSignedUrl(path, 120)
    if (e) throw e
    window.open(data.signedUrl, '_blank', 'noopener')
  })
  const review = (id, ok) => act(async () => {
    let reason = null
    if (!ok) { reason = prompt('Reason (shown to the professional):'); if (reason === null) return }
    await q(supabase.rpc('review_professional', { p_pro: id, p_approve: ok, p_reason: reason }))
    reload()
  }, ok ? 'Approved — profile is now live.' : 'Rejected.')

  return (
    <div>
      <h1>Professional verification</h1>
      <div className="seg">{['pending', 'approved', 'rejected'].map((t) => (
        <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>
      ))}</div>
      <Err>{error || aerr}</Err><Ok>{msg}</Ok>
      {loading ? <Loading /> : rows.length === 0 ? <Empty>Nothing here.</Empty> : (
        <ul className="cards">{rows.map((p) => {
          const c = Array.isArray(p.professional_credentials) ? p.professional_credentials[0] : p.professional_credentials
          return (
            <li key={p.id} className="card">
              <div className="row-between">
                <div>
                  <h3>{p.full_name}</h3>
                  <p className="muted">{PRO_KINDS[p.kind]} · {p.languages.join(', ')} · {inr(p.fee_inr)} · joined {day(p.created_at)}</p>
                  {c ? (
                    <p><strong>{c.registration_body}</strong> #{c.registration_no} · {c.qualification}
                      {LOOKUP[c.registration_body] && <> · <a href={LOOKUP[c.registration_body]} target="_blank" rel="noreferrer">check register</a></>}</p>
                  ) : <p className="muted">No licence details submitted yet.</p>}
                  {p.rejection_reason && <p className="muted">Rejected: {p.rejection_reason}</p>}
                </div>
                <div className="row">
                  {c?.licence_doc_path && <button className="btn sm ghost" onClick={() => openDoc(c.licence_doc_path)}>View document</button>}
                  {tab !== 'approved' && c && <button className="btn sm" disabled={busy} onClick={() => review(p.id, true)}>Approve</button>}
                  {tab !== 'rejected' && <button className="btn sm danger" disabled={busy} onClick={() => review(p.id, false)}>{tab === 'approved' ? 'Suspend' : 'Reject'}</button>}
                </div>
              </div>
            </li>
          )
        })}</ul>
      )}
    </div>
  )
}
