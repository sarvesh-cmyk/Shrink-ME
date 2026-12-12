import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { home } from '../App'
import { CrisisLines } from '../components/Crisis'

const APK = import.meta.env.VITE_APK_URL
const isNative = () => Boolean(window.Capacitor?.isNativePlatform?.())

export default function Landing() {
  const { session, role } = useAuth()
  if (session && role) return <Navigate to={home(role)} replace />
  return (
    <div className="landing">
      <header className="top plain">
        <span className="brand"><span className="dot" />Shrink Me</span>
        <nav>
          <Link to="/sponsor">Sponsor a session</Link>
          <Link to="/login?as=professional">For professionals</Link>
          <Link to="/login" className="btn sm">Sign in</Link>
        </nav>
      </header>

      <section className="hero">
        <p className="eyebrow">Anonymous by default · Made for India</p>
        <h1>Help shouldn't wait until it's nearly too late.</h1>
        <p className="lede">Start privately with a wellness companion, check in on how you're really doing,
          and when you're ready, talk to a verified psychologist, psychiatrist or counsellor
          — in your language, at a price that works.</p>
        <div className="row">
          <Link to="/login?mode=signup" className="btn lg">Start privately</Link>
          <Link to="/sponsor" className="btn ghost lg">Sponsor a session</Link>
        </div>
        <p className="fine">No real name needed. Your journal stays yours.</p>
      </section>

      {!isNative() && (
        <section className="band getapp">
          <h2>Get the app</h2>
          <div className="row center-row">
            {APK && <a className="btn" href={APK}>Download for Android</a>}
          </div>
          <p className="fine">iPhone: open this page in Safari → Share → <strong>Add to Home Screen</strong>.
            {APK ? ' Android: after downloading, open the file and allow installing from your browser.' : ' Android: Chrome menu → Install app.'}</p>
        </section>
      )}

      <section className="three">
        <div>
          <h3>Before therapy</h3>
          <p>A guided companion helps you name what you're feeling and runs the PHQ-9 and GAD-7
            check-ins doctors use — then suggests the right kind of professional.</p>
        </div>
        <div>
          <h3>During treatment</h3>
          <p>Every professional's licence (RCI or medical council) is checked before they appear.
            Filter by language, fee and specialisation, and book a private video session.</p>
        </div>
        <div>
          <h3>After sessions</h3>
          <p>Mood tracking, journalling and follow-through on what your professional suggested.
            You decide, per professional, what they can see — and can revoke it any time.</p>
        </div>
      </section>

      <section className="band">
        <h2>Outcome packages</h2>
        <p>Multi-session tracks built around a life situation, not a label: after the breakup,
          gender-affirming care, exam &amp; career stress — at a discount to single sessions.</p>
      </section>

      <section className="band alt">
        <h2>Can't afford a session? Someone may sponsor it.</h2>
        <p>Apply anonymously. A professional confirms the need, then a donor funds a session —
          they only ever see the category, never who you are.</p>
        <Link to="/login?mode=signup" className="btn">Apply privately</Link>
      </section>

      <section className="band">
        <h2>In crisis right now?</h2>
        <CrisisLines compact />
      </section>

      <footer className="foot">
        AI-assisted guidance, not a substitute for licensed clinical care. · <Link to="/privacy">Privacy</Link> · © 2026 Shrink Me
      </footer>
    </div>
  )
}
