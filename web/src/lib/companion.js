// Guided wellness companion — rule-based, runs entirely in the browser.
// It helps people name feelings, routes to screening and the right kind of
// professional, and helps prepare for / follow through on sessions.
// It is deliberately NOT a therapist and never offers a diagnosis.

export const TOPICS = [
  ['low', 'Feeling low'],
  ['anxious', 'Anxious or stressed'],
  ['relationship', 'Relationship or breakup'],
  ['exams', 'Exams or career'],
  ['identity', 'Identity or gender'],
  ['family', 'Family'],
  ['talk', 'I just want to talk'],
  ['prepare', 'Prepare for my session'],
  ['after', 'After my session'],
]

export const TOPIC_INTRO = {
  low: "Thank you for saying that. Feeling low can make even small things feel heavy.",
  anxious: "That sounds exhausting. Anxiety has a way of making everything feel urgent at once.",
  relationship: "Breakups and relationship strain can hurt in a very physical way. It makes sense this is taking up space.",
  exams: "Exam and career pressure in India can feel like your whole future rides on one result. You are more than a rank or a score.",
  identity: "Thank you for trusting me with this. Questions about identity and gender deserve care, not judgement — you set the pace here.",
  family: "Family can be our biggest support and our biggest source of stress — sometimes both in the same day.",
}

export const DURATIONS = ['A few days', 'A few weeks', 'A few months', 'As long as I can remember']

export const FEELINGS = ['Sad', 'Numb', 'Overwhelmed', 'Lonely', 'Anxious', 'Angry', 'Guilty',
  'Ashamed', 'Confused', 'Tired', 'Scared', 'Restless', 'Hopeless', 'Stuck']

export const SLEEP = ['Sleeping okay', 'Hard to fall asleep', 'Waking up a lot', 'Sleeping too much']

const TOPIC_KIND = {
  low: 'psychologist', anxious: 'psychologist', relationship: 'relationship_counsellor',
  exams: 'career_counsellor', identity: 'psychologist', family: 'counsellor', talk: 'counsellor',
}
const TOPIC_PACKAGE = {
  relationship: 'after-the-breakup', exams: 'exam-career-stress', identity: 'gender-affirming-care',
}

export function recommend(ctx) {
  const heavy = ['Hopeless', 'Numb'].some((f) => ctx.feelings.includes(f))
  const long = ['A few months', 'As long as I can remember'].includes(ctx.duration)
  const anxious = ctx.topic === 'anxious' || ctx.feelings.some((f) => ['Anxious', 'Restless', 'Scared'].includes(f))
  const tool = anxious && !heavy ? 'gad7' : 'phq9'
  let kind = TOPIC_KIND[ctx.topic] || 'psychologist'
  if (heavy && long) kind = 'psychologist'
  const psychiatristNote = heavy && long && ctx.sleep && ctx.sleep !== 'Sleeping okay'
  return { tool, kind, pkg: TOPIC_PACKAGE[ctx.topic], psychiatristNote }
}

export function reflect(ctx) {
  const parts = []
  if (ctx.feelings.length) {
    const f = ctx.feelings.map((x) => x.toLowerCase())
    parts.push(`It sounds like you've been feeling ${f.length > 1 ? f.slice(0, -1).join(', ') + ' and ' + f.at(-1) : f[0]}`)
  } else parts.push("It sounds like a lot has been going on")
  if (ctx.duration) parts.push(`for ${ctx.duration.toLowerCase().replace('as long as i can remember', 'a long time')}`)
  return parts.join(' ') + '. Naming it is a real first step.'
}

export function prepNote(ctx, extra = {}) {
  const lines = ["Things I'd like to bring up:"]
  const topic = TOPICS.find(([k]) => k === ctx.topic)?.[1]
  if (topic && !['talk', 'prepare', 'after'].includes(ctx.topic)) lines.push(`• What's been on my mind: ${topic.toLowerCase()}`)
  if (ctx.duration) lines.push(`• How long: ${ctx.duration.toLowerCase()}`)
  if (ctx.feelings.length) lines.push(`• Feelings: ${ctx.feelings.join(', ').toLowerCase()}`)
  if (ctx.sleep) lines.push(`• Sleep: ${ctx.sleep.toLowerCase()}`)
  if (extra.screenings?.length) {
    for (const s of extra.screenings) lines.push(`• Latest ${s.tool === 'phq9' ? 'PHQ-9' : 'GAD-7'}: ${s.score} (${s.severity})`)
  }
  if (extra.moodAvg) lines.push(`• My average mood this week: ${extra.moodAvg.toFixed(1)} / 5`)
  for (const n of ctx.notes) lines.push(`• In my words: "${n}"`)
  lines.push("• What I'd like from this session: ")
  return lines.join('\n')
}

const OPEN = [
  [/\b(sleep|insomnia|cant sleep|neend)\b/, "Sleep and mood feed into each other. What usually goes through your mind when you can't sleep?"],
  [/\b(exam|neet|jee|boards?|marks|rank|result|upsc|cat)\b/, "That pressure is real, and it's not a measure of your worth. What's weighing on you most — the work, the expectations, or what happens after?"],
  [/\b(mom|mum|dad|papa|mummy|parents?|family|ghar)\b/, "Family situations can be hard to talk about because there's so much history. What do you wish they understood?"],
  [/\b(ex|breakup|break up|boyfriend|girlfriend|partner|husband|wife|marriage)\b/, "Relationships take up so much of our inner world. What do you miss, and what don't you miss?"],
  [/\b(work|boss|office|job|manager|career|salary)\b/, "Work stress can follow us home. Is it the amount of work, the people, or feeling stuck?"],
  [/\b(alone|lonely|no one|nobody|akela|akeli)\b/, "Feeling alone is one of the hardest feelings there is. Is there anyone, even one person, you feel a little safe with?"],
  [/\b(angry|anger|gussa|furious|hate)\b/, "Anger often shows up to protect something that hurts underneath. What do you think it might be protecting?"],
  [/\b(anxious|panic|nervous|scared|dar)\b/, "That sounds really uncomfortable. Try this with me: breathe in for 4, hold for 4, out for 6. What's the worry that keeps coming back?"],
]
const DEFAULTS = [
  "That sounds heavy. What part of it feels hardest right now?",
  "Thank you for telling me. How does your body feel when you think about it?",
  "If a close friend told you this, what would you want them to hear?",
  "I'm listening. What would feel even a little bit better this week?",
  "That makes sense given what you're carrying. What has helped, even slightly, before?",
]

export function openReply(text, turn) {
  const t = text.toLowerCase()
  for (const [re, reply] of OPEN) if (re.test(t)) return reply
  return DEFAULTS[turn % DEFAULTS.length]
}
