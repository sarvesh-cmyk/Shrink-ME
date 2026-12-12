import { useState } from 'react'
import { supabase, q, PRO_KINDS } from '../../lib/supabase'
import { useLoad, useAction, Err, Ok, Loading, Chips } from '../../components/ui'

const blank = { slug: '', title: '', summary: '', session_count: 6, weeks: 8, discount_pct: 10, pro_kinds: [], exercises: [], active: true }

export default function AdminPackages() {
  const [rows, { loading, error, reload }] = useLoad(() => q(supabase.from('packages').select('*').order('created_at')))
  const [edit, setEdit] = useState(null)
  const { busy, error: aerr, msg, act } = useAction()

  const save = (e) => {
    e.preventDefault()
    act(async () => {
      const row = { ...edit, session_count: +edit.session_count, weeks: +edit.weeks, discount_pct: +edit.discount_pct,
        slug: edit.slug || edit.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') }
      delete row.created_at
      if (row.id) await q(supabase.from('packages').update(row).eq('id', row.id))
      else await q(supabase.from('packages').insert(row))
      setEdit(null); reload()
    }, 'Package saved — live immediately, no app update needed.')
  }
  const setEx = (i, k, v) => setEdit({ ...edit, exercises: edit.exercises.map((x, j) => (j === i ? { ...x, [k]: k === 'week' ? +v : v } : x)) })

  return (
    <div>
      <h1>Outcome packages</h1>
      <Err>{error || aerr}</Err><Ok>{msg}</Ok>
      {!edit && <button className="btn" onClick={() => setEdit(blank)}>New package</button>}
      {edit && (
        <form className="card" onSubmit={save}>
          <h2>{edit.id ? 'Edit' : 'New'} package</h2>
          <label>Title<input required value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></label>
          <label>Summary<textarea required rows={3} value={edit.summary} onChange={(e) => setEdit({ ...edit, summary: e.target.value })} /></label>
          <div className="grid three">
            <label>Sessions<input type="number" min={1} max={30} value={edit.session_count} onChange={(e) => setEdit({ ...edit, session_count: e.target.value })} /></label>
            <label>Weeks<input type="number" min={1} max={52} value={edit.weeks} onChange={(e) => setEdit({ ...edit, weeks: e.target.value })} /></label>
            <label>Discount %<input type="number" min={0} max={60} value={edit.discount_pct} onChange={(e) => setEdit({ ...edit, discount_pct: e.target.value })} /></label>
          </div>
          <p className="muted">Which professionals can deliver it</p>
          <Chips options={Object.entries(PRO_KINDS)} value={edit.pro_kinds} onChange={(v) => setEdit({ ...edit, pro_kinds: v })} />
          <h3>Between-session exercises</h3>
          {edit.exercises.map((x, i) => (
            <div key={i} className="grid exercise">
              <input type="number" min={1} value={x.week} onChange={(e) => setEx(i, 'week', e.target.value)} aria-label="Week" />
              <input value={x.title} placeholder="Title" onChange={(e) => setEx(i, 'title', e.target.value)} />
              <textarea rows={2} value={x.body} placeholder="What to do" onChange={(e) => setEx(i, 'body', e.target.value)} />
              <button type="button" className="link" onClick={() => setEdit({ ...edit, exercises: edit.exercises.filter((_, j) => j !== i) })}>Remove</button>
            </div>
          ))}
          <button type="button" className="btn sm ghost" onClick={() => setEdit({ ...edit, exercises: [...edit.exercises, { week: edit.exercises.length + 1, title: '', body: '' }] })}>Add exercise</button>
          <label className="check"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /><span>Visible to patients</span></label>
          <div className="row"><button className="btn" disabled={busy}>Save</button><button type="button" className="btn ghost" onClick={() => setEdit(null)}>Cancel</button></div>
        </form>
      )}
      {loading ? <Loading /> : (
        <table className="tbl">
          <thead><tr><th>Package</th><th>Sessions</th><th>Weeks</th><th>Discount</th><th>Status</th><th></th></tr></thead>
          <tbody>{rows.map((p) => (
            <tr key={p.id}><td><strong>{p.title}</strong></td><td>{p.session_count}</td><td>{p.weeks}</td><td>{p.discount_pct}%</td>
              <td>{p.active ? 'Live' : 'Hidden'}</td><td><button className="link" onClick={() => setEdit(p)}>Edit</button></td></tr>
          ))}</tbody>
        </table>
      )}
    </div>
  )
}
