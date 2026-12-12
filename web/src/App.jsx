import { Routes, Route, Navigate, NavLink, Link, useNavigate } from 'react-router-dom'
import { useAuth } from './lib/auth'
import { configured } from './lib/supabase'
import Landing from './pages/Landing'
import AuthPage from './pages/Auth'
import Sponsor from './pages/Sponsor'
import Privacy from './pages/Privacy'
import SessionRoom from './pages/SessionRoom'
import PatientHome from './pages/patient/Home'
import Companion from './pages/patient/Companion'
import Screening from './pages/patient/Screening'
import FindPro from './pages/patient/FindPro'
import ProDetail from './pages/patient/ProDetail'
import MyBookings from './pages/patient/Bookings'
import Mood from './pages/patient/Mood'
import Journal from './pages/patient/Journal'
import Packages from './pages/patient/Packages'
import ApplySponsorship from './pages/patient/ApplySponsorship'
import Settings from './pages/patient/Settings'
import ProHome from './pages/pro/Home'
import ProProfile from './pages/pro/Profile'
import ProSlots from './pages/pro/Slots'
import ProSession from './pages/pro/Session'
import ProEarnings from './pages/pro/Earnings'
import ProVerify from './pages/pro/VerifyRequests'
import AdminHome from './pages/admin/Home'
import AdminPros from './pages/admin/Pros'
import AdminCrisis from './pages/admin/Crisis'
import AdminPackages from './pages/admin/Packages'
import AdminSettings from './pages/admin/Settings'

const NAV = {
  patient: [
    ['/app', 'Home'], ['/app/companion', 'Companion'], ['/app/find', 'Find help'],
    ['/app/bookings', 'Sessions'], ['/app/mood', 'Mood'], ['/app/journal', 'Journal'],
    ['/app/packages', 'Packages'], ['/app/settings', 'Privacy'],
  ],
  professional: [
    ['/pro', 'Dashboard'], ['/pro/slots', 'Availability'], ['/pro/earnings', 'Earnings'],
    ['/pro/requests', 'Sponsorships'], ['/pro/profile', 'Profile & licence'],
  ],
  admin: [
    ['/admin', 'Overview'], ['/admin/pros', 'Verify pros'], ['/admin/crisis', 'Crisis flags'],
    ['/admin/packages', 'Packages'], ['/admin/settings', 'Settings'],
  ],
}

function Shell({ children }) {
  const { role, profile, signOut } = useAuth()
  const nav = useNavigate()
  return (
    <div className="shell">
      <header className="top">
        <Link to="/" className="brand"><span className="dot" />Shrink Me</Link>
        <nav>
          {(NAV[role] || []).map(([to, label]) => (
            <NavLink key={to} to={to} end>{label}</NavLink>
          ))}
        </nav>
        <div className="who">
          <span>{profile?.display_name}</span>
          <button className="link" onClick={async () => { await signOut(); nav('/') }}>Sign out</button>
        </div>
      </header>
      <main className="page">{children}</main>
      <footer className="foot">
        AI-assisted guidance, not a substitute for licensed clinical care. · <Link to="/privacy">Privacy</Link>
      </footer>
    </div>
  )
}

function Guard({ allow, children }) {
  const { session, role, loading } = useAuth()
  if (loading) return <div className="center">Loading…</div>
  if (!session) return <Navigate to="/login" replace />
  if (!role) return <div className="center">Setting up your account…</div>
  if (!allow.includes(role)) return <Navigate to={home(role)} replace />
  return <Shell>{children}</Shell>
}

export const home = (role) => (role === 'professional' ? '/pro' : role === 'admin' ? '/admin' : '/app')

export default function App() {
  if (!configured) {
    return (
      <div className="center setup">
        <h1>Shrink Me</h1>
        <p>The app isn't connected to its database yet. Add <code>VITE_SUPABASE_URL</code> and{' '}
          <code>VITE_SUPABASE_ANON_KEY</code> (see SETUP.md).</p>
      </div>
    )
  }
  const P = (el) => <Guard allow={['patient']}>{el}</Guard>
  const R = (el) => <Guard allow={['professional']}>{el}</Guard>
  const A = (el) => <Guard allow={['admin']}>{el}</Guard>
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<AuthPage />} />
      <Route path="/sponsor" element={<Sponsor />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/session/:id" element={<Guard allow={['patient', 'professional']}><SessionRoom /></Guard>} />

      <Route path="/app" element={P(<PatientHome />)} />
      <Route path="/app/companion" element={P(<Companion />)} />
      <Route path="/app/screening/:tool" element={P(<Screening />)} />
      <Route path="/app/find" element={P(<FindPro />)} />
      <Route path="/app/pro/:id" element={P(<ProDetail />)} />
      <Route path="/app/bookings" element={P(<MyBookings />)} />
      <Route path="/app/mood" element={P(<Mood />)} />
      <Route path="/app/journal" element={P(<Journal />)} />
      <Route path="/app/packages" element={P(<Packages />)} />
      <Route path="/app/sponsorship" element={P(<ApplySponsorship />)} />
      <Route path="/app/settings" element={P(<Settings />)} />

      <Route path="/pro" element={R(<ProHome />)} />
      <Route path="/pro/profile" element={R(<ProProfile />)} />
      <Route path="/pro/slots" element={R(<ProSlots />)} />
      <Route path="/pro/session/:id" element={R(<ProSession />)} />
      <Route path="/pro/earnings" element={R(<ProEarnings />)} />
      <Route path="/pro/requests" element={R(<ProVerify />)} />

      <Route path="/admin" element={A(<AdminHome />)} />
      <Route path="/admin/pros" element={A(<AdminPros />)} />
      <Route path="/admin/crisis" element={A(<AdminCrisis />)} />
      <Route path="/admin/packages" element={A(<AdminPackages />)} />
      <Route path="/admin/settings" element={A(<AdminSettings />)} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
