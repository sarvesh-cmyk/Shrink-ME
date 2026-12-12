import { useState } from 'react'
import { supabase, q, when } from '../../lib/supabase'
import { assessRisk } from '../../lib/crisis'
import { useCrisis, raiseFlag } from '../../components/Crisis'
import { useLoad, useAction, Err, Loading, Empty } from '../../components/ui'

const PROMPTS = [
  'What took most of my energy today?',
  'One thing I wish someone understood about me right now…',
  'What did my professional suggest, and how did it go?',
  'Something small that went okay today.',
]

export default function Journal() {
  const [rows, { loading, error, reload }] = useLoad(() =>
    q(supabase.from('journal_entries').select('*').order('created_at', { ascending: false }).limit(100)))
  const [body, setBody] = useState('')
  const { busy, error: aerr, act } = useAction()
  const crisis = useCrisis()

  const save = () => act(async () => {
    const risk = assessRisk(body)
    await q(supabase.from('journal_entries').insert({ body: body.trim() }))
    setBody('')
    reload()
    if (risk) { raiseFlag('journal', risk); crisis.show('journal', risk) }
  })
  const remove = (id) => act(async () => {
    if (!confirm('Delete this entry permanently?')) return
    await q(supabase.from('journal_entries').delete().eq('id', id)); reload()
  })

  return (
    <div>
      <h1>Journal</h1>
      <p className="muted">Private by default. A professional can only read it if you switch on journal sharing for them.</p>
      <section className="card">
        <div className="chips">
          {PROMPTS.map((p) => <button key={p} className="chip" onClick={() => setBody((b) => (b ? b + '\n\n' : '') + p + '\n')}>{p}</button>)}
        </div>
        <textarea rows={7} value={body} onChange={(e) => setBody(e.target.value)} maxLength={10000}
          placeholder="Write freely. No one is grading this." />
        <button className="btn" disabled={busy || !body.trim()} onClick={save}>Save entry</button>
        <Err>{aerr}</Err>
      </section>
      <Err>{error}</Err>
      {loading ? <Loading /> : rows.length === 0 ? <Empty>Your entries will appear here.</Empty> : (
        <ul className="entries">
          {rows.map((r) => (
            <li key={r.id} className="card">
              <div className="row-between"><small className="muted">{when(r.created_at)}</small>
                <button className="link" onClick={() => remove(r.id)}>Delete</button></div>
              <p className="pre">{r.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
