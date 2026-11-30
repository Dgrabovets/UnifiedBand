import { expect, test } from 'claude-code/testing'

import { evaluate, formatReport, parseLabels, proposeFloor, suggestRules } from '../hooks/router-eval.mjs'

const line = (label: string, prompt: string) => JSON.stringify({ label, prompt })

test('the labels file is read line by line, and the newest label of a prompt wins', () => {
  const text = [line('haiku', 'fix the typo in the README title'), 'not json', '{"label":"fable","prompt":"x"}', '{"label":"opus"}', line('sonnet', 'fix the typo in the README title'), ''].join('\n')
  expect(parseLabels(text)).toEqual([{ label: 'sonnet', prompt: 'fix the typo in the README title' }])
})

test('the classifier is run on each prompt: accuracy, expected against chosen, and what stays below the floor', () => {
  const rows = parseLabels(
    [
      line('sonnet', 'fix the typo in the README title'), // standard: sonnet
      line('haiku', 'rename the variable total to sum'), // standard: sonnet, a mistake
      line('opus', 'design the architecture of the new service'), // deep: opus
      line('haiku', 'zebra stripes'), // two words: not classified
      line('haiku', 'where is the config?'), // a short lookup: the default pick, below the floor
      line('opus', 'do it all #model=opus'), // a tagged prompt says nothing about the classifier
    ].join('\n'),
  )
  const result = evaluate(rows)
  expect([result.total, result.correct, result.tagged, result.belowFloor]).toEqual([5, 3, 1, 1])
  expect(result.table.haiku).toEqual({ haiku: 1, sonnet: 1, opus: 0, fable: 0, none: 1 })
  expect(result.table.sonnet).toEqual({ haiku: 0, sonnet: 1, opus: 0, fable: 0, none: 0 })
  expect(result.table.opus.opus).toBe(1)
  expect(formatReport(result)).toMatch(/Accuracy: 60% \(3 of 5\)/)
  // A router.json rule is part of the classifier.
  expect(evaluate(rows, { rules: [{ match: 'rename', model: 'haiku' }] }).correct).toBe(4)
})

const pick = (label: string, chosen: string, confidence: number, prompt = 'p') => ({ label, prompt, chosen, confidence })

test('a confidence floor is proposed only from 50 labelled prompts on', () => {
  // 30 right at 0.85, 19 wrong at 0.75: routing pays from 0.85 on.
  const picks = [...Array(30)].map(() => pick('opus', 'opus', 0.85)).concat([...Array(19)].map(() => pick('haiku', 'sonnet', 0.75)))
  expect(proposeFloor(picks)).toBe(null)
  expect(proposeFloor([...picks, pick('haiku', 'sonnet', 0.75)])).toEqual({ floor: 0.85, right: 30, wrong: 0 })
  // Nothing routed rightly more often than wrongly: no floor to propose.
  expect(proposeFloor([...Array(50)].map(() => pick('haiku', 'sonnet', 0.75)))).toEqual({ floor: null, right: 0, wrong: 0 })
  const few = evaluate([{ label: 'sonnet', prompt: 'fix the typo in the README title' }])
  expect([few.floor, /floor needs 50 labelled prompts, 1 so far/.test(formatReport(few))]).toEqual([null, true])
})

test('rules are proposed from a word that repeats in mistakes and never appears under another label', () => {
  const picks = [
    pick('haiku', 'sonnet', 0.75, 'changelog entry for the release'),
    pick('haiku', 'sonnet', 0.75, 'add a changelog line to the release'),
    pick('haiku', 'none', 0.55, 'changelog please for the release'),
    pick('sonnet', 'sonnet', 0.75, 'tag the release and push it'),
  ]
  // "release" repeats too, but a sonnet prompt has it.
  expect(suggestRules(picks)).toEqual([{ match: 'changelog', model: 'haiku', reason: '3 prompts labelled haiku were decided otherwise' }])
  expect(suggestRules(picks.slice(1))).toEqual([])
})
