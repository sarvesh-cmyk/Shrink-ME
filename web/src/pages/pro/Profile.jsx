import { useEffect, useState } from 'react'
import { supabase, q, PRO_KINDS, LANGUAGES } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { useAction, useLoad, Err, Ok, Chips } from '../../components/ui'
import { VerificationBanner } from './Home'
import { ChangePassword } from '../patient/Settings'

const SPECS = ['Anxiety', 'Depression', 'Relationships', 'Breakups', 'LGBTQ+ affirming', 'Gender identity',
  'Exam stress', 'Career', 'Workplace burnout', 'Grief', 'Trauma', 'Postpartum', 'Parenting', 'Addiction',
  'OCD', 'ADHD', 'Bipolar', 'Sleep', 'Family therapy', 'Couples', 'Adolescents', 'Older adults']

export default function ProProfile() {
  const { pro, user, refresh } = useAuth()
  const [f, setF] = useState(null)
  const [cred, { setData: setCred }] = useLoad(() =>
    q(supabase.from('professional_credentials').select('*').eq('professional_id', user.id).maybeSingle()))
  const [c, setC] = useState({ registration_body: 'RCI', registration_no: '', qualification: '' })
  const [file, setFile] = useState(null)
  const p1 = useAction(); const p2 = useAction()

  useEffect(() => { if (pro && !f) setF(pro) }, [pro, f])
  useEffect(() => { if (cred) setC(cred) }, [cred])
  if (!f) return null
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e })

  const saveProfile = (e) => {
    e.preventDefault()
    p1.act(async () => {
      await q(supabase.from('professionals').update({
        full_name: f.full_name, kind: f.kind, gender: f.gender || null, bio: f.bio, languages: f.languages,
        specializations: f.specializations, years_experience: f.years_experience ? +f.years_experience : null, fee_inr: +f.fee_inr,
      }).eq('id', user.id))
      await refresh()
    }, 'Profile saved.')
  }

  const saveCred = (e) => {
    e.preventDefault()
    p2.act(async () => {
      let path = c.licence_doc_path
      if (file) {
        if (file.size > 5 * 1024 * 1024) throw new Error('File must be under 5 MB.')
        path = `${user.id}/${Date.now()}-${file.name.replace(/[^\w.-]/g, '_')}`
        const { error } = await supabase.storage.from('licences').upload(path, file)
        if (error) throw error
      }
      if (!path) throw new Error('Please attach a copy of your registration certificate.')
      const row = await q(supabase.from('professional_credentials').upsert({
        professional_id: user.id, registration_body: c.registration_body, registration_no: c.registration_no.trim(),
        qualification: c.qualification.trim(), licence_doc_path: path,
      }).select().single())
      setCred(row); setFile(null)
    }, 'Submitted. Our team usually verifies within 2 working days.')
  }

  return (
    <div className="narrow">
      <h1>Profile &amp; licence</h1>
      <VerificationBanner />

      <form className="card" onSubmit={saveCred}>
        <h2>Registration (private)</h2>
        <p className="muted">Only you and our verification team see this.</p>
        <label>Registered with
          <select value={c.registration_body} onChange={(e) => setC({ ...c, registration_body: e.target.value })}>
            <option value="RCI">Rehabilitation Council of India (psychologists)</option>
            <option value="NMC">National Medical Commission (psychiatrists)</option>
            <option value="State Medical Council">State Medical Council (psychiatrists)</option>
            <option value="Other">Other (counsellors — explain in qualification)</option>
          </select></label>
        <label>Registration number<input required minLength={3} maxLength={40} value={c.registration_no} onChange={(e) => setC({ ...c, registration_no: e.target.value })} /></label>
        <label>Highest qualification<input required value={c.qualification} placeholder="e.g. M.Phil Clinical Psychology, NIMHANS"
          onChange={(e) => setC({ ...c, qualification: e.target.value })} /></label>
        <label>Registration certificate (PDF/JPG/PNG, max 5 MB)
          <input type="file" accept=".pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files[0])} />
          {c.licence_doc_path && !file && <small>Document on file ✓</small>}
        </label>
        <Err>{p2.error}</Err><Ok>{p2.msg}</Ok>
        <button className="btn" disabled={p2.busy}>{cred ? 'Update & resubmit' : 'Submit for verification'}</button>
      </form>

      <form className="card" onSubmit={saveProfile}>
        <h2>Public profile</h2>
        <label>Full name<input required value={f.full_name} onChange={set('full_name')} /></label>
        <div className="grid two">
          <label>I am a<select value={f.kind} onChange={set('kind')}>
            {Object.entries(PRO_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Gender (helps patients with preferences)<select value={f.gender || ''} onChange={set('gender')}>
            <option value="">Prefer not to say</option><option value="female">Female</option>
            <option value="male">Male</option><option value="non_binary">Non-binary</option></select></label>
          <label>Years of experience<input type="number" min={0} max={60} value={f.years_experience ?? ''} onChange={set('years_experience')} /></label>
          <label>Fee per session (₹) — you set this<input type="number" required min={0} max={20000} value={f.fee_inr} onChange={set('fee_inr')} /></label>
        </div>
        <p className="muted">Languages you can do sessions in</p>
        <Chips options={LANGUAGES} value={f.languages} onChange={set('languages')} />
        <p className="muted">Specialisations</p>
        <Chips options={SPECS} value={f.specializations} onChange={set('specializations')} />
        <label>About you<textarea rows={6} maxLength={1500} value={f.bio} onChange={set('bio')}
          placeholder="Your approach, who you work best with, what a first session looks like." /></label>
        <Err>{p1.error}</Err><Ok>{p1.msg}</Ok>
        <button className="btn" disabled={p1.busy}>Save profile</button>
      </form>

      <section className="card"><h2>Password</h2><ChangePassword /></section>
    </div>
  )
}
