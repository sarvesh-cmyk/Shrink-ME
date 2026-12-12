import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, q, PRO_KINDS } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { assessRisk } from '../../lib/crisis'
import { useCrisis, raiseFlag, CrisisLines } from '../../components/Crisis'
import { Disclaimer } from '../../components/ui'
import * as C from '../../lib/companion'
import { TOOLS } from '../../lib/screening'

const fresh = () => ({ topic: null, duration: null, feelings: [], sleep: null, notes: [] })

export default function Companion() {
  const { profile } = useAuth()
  const crisis = useCrisis()
  const [msgs, setMsgs] = useState([])
  const [stage, setStage] = useState('topic')
  const [ctx, setCtx] = useState(fresh)
  const [picked, setPicked] = useState([])
  const [text, setText] = useState('')
  const [turn, setTurn] = useState(0)
  const endRef = useRef(null)

  const bot = (m) => setMsgs((x) => [...x, { from: 'bot', ...(typeof m === 'string' ? { text: m } : m) }])
  const me = (t) => setMsgs((x) => [...x, { from: 'me', text: t }])

  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    bot(`Hi ${profile?.display_name || 'there'}. I'm your wellness companion — not a therapist, just a private space to sort through what's going on. Nothing you type here is saved unless you choose to save it.`)
    bot('What brings you here today?')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [msgs, stage])

  const onCrisis = (level) => {
    raiseFlag('companion', level)
    if (level === 'high') {
      bot({ text: "I'm really glad you told me. What you're feeling matters, and you deserve support right now from a person. These lines are free, and someone will listen:", crisis: true })
      crisis.show('companion', 'high')
    } else {
      bot({ text: "That sounds incredibly hard. If it ever starts to feel like too much to carry, these free lines are there any time:", crisis: true })
    }
  }

  const pickTopic = (k, label) => {
    me(label)
    const c = { ...fresh(), topic: k }
    setCtx(c)
    if (k === 'prepare') { prepare(c); return }
    if (k === 'after') { bot("How did it go? What did your professional suggest you try?"); setStage('after1'); return }
    if (k === 'talk') { bot("I'm here. Tell me whatever's on your mind — as much or as little as you like."); setStage('open'); return }
    bot(C.TOPIC_INTRO[k]); bot('How long has this been going on?'); setStage('duration')
  }

  const pickDuration = (d) => {
    me(d); setCtx((c) => ({ ...c, duration: d }))
    bot('Which of these words fit, even a little? Pick as many as you like.'); setPicked([]); setStage('feelings')
  }

  const doneFeelings = () => {
    me(picked.length ? picked.join(', ') : "I'm not sure")
    setCtx((c) => ({ ...c, feelings: picked }))
    bot((picked.length ? 'Thank you.' : 'Not being sure is okay too.') + ' Would you like to say a little more in your own words? Or skip ahead.')
    setStage('words')
  }

  const pickSleep = (s) => {
    me(s)
    const c = { ...ctx, sleep: s }
    setCtx(c)
    finish(c)
  }

  const finish = (c) => {
    bot(C.reflect(c))
    const r = C.recommend(c)
    bot({
      text: `Here's what might help next. A short ${r.tool === 'phq9' ? 'mood' : 'anxiety'} check-in (${TOOLS[r.tool].items.length} questions) gives you — and, if you choose, a professional — a clearer picture. Based on what you've shared, a ${PRO_KINDS[r.kind].toLowerCase()} could be a good person to talk to.`
        + (r.psychiatristNote ? ' Since this has lasted a while and is affecting your sleep, a psychiatrist can also assess whether medication might help alongside therapy.' : ''),
      links: [
        [`/app/screening/${r.tool}`, `Take the ${r.tool === 'phq9' ? 'mood' : 'anxiety'} check`],
        [`/app/find?kind=${r.kind}`, `See ${PRO_KINDS[r.kind].toLowerCase()}s`],
        ...(r.pkg ? [['/app/packages', 'See the matching package']] : []),
      ],
    })
    setStage('end')
  }

  const prepare = async (c) => {
    bot('Let me pull together what might be useful to bring up…')
    let screenings = [], moodAvg = null
    try {
      screenings = await q(supabase.from('screenings').select('tool,score,severity,created_at').order('created_at', { ascending: false }).limit(2))
      const since = new Date(Date.now() - 7 * 864e5).toISOString()
      const moods = await q(supabase.from('mood_entries').select('mood').gte('created_at', since))
      if (moods.length) moodAvg = moods.reduce((a, m) => a + m.mood, 0) / moods.length
    } catch { /* offline is fine */ }
    const note = C.prepNote(c, { screenings, moodAvg })
    bot({ text: "Here's a starting point. Add anything you'd like, then save it to your journal or copy it before your session.", note })
    setStage('end')
  }

  const saveJournal = async (body) => {
    try {
      await q(supabase.from('journal_entries').insert({ body }))
      bot({ text: 'Saved to your journal.', links: [['/app/journal', 'Open journal']] })
    } catch (e) { bot('Sorry, I could not save that: ' + e.message) }
  }

  const send = (e) => {
    e?.preventDefault()
    const t = text.trim()
    if (!t) return
    setText('')
    me(t)
    const risk = assessRisk(t)
    if (risk) onCrisis(risk)

    if (stage === 'words') {
      setCtx((c) => ({ ...c, notes: [...c.notes, t] }))
      bot('Thank you for putting that into words. One more: how has your sleep been?'); setStage('sleep'); return
    }
    if (stage === 'after1') {
      setCtx((c) => ({ ...c, notes: [t] }))
      bot("That's useful to hold on to. What's one small step you could try before your next session?"); setStage('after2'); return
    }
    if (stage === 'after2') {
      const body = `Plan from my session\n\nWhat my professional suggested: ${ctx.notes[0] || ''}\nMy small step this week: ${t}`
      bot({ text: "That's a good, concrete step. Want me to save this plan to your journal so you can come back to it?", note: body })
      setStage('end'); return
    }
    if (risk === 'high') return
    const n = turn + 1
    setTurn(n)
    if (stage !== 'open') setStage('open')
    bot(C.openReply(t, n))
    if (n === 3) {
      bot({
        text: "I'm glad you're talking this through. If you'd like, a short check-in or a conversation with a professional could help you go further than I can.",
        links: [['/app/screening/phq9', 'Mood check'], ['/app/find', 'Find a professional']],
      })
    }
  }

  const restart = () => { setCtx(fresh()); setTurn(0); bot('What would you like to talk about?'); setStage('topic') }

  return (
    <div className="companion">
      <div className="chat" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={'msg ' + m.from}>
            <p>{m.text}</p>
            {m.crisis && <CrisisLines compact />}
            {m.note && <NoteCard note={m.note} onSave={saveJournal} />}
            {m.links && <div className="row">{m.links.map(([to, l]) => <Link key={to} to={to} className="btn sm ghost">{l}</Link>)}</div>}
          </div>
        ))}

        {stage === 'topic' && (
          <div className="chips">{C.TOPICS.map(([k, l]) => <button key={k} className="chip" onClick={() => pickTopic(k, l)}>{l}</button>)}</div>
        )}
        {stage === 'duration' && (
          <div className="chips">{C.DURATIONS.map((d) => <button key={d} className="chip" onClick={() => pickDuration(d)}>{d}</button>)}</div>
        )}
        {stage === 'feelings' && (
          <>
            <div className="chips">{C.FEELINGS.map((f) => (
              <button key={f} className={'chip' + (picked.includes(f) ? ' on' : '')} aria-pressed={picked.includes(f)}
                onClick={() => setPicked((p) => (p.includes(f) ? p.filter((x) => x !== f) : [...p, f]))}>{f}</button>
            ))}</div>
            <button className="btn sm" onClick={doneFeelings}>{picked.length ? 'Done' : "I'm not sure"}</button>
          </>
        )}
        {stage === 'words' && (
          <button className="chip" onClick={() => { me('Skip'); bot('That\'s fine. How has your sleep been?'); setStage('sleep') }}>Skip</button>
        )}
        {stage === 'sleep' && (
          <div className="chips">{C.SLEEP.map((s) => <button key={s} className="chip" onClick={() => pickSleep(s)}>{s}</button>)}</div>
        )}
        {(stage === 'end' || stage === 'open') && (
          <button className="chip" onClick={restart}>Talk about something else</button>
        )}
        <div ref={endRef} />
      </div>

      <form className="composer" onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type in any language you're comfortable with…"
          aria-label="Message" maxLength={1000} />
        <button className="btn" disabled={!text.trim()}>Send</button>
      </form>
      <Disclaimer />
    </div>
  )
}

function NoteCard({ note, onSave }) {
  const [v, setV] = useState(note)
  const [copied, setCopied] = useState(false)
  return (
    <div className="note">
      <textarea rows={Math.min(12, v.split('\n').length + 1)} value={v} onChange={(e) => setV(e.target.value)} />
      <div className="row">
        <button className="btn sm" onClick={() => onSave(v)}>Save to journal</button>
        <button className="btn sm ghost" onClick={async () => { await navigator.clipboard?.writeText(v); setCopied(true) }}>
          {copied ? 'Copied' : 'Copy'}</button>
      </div>
    </div>
  )
}
