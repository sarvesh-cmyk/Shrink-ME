# Shrink Me

An AI-assisted mental wellness platform connecting people in India with licensed mental health professionals.
Anonymous by default.

**Setup and launch steps: [SETUP.md](SETUP.md)**

## What's built (Phase 1 / MVP)

**Patients**
- Anonymous sign-up (display name only)
- Guided wellness companion: names feelings, suggests the right type of professional, prepares for sessions,
  helps with follow-through afterwards
- PHQ-9 and GAD-7 check-ins, scored on the server
- Crisis safety layer: on-device risk detection on every companion message and journal entry
  (English, Hinglish, Hindi, Tamil); a "Need help now?" button that is always visible and always free;
  call-back requests that go to the care team
- Search by type, language, gender and fee; book a slot; pay (Razorpay or demo mode); private Jitsi video room
- Mood tracker, private journal, outcome packages with between-session exercises
- "Sponsor a session": apply anonymously, a professional confirms the need, donors fund it
- Per-professional consent switches for mood, screenings and journal; data export; account deletion

**Professionals**
- Licence submission (RCI / NMC / State Medical Council) with document upload
- Profile, own fee, languages and specialisations; recurring availability slots
- Dashboard, private session notes, data the patient has chosen to share, mark sessions complete or missed
- Earnings by month; confirm sponsorship requests

**Admin**
- Verification queue with secure document viewing
- Crisis flag review, with call-backs listed first
- Packages editor (no code change needed); commission and payment settings; aggregate stats only

## Privacy by design (enforced in the database, not just the UI)
- A professional sees a patient's moods, screenings or journal only if the patient has given consent for that
  professional **and** they have a booking together. Consent can be revoked instantly.
- Admins cannot read journals or session notes. Session notes are visible only to the professional who wrote them.
- Fees, commission, discounts and slot locking are calculated on the server and can't be changed from the browser.
- Donors only ever see a need category, never who they helped.
- Companion conversations are not stored. Crisis flags record that risk was detected, never the message itself.

44 automated database tests cover these rules: `supabase/tests/scenario.sql`.

## Stack
React + Vite (installable PWA) · Supabase (Postgres, Auth, Storage, Edge Functions) · Razorpay · Jitsi · GitHub Pages
