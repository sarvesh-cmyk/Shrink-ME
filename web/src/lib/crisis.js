// Crisis resources and an on-device risk check that runs on every companion
// message and journal entry. It never waits on the network, is never gated
// behind a subscription, and errs on the side of showing help.
//
// Verify these numbers periodically against each organisation's own website.
export const CRISIS_LINES = [
  { name: 'Tele MANAS (Govt. of India)', phone: '14416', alt: '1-800-891-4416',
    hours: '24×7, free, 20+ languages' },
  { name: 'Vandrevala Foundation', phone: '+919999666555', display: '+91 99996 66555',
    hours: '24×7, call or WhatsApp' },
  { name: 'iCall (TISS)', phone: '+919152987821', display: '+91 91529 87821',
    hours: 'Mon–Sat, daytime' },
  { name: 'Emergency (police / ambulance)', phone: '112', hours: '24×7' },
]

const HIGH = [
  'kill myself', 'killing myself', 'suicide', 'suicidal', 'end my life', 'end it all',
  'want to die', 'wanna die', 'better off dead', 'dont want to live', 'do not want to live',
  'no reason to live', 'take my own life', 'hang myself', 'jump off', 'overdose',
  'slit my', 'cut myself', 'hurt myself', 'self harm', 'selfharm', 'not be alive',
  'disappear forever', 'say goodbye forever',
  // Hinglish
  'mar jana', 'marna chahta', 'marna chahti', 'mar jaunga', 'mar jaungi', 'khudkushi',
  'aatmahatya', 'atmahatya', 'jeena nahi', 'jina nahi', 'zindagi khatam', 'khud ko khatam',
  // Devanagari
  'आत्महत्या', 'खुदकुशी', 'मरना चाहता', 'मरना चाहती', 'जीना नहीं', 'मर जाना', 'ज़िंदगी खत्म', 'जिंदगी खत्म',
  // Tamil
  'தற்கொலை', 'சாக வேண்டும்',
]
const MEDIUM = [
  'hopeless', 'cant go on', 'can not go on', 'give up on everything', 'worthless',
  'no way out', 'trapped', 'nobody would miss me', 'no one would miss me', 'burden to everyone',
  'koi fayda nahi', 'thak gaya hoon', 'thak gayi hoon', 'bekaar hoon',
]

function normalise(text) {
  return ' ' + text.toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim() + ' '
}

/** Returns 'high' | 'medium' | null */
export function assessRisk(text = '') {
  const t = normalise(text)
  if (HIGH.some((k) => t.includes(' ' + normalise(k).trim()))) return 'high'
  if (MEDIUM.some((k) => t.includes(' ' + normalise(k).trim()))) return 'medium'
  return null
}
