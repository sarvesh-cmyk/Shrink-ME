import { useParams, Link } from 'react-router-dom'
import { supabase, q, when } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useLoad, Err, Loading } from '../components/ui'

const JITSI = import.meta.env.VITE_JITSI_DOMAIN || 'meet.jit.si'

export default function SessionRoom() {
  const { id } = useParams()
  const { profile, role } = useAuth()
  const [b, { loading, error }] = useLoad(
    () => q(supabase.from('bookings').select('*').eq('id', id).single()), [id])

  if (loading) return <Loading />
  if (error || !b) return <Err>{error || 'Session not found'}</Err>
  const opens = new Date(b.starts_at).getTime() - 10 * 60 * 1000
  const closes = new Date(b.ends_at).getTime() + 30 * 60 * 1000
  const now = Date.now()
  const back = role === 'professional' ? `/pro/session/${b.id}` : '/app/bookings'

  if (b.status !== 'confirmed') return <><Err>This session isn't confirmed.</Err><Link to={back}>Back</Link></>
  if (now < opens) return (
    <div className="narrow">
      <h1>Your session room</h1>
      <p>The room opens 10 minutes before your session on <strong>{when(b.starts_at)}</strong>.</p>
      <Link to={back} className="btn ghost">Back</Link>
    </div>
  )
  if (now > closes) return <><p>This session has ended.</p><Link to={back}>Back</Link></>

  const name = encodeURIComponent(profile?.display_name || 'Guest')
  const src = `https://${JITSI}/${b.room_name}#userInfo.displayName="${name}"&config.prejoinPageEnabled=true&config.disableDeepLinking=true`
  return (
    <div className="room">
      <div className="row-between">
        <p className="muted">Private room · only you and your {role === 'professional' ? 'client' : 'professional'} have this link.</p>
        <a className="btn ghost sm" href={`https://${JITSI}/${b.room_name}`} target="_blank" rel="noreferrer">Open in new tab</a>
      </div>
      <iframe title="Session" src={src} allow="camera; microphone; fullscreen; display-capture; autoplay" />
      <Link to={back}>Leave session</Link>
    </div>
  )
}
