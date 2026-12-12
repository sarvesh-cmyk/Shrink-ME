import { useState } from 'react'
import { supabase, q, when } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { useLoad, useAction, Err, Ok, Loading, Empty } from '../../components/ui'

const SRC = { companion: 'Companion message', phq9: 'PHQ-9 item 9', journal: 'Journal entry', button: 'Help button' }

export default function AdminCrisis() {
  const { user } = useAuth()
  const [show, setShow] = useState('open')
  const [rows, { loading, error, reload }] = useLoad(() => {
    let query = supabase.from('crisis_flags').select('*, profiles:patient_id(display_name)').order('created_at', { ascending: false }).limit(200)
    query = show === 'open' ? query.neq('status', 'closed') : query.eq('status', 'closed')
    return q(query)
  }, [show])
  const { busy, error: aerr, msg, act } = useAction()
  const update = (r, status) => act(async () => {
    const notes = prompt('Notes (what was done):', r.admin_notes || '')
    if (notes === null) return
    await q(supabase.from('crisis_flags').update({ status, admin_notes: notes, handled_by: user.id }).eq('id', r.id))
    reload()
  })

  return (
    <div>
      <h1>Crisis flags</h1>
      <p className="muted">Raised automatically when the companion, a journal entry or PHQ-9 item 9 suggests risk, or when someone taps "Need help now?".
        Message text is never stored. Prioritise call-back requests.</p>
      <div className="seg">{['open', 'closed'].map((t) => <button key={t} className={show === t ? 'on' : ''} onClick={() => setShow(t)}>{t}</button>)}</div>
      <Err>{error || aerr}</Err><Ok>{msg}</Ok>
      {loading ? <Loading /> : rows.length === 0 ? <Empty>No {show} flags.</Empty> : (
        <table className="tbl">
          <thead><tr><th>When</th><th>Who</th><th>Source</th><th>Level</th><th>Call back</th><th>Status</th><th></th></tr></thead>
          <tbody>{[...rows].sort((a, b) => b.wants_callback - a.wants_callback).map((r) => (
            <tr key={r.id} className={r.wants_callback && r.status === 'open' ? 'urgent' : ''}>
              <td>{when(r.created_at)}</td>
              <td>{r.profiles?.display_name || '—'}</td>
              <td>{SRC[r.source]}</td>
              <td>{r.level}</td>
              <td>{r.wants_callback ? <a href={'tel:' + r.callback_phone}>{r.callback_phone}</a> : '—'}</td>
              <td>{r.status.replace('_', ' ')}{r.admin_notes && <div className="muted">{r.admin_notes}</div>}</td>
              <td className="row">
                {r.status === 'open' && <button className="btn sm" disabled={busy} onClick={() => update(r, 'in_progress')}>Take</button>}
                {r.status !== 'closed' && <button className="btn sm ghost" disabled={busy} onClick={() => update(r, 'closed')}>Close</button>}
              </td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </div>
  )
}
