import { useState } from 'react'
import { supabase, q, day } from '../../lib/supabase'
import { useLoad, useAction, Err, Ok, Loading, Empty, Chips } from '../../components/ui'

export const MOODS = [
  [1, '😞', 'Very low'], [2, '🙁', 'Low'], [3, '😐', 'Okay'], [4, '🙂', 'Good'], [5, '😄', 'Great'],
]
const TAGS = ['Slept badly', 'Anxious', 'Lonely', 'Work / study', 'Family', 'Relationship', 'Exercised', 'Took medication', 'Grateful']

export function QuickMood({ onSaved }) {
  const [mood, setMood] = useState(null)
  const [tags, setTags] = useState([])
  const [note, setNote] = useState('')
  const { busy, error, msg, act } = useAction()
  const save = () => act(async () => {
    await q(supabase.from('mood_entries').insert({ mood, tags, note: note.trim() || null }))
    setMood(null); setTags([]); setNote('')
    onSaved?.()
  }, 'Saved. Thanks for checking in.')

  return (
    <div className="quickmood">
      <div className="moods" role="radiogroup" aria-label="Mood">
        {MOODS.map(([v, e, l]) => (
          <button key={v} type="button" role="radio" aria-checked={mood === v} aria-label={l}
            className={mood === v ? 'on' : ''} onClick={() => setMood(v)}>
            <span>{e}</span><small>{l}</small>
          </button>
        ))}
      </div>
      {mood && (
        <>
          <Chips options={TAGS} value={tags} onChange={setTags} />
          <input placeholder="Anything else? (optional)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn sm" disabled={busy} onClick={save}>Save</button>
        </>
      )}
      <Err>{error}</Err><Ok>{msg}</Ok>
    </div>
  )
}

export default function Mood() {
  const [rows, { loading, error, reload }] = useLoad(() =>
    q(supabase.from('mood_entries').select('*').order('created_at', { ascending: false }).limit(60)))

  const last14 = [...Array(14)].map((_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (13 - i))
    const same = (rows || []).filter((r) => new Date(r.created_at).toDateString() === d.toDateString())
    const avg = same.length ? same.reduce((a, r) => a + r.mood, 0) / same.length : null
    return { d, avg }
  })

  return (
    <div>
      <h1>Mood</h1>
      <section className="card"><h2>Check in</h2><QuickMood onSaved={reload} /></section>
      <Err>{error}</Err>
      {loading ? <Loading /> : (
        <>
          <section className="card">
            <h2>Last 14 days</h2>
            <div className="bars" role="img" aria-label="Mood over the last 14 days">
              {last14.map(({ d, avg }) => (
                <div key={d.toISOString()} className="bar">
                  <div style={{ height: avg ? `${avg * 20}%` : '2px', opacity: avg ? 1 : 0.25 }}
                    title={avg ? `${avg.toFixed(1)} / 5` : 'No entry'} />
                  <small>{d.getDate()}</small>
                </div>
              ))}
            </div>
          </section>
          <h2>History</h2>
          {rows.length === 0 ? <Empty>No check-ins yet.</Empty> : (
            <ul className="list">
              {rows.map((r) => (
                <li key={r.id}>
                  <span className="big">{MOODS[r.mood - 1][1]}</span>
                  <div><strong>{MOODS[r.mood - 1][2]}</strong> · <small className="muted">{day(r.created_at)}</small>
                    {r.tags.length > 0 && <div className="muted">{r.tags.join(' · ')}</div>}
                    {r.note && <div>{r.note}</div>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
