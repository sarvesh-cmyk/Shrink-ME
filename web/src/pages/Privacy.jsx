import { Link } from 'react-router-dom'

export default function Privacy() {
  return (
    <div className="landing">
      <header className="top plain">
        <Link to="/" className="brand"><span className="dot" />Shrink Me</Link>
      </header>
      <main className="page narrow prose">
        <h1>Privacy notice</h1>
        <p className="notice">Draft for launch — have this reviewed by a lawyer familiar with the
          Digital Personal Data Protection Act, 2023 before going live.</p>
        <h2>What we collect</h2>
        <ul>
          <li>Your email (to sign in) and a display name you choose. We never ask for your legal name.</li>
          <li>Things you choose to record: moods, journal entries, screening answers (PHQ-9, GAD-7).</li>
          <li>Bookings and payment references. Card and UPI details are handled by Razorpay, not us.</li>
          <li>If a message suggests you may be at risk, we record that a flag was raised (not the message itself)
            so our care team can follow up. If you ask for a call back, we store the number you give.</li>
        </ul>
        <h2>What we never do</h2>
        <ul>
          <li>Sell your data or use it for advertising.</li>
          <li>Show your journal, moods or screenings to a professional unless you switch it on for that
            professional. You can switch it off at any time.</li>
          <li>Tell donors who they helped.</li>
        </ul>
        <h2>Who can see what</h2>
        <ul>
          <li><strong>You:</strong> everything you've recorded.</li>
          <li><strong>Your professional:</strong> your display name, your bookings with them, and only the
            categories you've shared with them.</li>
          <li><strong>Our admin team:</strong> professional licences, crisis flags and aggregate numbers.
            Admins cannot read journals or session notes.</li>
        </ul>
        <h2>Your rights</h2>
        <p>You can download or delete your data from Privacy settings in the app, withdraw any consent, or
          write to the grievance officer at <em>[add contact email]</em>.</p>
        <h2>The companion</h2>
        <p>The companion is AI-assisted guidance, not a therapist, and its check-ins are screening tools,
          not diagnoses. Shrink Me is not an emergency service — in an emergency call 112 or Tele MANAS 14416.</p>
      </main>
    </div>
  )
}
