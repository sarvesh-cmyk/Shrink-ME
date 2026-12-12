import { createClient } from '@supabase/supabase-js'

// Public project address and public (anon) key. Safe to include in the app:
// the database's row-level security rules are what protect the data.
const url = 'https://bjlwopktihoomrxrrxlz.supabase.co'
const key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJqbHdvcGt0aWhvb21yeHJyeGx6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwODQyNjIsImV4cCI6MjExMjY2MDI2Mn0.-OGndE3cD8RkidnkyBxTUW0f3CsRFxOT0hGimMqMzRA'

export const configured = Boolean(url && key)
export const supabase = configured
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } })
  : null

// Unwraps { data, error } and throws a readable message.
export async function q(promise) {
  const { data, error } = await promise
  if (error) throw new Error(cleanError(error.message))
  return data
}

export function cleanError(msg = '') {
  if (msg.includes('row-level security')) return 'You do not have permission to do that.'
  if (msg.includes('permission denied')) return 'You do not have permission to do that.'
  if (msg.includes('Invalid login')) return 'Email or password is incorrect.'
  return msg
}

export const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN')
export const when = (d) => new Date(d).toLocaleString('en-IN', {
  weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
})
export const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

export const PRO_KINDS = {
  psychologist: 'Psychologist',
  psychiatrist: 'Psychiatrist',
  counsellor: 'Counsellor',
  relationship_counsellor: 'Relationship counsellor',
  career_counsellor: 'Career counsellor',
}
export const LANGUAGES = ['English', 'Hindi', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Marathi',
  'Bengali', 'Gujarati', 'Punjabi', 'Odia', 'Urdu', 'Assamese']
export const NEEDS = {
  student_stress: 'Student / exam stress',
  relationship: 'Relationship & breakup',
  gender_affirming: 'Gender-affirming care',
  postpartum: 'Postpartum support',
  grief: 'Grief & loss',
  workplace: 'Workplace burnout',
  general: 'General support',
}
