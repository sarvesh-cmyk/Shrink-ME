import { createContext, useContext, useState } from 'react'
import { CRISIS_LINES } from '../lib/crisis'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'

const Ctx = createContext(null)
export const useCrisis = () => useContext(Ctx)

export function CrisisProvider({ children }) {
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState('button')
  const [level, setLevel] = useState('high')

  const { role } = useAuth() || {}
  const show = (src = 'button', lvl = 'high') => { setSource(src); setLevel(lvl); setOpen(true) }
  return (
    <Ctx.Provider value={{ show }}>
      {children}
      {role !== 'professional' && role !== 'admin' && <button className="sos" onClick={() => show('button')} aria-label="Get help now">
        Need help now?
      </button>}
      {open && <CrisisPanel source={source} level={level} onClose={() => setOpen(false)} />}
    </Ctx.Provider>
  )
}

export function CrisisLines({ compact }) {
  return (
    <ul className={'crisis-lines' + (compact ? ' compact' : '')}>
      {CRISIS_LINES.map((l) => (
        <li key={l.name}>
          <a className="call" href={'tel:' + l.phone}>
            <strong>{l.display || l.phone}</strong>
            <span>{l.name}</span>
          </a>
          <small>{l.hours}</small>
        </li>
      ))}
    </ul>
  )
}

function CrisisPanel({ source, level, onClose }) {
  const { user, role } = useAuth() || {}
  const [phone, setPhone] = useState('')
  const [sent, setSent] = useState(false)
  const [err, setErr] = useState('')

  const requestCallback = async (e) => {
    e.preventDefault()
    setErr('')
    if (!/^[0-9+ ]{8,16}$/.test(phone)) { setErr('Please enter a valid phone number.'); return }
    const { error } = await supabase.from('crisis_flags').insert({
      source, level, wants_callback: true, callback_phone: phone,
    })
    if (error) setErr('Could not send — please call one of the numbers above.')
    else setSent(true)
  }

  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="crisis-title">
      <div className="modal crisis">
        <h2 id="crisis-title">You don't have to go through this alone</h2>
        <p>If you are in danger right now, call <a href="tel:112"><strong>112</strong></a>.
          These lines are free and staffed by trained people who want to help:</p>
        <CrisisLines />
        {user && role === 'patient' && (
          sent ? (
            <p className="ok">Thank you. A member of our care team will try to call you back.
              Please don't wait for us — the lines above can help right now.</p>
          ) : (
            <form onSubmit={requestCallback} className="callback">
              <label>Want a person from our team to call you?
                <input inputMode="tel" placeholder="Your phone number" value={phone}
                  onChange={(e) => setPhone(e.target.value)} />
              </label>
              <button className="btn">Request a call back</button>
              {err && <p className="err">{err}</p>}
            </form>
          )
        )}
        <button className="btn ghost" onClick={onClose}>Close</button>
        <p className="fine">Crisis support on Shrink Me is always free.</p>
      </div>
    </div>
  )
}

// Silently records a flag so the care team can review it (no message text is stored).
export async function raiseFlag(source, level) {
  try { await supabase.from('crisis_flags').insert({ source, level }) } catch { /* never block help */ }
}
