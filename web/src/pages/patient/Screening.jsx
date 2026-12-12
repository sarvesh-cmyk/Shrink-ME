import { useState } from 'react'
import { useParams, Link, Navigate } from 'react-router-dom'
import { supabase, q, PRO_KINDS } from '../../lib/supabase'
import { TOOLS, OPTIONS, interpret, recommendKinds } from '../../lib/screening'
import { useCrisis, raiseFlag } from '../../components/Crisis'
import { useAction, Err, Disclaimer } from '../../components/ui'

export default function Screening() {
  const { tool } = useParams()
  const t = TOOLS[tool]
  const [answers, setAnswers] = useState(() => Array(t?.items.length || 0).fill(null))
  const [result, setResult] = useState(null)
  const { busy, error, act } = useAction()
  const crisis = useCrisis()
  if (!t) return <Navigate to="/app" replace />

  const done = answers.every((a) => a !== null)
  const submit = () => act(async () => {
    const row = await q(supabase.from('screenings').insert({ tool, answers }).select().single())
    setResult(row)
    if (row.risk_item_positive) {
      raiseFlag('phq9', answers[t.riskItem] >= 2 ? 'high' : 'medium')
      crisis.show('phq9', 'high')
    }
  })

  if (result) {
    const info = interpret(tool, result.score)
    const kinds = recommendKinds([result])
    return (
      <div className="narrow">
        <h1>{t.title}</h1>
        <div className="card">
          <p className="score">{result.score}<small> / {t.items.length * 3}</small></p>
          <p><strong>{info.level[0].toUpperCase() + info.level.slice(1)}</strong></p>
          <p>{info.text}</p>
          {result.risk_item_positive && (
            <p className="notice">You mentioned thoughts of being better off dead or hurting yourself.
              That's important, and you deserve support with it. Please consider reaching out to one of
              the free lines — tap <strong>Need help now?</strong> any time.</p>
          )}
          <p>This is a screening result, not a diagnosis. It's worth discussing with a professional — you can
            choose to share it with them from <Link to="/app/settings">Privacy</Link>.</p>
          <p>People with similar results often start with: <strong>{kinds.map((k) => PRO_KINDS[k]).join(', ')}</strong>.</p>
          <div className="row">
            <Link className="btn" to={`/app/find?kind=${kinds.includes('psychiatrist') && result.score >= 20 ? 'psychiatrist' : 'psychologist'}`}>Find a professional</Link>
            <Link className="btn ghost" to="/app">Back home</Link>
          </div>
        </div>
        <Disclaimer />
      </div>
    )
  }

  return (
    <div className="narrow">
      <h1>{t.title}</h1>
      <p>{t.intro}</p>
      <ol className="questions">
        {t.items.map((item, i) => (
          <li key={i} className="card">
            <p>{item}</p>
            <div className="opts" role="radiogroup" aria-label={item}>
              {OPTIONS.map((o) => (
                <button key={o.v} type="button" role="radio" aria-checked={answers[i] === o.v}
                  className={'chip' + (answers[i] === o.v ? ' on' : '')}
                  onClick={() => setAnswers((a) => a.map((x, j) => (j === i ? o.v : x)))}>{o.label}</button>
              ))}
            </div>
          </li>
        ))}
      </ol>
      <Err>{error}</Err>
      <button className="btn lg" disabled={!done || busy} onClick={submit}>See my result</button>
      <Disclaimer />
    </div>
  )
}
