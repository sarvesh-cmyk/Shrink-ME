import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase, q, inr, PRO_KINDS, LANGUAGES } from '../../lib/supabase'
import { useLoad, Err, Loading, Empty } from '../../components/ui'

export default function FindPro() {
  const [params] = useSearchParams()
  const [kind, setKind] = useState(params.get('kind') || '')
  const [lang, setLang] = useState('')
  const [gender, setGender] = useState('')
  const [maxFee, setMaxFee] = useState(3000)
  const [text, setText] = useState('')

  const [pros, { loading, error }] = useLoad(async () => {
    const [list, slots] = await Promise.all([
      q(supabase.from('professionals').select('*').eq('verification', 'approved').order('fee_inr')),
      q(supabase.from('availability_slots').select('professional_id, starts_at').eq('is_booked', false)
        .gte('starts_at', new Date(Date.now() + 30 * 60e3).toISOString()).order('starts_at')),
    ])
    const next = {}
    for (const s of slots) next[s.professional_id] ??= s.starts_at
    return list.map((p) => ({ ...p, next: next[p.id] }))
  })

  const t = text.toLowerCase()
  const shown = (pros || []).filter((p) =>
    (!kind || p.kind === kind) && (!lang || p.languages.includes(lang)) && (!gender || p.gender === gender)
    && p.fee_inr <= maxFee
    && (!t || [p.full_name, p.bio, ...p.specializations].join(' ').toLowerCase().includes(t)))

  return (
    <div>
      <h1>Find a professional</h1>
      <p className="muted">Everyone listed has had their registration (RCI or medical council) checked by our team.</p>
      <div className="filters card">
        <label>Type<select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Any</option>
          {Object.entries(PRO_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select></label>
        <label>Language<select value={lang} onChange={(e) => setLang(e.target.value)}>
          <option value="">Any</option>{LANGUAGES.map((l) => <option key={l}>{l}</option>)}
        </select></label>
        <label>Gender<select value={gender} onChange={(e) => setGender(e.target.value)}>
          <option value="">Any</option><option value="female">Female</option><option value="male">Male</option>
          <option value="non_binary">Non-binary</option>
        </select></label>
        <label>Max fee: {inr(maxFee)}<input type="range" min={300} max={5000} step={100} value={maxFee}
          onChange={(e) => setMaxFee(+e.target.value)} /></label>
        <label>Search<input value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. anxiety, LGBTQ+, grief" /></label>
      </div>
      <Err>{error}</Err>
      {loading ? <Loading /> : shown.length === 0 ? (
        <Empty>No one matches those filters yet. Try widening them — we're adding professionals every week.</Empty>
      ) : (
        <ul className="pros">
          {shown.map((p) => (
            <li key={p.id} className="card">
              <div className="avatar" aria-hidden>{p.full_name.replace(/^Dr\.?\s*/i, '')[0]}</div>
              <div className="grow">
                <h3><Link to={`/app/pro/${p.id}`}>{p.full_name}</Link> <span className="badge">Verified</span></h3>
                <p className="muted">{PRO_KINDS[p.kind]}{p.years_experience ? ` · ${p.years_experience} yrs` : ''} · {p.languages.join(', ')}</p>
                {p.specializations.length > 0 && <p className="tags">{p.specializations.slice(0, 5).map((s) => <span key={s}>{s}</span>)}</p>}
                <p className="muted">{p.next ? `Next available: ${new Date(p.next).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : 'No open slots right now'}</p>
              </div>
              <div className="price"><strong>{inr(p.fee_inr)}</strong><small>per session</small>
                <Link to={`/app/pro/${p.id}`} className="btn sm">View &amp; book</Link></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
