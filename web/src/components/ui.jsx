import { useCallback, useEffect, useState } from 'react'

// Runs an async loader; returns [data, {loading, error, reload, setData}]
export function useLoad(fn, deps = []) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps)
  const reload = useCallback(async () => {
    setLoading(true); setError('')
    try { setData(await run()) } catch (e) { setError(e.message) }
    setLoading(false)
  }, [run])
  useEffect(() => { reload() }, [reload])
  return [data, { loading, error, reload, setData }]
}

// Wraps an action with busy + error state
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const act = async (fn, okMsg = '') => {
    setBusy(true); setError(''); setMsg('')
    try { const r = await fn(); if (okMsg) setMsg(okMsg); return r }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return { busy, error, msg, act, setError, setMsg }
}

export const Err = ({ children }) => (children ? <p className="err" role="alert">{children}</p> : null)
export const Ok = ({ children }) => (children ? <p className="ok" role="status">{children}</p> : null)
export const Loading = () => <p className="muted">Loading…</p>
export const Empty = ({ children }) => <div className="empty">{children}</div>

export function Chips({ options, value = [], onChange, single }) {
  const toggle = (o) => {
    if (single) return onChange(o)
    onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o])
  }
  return (
    <div className="chips">
      {options.map((o) => {
        const [v, label] = Array.isArray(o) ? o : [o, o]
        const on = single ? value === v : value.includes(v)
        return (
          <button type="button" key={v} className={'chip' + (on ? ' on' : '')}
            aria-pressed={on} onClick={() => toggle(v)}>{label}</button>
        )
      })}
    </div>
  )
}

export function Disclaimer() {
  return (
    <p className="disclaimer">
      Your companion is AI-assisted guidance, not a therapist and not a diagnosis.
      For clinical care, please speak with a licensed professional.
    </p>
  )
}
