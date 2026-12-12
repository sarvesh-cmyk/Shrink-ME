import { useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { supabase, cleanError } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { home } from '../App'
import { Err, Ok } from '../components/ui'

// Email links must open the public website, not the phone app's internal address
const SITE = import.meta.env.VITE_SITE_URL || window.location.origin + window.location.pathname

export default function AuthPage() {
  const [params] = useSearchParams()
  const { session, role } = useAuth()
  const [mode, setMode] = useState(params.get('mode') === 'signup' || params.get('as') ? 'signup' : 'signin')
  const [as, setAs] = useState(params.get('as') === 'professional' ? 'professional' : 'patient')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [fullName, setFullName] = useState('')
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')

  if (session && role) return <Navigate to={home(role)} replace />

  const submit = async (e) => {
    e.preventDefault(); setErr(''); setOk(''); setBusy(true)
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: SITE,
        })
        if (error) throw error
        setOk('If that email has an account, a reset link is on its way.')
      } else {
        if (!agree) throw new Error('Please accept the privacy terms to continue.')
        if (password.length < 8) throw new Error('Use at least 8 characters for your password.')
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: {
            emailRedirectTo: SITE,
            data: { role: as, display_name: displayName.trim(), full_name: fullName.trim() },
          },
        })
        if (error) throw error
        if (!data.session) setOk('Check your email to confirm your account, then sign in.')
      }
    } catch (e2) { setErr(cleanError(e2.message)) }
    setBusy(false)
  }

  return (
    <div className="auth">
      <Link to="/" className="brand"><span className="dot" />Shrink Me</Link>
      <form className="card" onSubmit={submit}>
        <h1>{mode === 'signin' ? 'Welcome back' : mode === 'reset' ? 'Reset password' : 'Create your account'}</h1>

        {mode === 'signup' && (
          <div className="seg" role="tablist">
            <button type="button" className={as === 'patient' ? 'on' : ''} onClick={() => setAs('patient')}>
              I'm looking for support</button>
            <button type="button" className={as === 'professional' ? 'on' : ''} onClick={() => setAs('professional')}>
              I'm a mental health professional</button>
          </div>
        )}

        {mode === 'signup' && as === 'patient' && (
          <label>What should we call you?
            <input required minLength={2} maxLength={40} value={displayName}
              onChange={(e) => setDisplayName(e.target.value)} placeholder="Any name — doesn't need to be real" />
            <small>This is the only name professionals will see.</small>
          </label>
        )}
        {mode === 'signup' && as === 'professional' && (
          <>
            <label>Full name (as on your registration)
              <input required minLength={3} value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </label>
            <label>Display name
              <input required minLength={2} maxLength={40} value={displayName}
                onChange={(e) => setDisplayName(e.target.value)} placeholder="e.g. Dr. Meera" />
            </label>
          </>
        )}

        <label>Email
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode !== 'reset' && (
          <label>Password
            <input type="password" required autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}

        {mode === 'signup' && (
          <label className="check">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>I agree to the <Link to="/privacy" target="_blank">privacy notice</Link>. I understand the
              companion is not a therapist and Shrink Me is not an emergency service.</span>
          </label>
        )}

        <Err>{err}</Err><Ok>{ok}</Ok>
        <button className="btn full" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'reset' ? 'Send reset link' : 'Create account'}
        </button>

        <p className="swap">
          {mode === 'signin' ? (
            <>New here? <button type="button" className="link" onClick={() => setMode('signup')}>Create an account</button>
              {' · '}<button type="button" className="link" onClick={() => setMode('reset')}>Forgot password</button></>
          ) : (
            <>Have an account? <button type="button" className="link" onClick={() => setMode('signin')}>Sign in</button></>
          )}
        </p>
      </form>
    </div>
  )
}
