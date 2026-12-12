// PHQ-9 and GAD-7 are free to use without permission (Pfizer / Spitzer et al.).
// These are screening tools, not diagnoses.
export const OPTIONS = [
  { v: 0, label: 'Not at all' },
  { v: 1, label: 'Several days' },
  { v: 2, label: 'More than half the days' },
  { v: 3, label: 'Nearly every day' },
]

export const TOOLS = {
  phq9: {
    title: 'Mood check (PHQ-9)',
    intro: 'Over the last 2 weeks, how often have you been bothered by any of the following?',
    items: [
      'Little interest or pleasure in doing things',
      'Feeling down, depressed, or hopeless',
      'Trouble falling or staying asleep, or sleeping too much',
      'Feeling tired or having little energy',
      'Poor appetite or overeating',
      'Feeling bad about yourself — or that you are a failure or have let yourself or your family down',
      'Trouble concentrating on things, such as reading or watching television',
      'Moving or speaking so slowly that other people could have noticed — or being so fidgety or restless that you have been moving around a lot more than usual',
      'Thoughts that you would be better off dead, or of hurting yourself in some way',
    ],
    riskItem: 8,
  },
  gad7: {
    title: 'Anxiety check (GAD-7)',
    intro: 'Over the last 2 weeks, how often have you been bothered by the following problems?',
    items: [
      'Feeling nervous, anxious, or on edge',
      'Not being able to stop or control worrying',
      'Worrying too much about different things',
      'Trouble relaxing',
      'Being so restless that it is hard to sit still',
      'Becoming easily annoyed or irritable',
      'Feeling afraid, as if something awful might happen',
    ],
    riskItem: null,
  },
}

export function interpret(tool, score) {
  const s = score
  if (s <= 4) return { level: 'minimal', text: 'Your answers suggest minimal symptoms right now. Keep checking in with yourself.' }
  if (s <= 9) return { level: 'mild', text: 'Your answers suggest mild symptoms. Talking to a counsellor can still help, especially if this has lasted a while.' }
  if (s <= 14) return { level: 'moderate', text: 'Your answers suggest moderate symptoms. This is worth discussing with a psychologist or counsellor.' }
  if (tool === 'phq9' && s <= 19) return { level: 'moderately severe', text: 'Your answers suggest moderately severe symptoms. We recommend speaking with a professional soon — a psychologist, and possibly a psychiatrist.' }
  return { level: 'severe', text: 'Your answers suggest severe symptoms. Please speak with a professional soon. A psychiatrist can assess whether medication may help alongside therapy.' }
}

export function recommendKinds(results) {
  const kinds = new Set(['psychologist'])
  for (const r of results) {
    if (r.score >= 15) kinds.add('psychiatrist')
    if (r.score >= 5) kinds.add('counsellor')
  }
  return [...kinds]
}
