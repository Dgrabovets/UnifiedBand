// Model router — how often the classifier is right, measured on the prompts tagged with #label=.
//
// Pure like router-core.mjs: scripts/router-eval.mjs reads the files and prints, a test loads this one.
//   chosen  the model the classifier picks for the prompt (router.json rules included), also when its confidence
//           keeps it inline; "none" when it picks nothing (too short, a short follow-up, an opt-out).
// A prompt with its own #model= tag says nothing about the classifier and is left out.

import { decide, gate, hasOverride, pyStrip } from './router-core.mjs'

const LABELS = ['haiku', 'sonnet', 'opus']
const CHOICES = [...LABELS, 'fable', 'none']
// Fewer labelled prompts than this say nothing about a threshold.
export const FLOOR_MIN = 50
// A word has to be behind this many mistakes before a rule is proposed for it.
const RULE_MIN = 3

// The lines of labels.jsonl as [{label, prompt}]; a prompt labelled twice counts once, with its newest label.
export function parseLabels(text) {
  const rows = new Map()
  for (const line of text.split('\n')) {
    try {
      const { label, prompt } = JSON.parse(line)
      if (LABELS.includes(label) && typeof prompt === 'string' && prompt) rows.set(prompt, { label, prompt })
    } catch {}
  }
  return [...rows.values()]
}

function classify(prompt, config, floor) {
  const deps = { now: () => '', sha: () => '', id: () => '', budgetGate: () => false }
  const text = pyStrip(prompt)
  if (gate(text, deps)[0]) return { chosen: 'none' }
  // The session model only decides whether a pick is ordered, not what is picked.
  const { decision } = decide({ prompt: text, parent: 'opus', config, routeFloor: floor }, deps).row
  return decision.model ? { chosen: decision.model, confidence: decision.confidence } : { chosen: 'none' }
}

// {floor, right, wrong}: the confidence from which routing is most often right, counting each routed pick as one for or
// against; floor null when no threshold comes out ahead. Null below FLOOR_MIN prompts.
export function proposeFloor(picks) {
  if (picks.length < FLOOR_MIN) return null
  let best = { floor: null, right: 0, wrong: 0 }
  // From the highest down, so a tie keeps the more careful floor.
  for (const floor of [...new Set(picks.filter(p => p.confidence !== undefined).map(p => p.confidence))].sort((a, b) => b - a)) {
    const routed = picks.filter(p => p.confidence >= floor)
    const right = routed.filter(p => p.chosen === p.label).length
    const wrong = routed.length - right
    if (right - wrong > best.right - best.wrong) best = { floor, right, wrong }
  }
  return best
}

// router.json rules out of repeated mistakes: a word (four letters or more) behind several of them that no prompt with
// another label contains, so the rule cannot break a right answer among these prompts.
export function suggestRules(picks) {
  const rules = []
  for (const label of LABELS) {
    const mistakes = picks.filter(p => p.label === label && p.chosen !== label)
    const found = new Map()
    for (const mistake of mistakes) {
      for (const word of new Set(mistake.prompt.toLowerCase().match(/\p{L}{4,}/gu) ?? [])) found.set(word, [...(found.get(word) ?? []), mistake])
    }
    const covered = new Set()
    for (const [word, hit] of [...found].sort((a, b) => b[1].length - a[1].length || b[0].length - a[0].length)) {
      if (hit.length < RULE_MIN || hit.every(p => covered.has(p))) continue
      // A rule matches a substring, so the check does too.
      if (picks.some(p => p.label !== label && p.prompt.toLowerCase().includes(word))) continue
      hit.forEach(p => covered.add(p))
      rules.push({ match: word, model: label, reason: `${hit.length} prompts labelled ${label} were decided otherwise` })
    }
  }
  return rules
}

export function evaluate(rows, config = {}, floor = 0.6) {
  const picks = rows.filter(r => !hasOverride(r.prompt)).map(r => ({ ...r, ...classify(r.prompt, config, floor) }))
  const table = Object.fromEntries(LABELS.map(label => [label, Object.fromEntries(CHOICES.map(chosen => [chosen, picks.filter(p => p.label === label && p.chosen === chosen).length]))]))
  return {
    total: picks.length,
    correct: picks.filter(p => p.chosen === p.label).length,
    tagged: rows.length - picks.length,
    belowFloor: picks.filter(p => p.confidence < floor).length,
    currentFloor: floor,
    table,
    floor: proposeFloor(picks),
    rules: suggestRules(picks),
  }
}

export function formatReport(r) {
  if (!r.total) return 'No labelled prompts yet. Add #label=haiku, #label=sonnet or #label=opus to a prompt.'
  const cells = values => values.map(v => String(v).padStart(8)).join('')
  const lines = [
    `Accuracy: ${Math.round((r.correct / r.total) * 100)}% (${r.correct} of ${r.total})${r.tagged ? `; ${r.tagged} with #model= left out` : ''}`,
    `${r.belowFloor} picks are below the floor ${r.currentFloor}, so the router keeps them inline.`,
    '',
    'Expected (rows) against chosen (columns):',
    `${''.padEnd(8)}${cells(CHOICES)}`,
    ...LABELS.map(label => `${label.padEnd(8)}${cells(CHOICES.map(chosen => r.table[label][chosen]))}`),
    '',
  ]
  if (!r.floor) lines.push(`Confidence floor: a proposed floor needs ${FLOOR_MIN} labelled prompts, ${r.total} so far.`)
  else if (r.floor.floor === null) lines.push('Confidence floor: no threshold routes rightly more often than wrongly, so none is proposed.')
  else lines.push(`Confidence floor: ${r.floor.floor} would route ${r.floor.right} rightly and ${r.floor.wrong} wrongly. To try it: CC_ROUTER_ROUTE_FLOOR=${r.floor.floor}`)
  if (r.rules.length) lines.push('', 'Possible router.json rules (nothing is written):', JSON.stringify({ rules: r.rules }, null, 2))
  else lines.push('', `No rule to propose: no word is behind ${RULE_MIN} mistakes of one label without appearing under another.`)
  return lines.join('\n')
}
