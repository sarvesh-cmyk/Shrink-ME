import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, q, LANGUAGES } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { useLoad, useAction, Err, Ok, Loading, Empty, Chips } from '../../components/ui'

const SCOPES = [
  ['mood', 'Mood check-ins'],
  ['screenings', 'PHQ-9 / GAD-7 results'],
  ['journal', 'Journal entries'],
]

export function ConsentToggles({ professionalId }) {
  const [rows, { loading, reload }] = useLoad(() =>
    q(supabase.from('consents').select('*').eq('professional_id', professionalId).is('revoked_at', null)), [professionalId])
  const { busy, error, act } = useAction()
  if (loading) return <Loading />
  const on = (s) => rows.find((r) => r.scope === s)
  const toggle = (s) => act(async () => {
    const r = on(s)
    if (r) await q(supabase.from('consents').update({ revoked_at: new Date().toISOString() }).eq('id', r.id))
    else await q(supabase.from('consents').insert({ professional_id: professionalId, scope: s }))
    reload()
  })
  return (
    <div className="consents">
      {SCOPES.map(([s, label]) => (
        <label key={s} className="switch">
          <input type="checkbox" checked={Boolean(on(s))} disabled={busy} onChange={() => toggle(s)} />
          <span>{label}</span>
        </label>
      ))}
      <Err>{error}</Err>
      <small className="muted">Off by default. Switching off takes effect immediately.</small>
    </div>
  )
}

export function ChangePassword() {
  const [pw, setPw] = useState('')
  const { busy, error, msg, act } = useAction()
  return (
    <form className="inline" onSubmit={(e) => {
      e.preventDefault()
      act(async () => {
        if (pw.length < 8) throw new Error('Use at least 8 characters.')
        const { error: er } = await supabase.auth.updateUser({ password: pw }); if (er) throw er; setPw('')
      }, 'Password updated.')
    }}>
      <input type="password" autoComplete="new-password" placeholder="New password" value={pw} onChange={(e) => setPw(e.target.value)} />
      <button className="btn sm" disabled={busy}>Change password</button>
      <Err>{error}</Err><Ok>{msg}</Ok>
    </form>
  )
}

export default function Settings() {
  const { profile, refresh, user } = useAuth()
  const nav = useNavigate()
  const [name, setName] = useState(profile?.display_name || '')
  const [langs, setLangs] = useState(profile?.languages || [])
  const [pros] = useLoad(async () => {
    const b = await q(supabase.from('bookings').select('professional_id, professionals(full_name)')
      .in('status', ['confirmed', 'completed']))
    const m = new Map(b.map((x) => [x.professional_id, x.professionals?.full_name]))
    return [...m.entries()]
  })
  const { busy, error, msg, act } = useAction()

  const saveProfile = () => act(async () => {
    await q(supabase.from('profiles').update({ display_name: name.trim(), languages: langs }).eq('id', user.id))
    await refresh()
  }, 'Saved.')

  const exportData = () => act(async () => {
    const tables = ['profiles', 'mood_entries', 'journal_entries', 'screenings', 'bookings', 'consents', 'sponsorship_requests', 'crisis_flags']
    const out = {}
    for (const t of tables) {
      let query = supabase.from(t).select('*')
      if (t === 'profiles') query = query.eq('id', user.id)
      if (t === 'bookings') query = query.eq('patient_id', user.id)
      out[t] = await q(query)
    }
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'shrinkme-my-data.json'; a.click()
  }, 'Your data has been downloaded.')

  const deleteAccount = () => act(async () => {
    if (prompt('This permanently deletes your account, journal, moods and bookings. Type DELETE to confirm.') !== 'DELETE') return
    await q(supabase.rpc('delete_my_account'))
    await supabase.auth.signOut(); nav('/')
  })

  return (
    <div className="narrow">
      <h1>Privacy &amp; settings</h1>
      <section className="card">
        <h2>Profile</h2>
        <label>Display name<input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
        <p className="muted">Preferred languages</p>
        <Chips options={LANGUAGES} value={langs} onChange={setLangs} />
        <button className="btn sm" disabled={busy || name.trim().length < 2} onClick={saveProfile}>Save</button>
      </section>

      <section className="card">
        <h2>What each professional can see</h2>
        {!pros ? <Loading /> : pros.length === 0 ? <Empty>Once you book a session, you can choose what to share here.</Empty> : (
          pros.map(([id, n]) => <div key={id} className="consent-block"><h3>{n}</h3><ConsentToggles professionalId={id} /></div>)
        )}
      </section>

      <section className="card">
        <h2>Account</h2>
        <ChangePassword />
        <div className="row">
          <button className="btn ghost sm" disabled={busy} onClick={exportData}>Download my data</button>
          <button className="btn danger sm" disabled={busy} onClick={deleteAccount}>Delete my account</button>
        </div>
        <Err>{error}</Err><Ok>{msg}</Ok>
      </section>
    </div>
  )
}
