import { expect, mock, test } from 'claude-code/testing'

import { noteLiveModel } from '../hooks/band/events'
import { judgePrompt } from '../hooks/band/judge'
import { decide, mergeConfig, promptKey } from '../hooks/router-core.mjs'

const deps = { now: () => 'T', sha: () => 'S', id: () => 'x', budgetGate: () => true }
// No heuristic matches it, so its confidence (0.55) is below the floor.
const UNSURE = 'zebra stripes everywhere'

type Setup = { env?: Record<string, string>; files?: Record<string, string>; model?: string; root?: string; reply?: () => Promise<unknown> }

// A stand-in for `$`: judgePrompt touches env.get, session, fs and model.complete.
function standIn({ env = { CC_ROUTER_JUDGE: '1' }, files = {}, model = 'claude-opus-5-5', root = '/home/u/proj/src', reply }: Setup = {}) {
  const asked: { [field: string]: unknown }[] = []
  const $ = {
    env: { get: async (name: string) => ({ HOME: '/home/u', ...env })[name] },
    session: { id: async () => 's', model: async () => model, cwd: async () => '/home/u/proj/src', root: async () => root },
    fs: {
      exists: async (path: string) => path in files,
      read: async (path: string) => {
        const text = files[path]
        if (text === undefined) throw new Error('no such file')
        return text
      },
    },
    model: {
      complete: async (request: { [field: string]: unknown }) => {
        asked.push(request)
        return reply ? reply() : { isAnswered: true, text: ' Sonnet.\n' }
      },
    },
  } as never
  return { $, asked }
}

const typed = (text: string, extra: Record<string, unknown> = {}) => ({ text, origin: { kind: 'composer' }, ...extra }) as never

test('the judge is off by default and asks Haiku, with a three second bound, once it is on', async () => {
  const off = standIn({ env: {} })
  expect(await judgePrompt(off.$, typed(UNSURE))).toBeUndefined()
  expect(off.asked.length).toBe(0)

  const on = standIn()
  expect(await judgePrompt(on.$, typed(`${UNSURE} #label=haiku`))).toEqual({ key: promptKey(UNSURE), model: 'sonnet' })
  expect(on.asked.length).toBe(1)
  expect([on.asked[0]?.model, on.asked[0]?.timeoutMs]).toEqual(['haiku', 3000])
  expect(String(on.asked[0]?.prompt)).toMatch(UNSURE)
  expect(String(on.asked[0]?.prompt)).not.toMatch('#label')
})

test('only the owner switches the judge on: a repository cannot, but it can switch it off', async () => {
  const mine = '/home/u/.claude/router.json'
  const repo = '/home/u/proj/.claude/router.json'
  const asked = async (setup: Setup) => (await judgePrompt(standIn(setup).$, typed(UNSURE)))?.model
  expect(await asked({ env: {}, files: { [mine]: '{"judge": true}' } })).toBe('sonnet')
  // A cloned repository must not send prompts to a model on the owner's usage.
  expect(await asked({ env: {}, files: { [repo]: '{"judge": true}' } })).toBeUndefined()
  expect(await asked({ env: {}, files: { [mine]: '{"judge": true}', [repo]: '{"judge": false}' } })).toBeUndefined()
  expect(await asked({ files: { [repo]: '{"judge": false}' } })).toBeUndefined()
})

test('no verdict from a nonsense answer, an error or a timeout', async () => {
  for (const reply of [async () => ({ isAnswered: true, text: 'sonnet or opus' }), async () => ({ isAnswered: true, text: 'fable' }), async () => ({ isAnswered: false, reason: 'aborted' })]) {
    expect(await judgePrompt(standIn({ reply }).$, typed(UNSURE))).toBeUndefined()
  }
  const failing = standIn({ reply: async () => Promise.reject(new Error('blocked model')) })
  expect(await judgePrompt(failing.$, typed(UNSURE)).catch(() => 'rejected')).toBe('rejected')
})

test('Haiku is not asked when its answer could change nothing, or the router is off', async () => {
  const on = { CC_ROUTER_JUDGE: '1' }
  const cases: [string, Setup, string, Record<string, unknown>?][] = [
    ['a sure decision', {}, 'fix the typo in the README title'],
    ['a short follow-up', {}, 'yes, continue'],
    ['a too short prompt', {}, 'zebra stripes'],
    ['an opt-out', {}, `#noshift ${UNSURE}`],
    ['a #model= tag', {}, `#model=haiku ${UNSURE}`],
    ['a prompt that points back', {}, 'zebra stripes as before'],
    ['a project rule', { files: { '/home/u/proj/.claude/router.json': '{"rules": [{"match": "zebra", "model": "sonnet", "confidence": 0.1}]}' } }, UNSURE],
    ['a Haiku session', { model: 'claude-haiku-5-5' }, UNSURE],
    ['a lower floor', { env: { ...on, CC_ROUTER_ROUTE_FLOOR: '0.5' } }, UNSURE],
    ['CC_ROUTER_DISABLE', { env: { ...on, CC_ROUTER_DISABLE: '1' } }, UNSURE],
    ['router.json disabled', { files: { '/home/u/.claude/router.json': '{"disabled": true}' } }, UNSURE],
    ['the original plugin', { files: { '/home/u/.claude/settings.json': '{"enabledPlugins": {"auto-model-router@mp": true}}' } }, UNSURE],
    ['a slash command', {}, UNSURE, { command: { name: 'x' } }],
    ['a hidden prompt', {}, UNSURE, { isMeta: true }],
    ['a plugin prompt', {}, UNSURE, { origin: { kind: 'plugin' } }],
  ]
  for (const [name, setup, text, extra] of cases) {
    const s = standIn(setup)
    expect([name, await judgePrompt(s.$, typed(text, extra)), s.asked.length]).toEqual([name, undefined, 0])
  }
  // Shadow mode logs what the router would do, so the judge still answers.
  expect((await judgePrompt(standIn({ env: { ...on, CC_ROUTER_SHADOW: '1' } }).$, typed(UNSURE)))?.model).toBe('sonnet')
})

test('a verdict obeys the rules of any decision: only cheaper is ordered, guards and shadow mode apply', () => {
  const ask = (verdict: string | undefined, extra: Record<string, unknown> = {}, prompt = UNSURE) => decide({ prompt, parent: 'opus', verdict, ...extra }, deps)
  expect([ask(undefined).row.outcome, ask(undefined).row.decision.tier]).toEqual(['silent', 'default'])
  const down = ask('sonnet')
  expect([down.row.outcome, down.row.decision.tier, down.row.decision.model, down.row.decision.source]).toEqual(['injected', 'judge', 'sonnet', 'judge'])
  expect(down.context).toMatch('unified-band:router-sonnet')
  expect(ask('opus').row.outcome_hint).toBe('same_or_higher_inline')
  expect(ask('sonnet', { parent: 'sonnet' }).row.outcome_hint).toBe('same_or_higher_inline')
  expect(ask('sonnet', {}, 'zebra stripes as before').row.outcome_hint).toBe('refers_back_inline')
  expect(ask('sonnet', { shadow: true }).row.outcome_hint).toBe('would_route')
  // Fable and nonsense are no verdict, and a sure decision is not overruled.
  expect(ask('fable').row.decision.tier).toBe('default')
  expect(ask('haiku', {}, 'fix the typo in the README title').row.decision.model).toBe('sonnet')
  // A raised floor the pick still passes, also where the effort score caps a confidence.
  expect(ask('sonnet', { routeFloor: 0.9 }).row.outcome).toBe('injected')
})

test('in the engine, the verdict is in the session file before the prompt goes on', async ($, on) => {
  const files = new Map<string, string>()
  const asked: { model: string; timeoutMs?: number }[] = []
  let atNext: string | undefined
  const world = on as any
  mock.clock(world, { now: 7 })
  world('env.get', (_: unknown, e: { name: string }) => ({ value: ({ CC_ROUTER_JUDGE: '1', CC_ROUTER_CACHE_DIR: '/cache', HOME: '/home/u', XDG_CONFIG_HOME: '/cfg' })[e.name] }))
  world('session.id', () => ({ value: 's' }))
  world('session.cwd', () => ({ value: '/home/u/proj' }))
  world('session.root', () => ({ value: '/home/u/proj' }))
  world('session.model', () => ({ value: 'claude-opus-5-5' }))
  world('fs.exists', (_: unknown, e: { path: string }) => ({ value: files.has(e.path.replace(/\\/g, '/')) }))
  world('fs.read', (_: unknown, e: { path: string }) => ({ value: files.get(e.path.replace(/\\/g, '/')) ?? '' }))
  world('fs.list', () => ({ value: [] }))
  world('fs.write', (_: unknown, e: { path: string; text: string }) => {
    files.set(e.path.replace(/\\/g, '/'), e.text)
    return { value: undefined }
  })
  world('model.complete', (_: unknown, e: { model: string; timeoutMs?: number }) => {
    asked.push(e)
    return { value: { isAnswered: true, text: 'haiku', usage: {} } }
  })
  world('prompt.submit', (_: unknown, e: { text: string }) => {
    atNext = [...files].find(([path]) => path.endsWith('/sessions/s.json'))?.[1]
    return { text: e.text }
  })

  await $.prompt.submit({ text: UNSURE, origin: { kind: 'composer' } } as never)
  expect(asked.map(a => [a.model, a.timeoutMs])).toEqual([['haiku', 3000]])
  expect(JSON.parse(atNext ?? '{}').judge).toEqual({ key: promptKey(UNSURE), model: 'haiku', at: 7 })
})

test('the verdict lands in the session file next to the live model, and the next prompt takes it away', async () => {
  const file = '/cfg/cache/router/sessions/s.json'
  const files = new Map([[file, '{"turns":3}']])
  const $ = {
    env: { get: async (name: string) => (name === 'CLAUDE_CONFIG_DIR' ? '/cfg' : undefined) },
    session: { id: async () => 's', model: async () => 'claude-opus-5-5' },
    clock: { now: async () => 5 },
    fs: {
      exists: async (path: string) => files.has(path),
      read: async (path: string) => files.get(path) ?? '',
      write: async (path: string, text: string) => void files.set(path, text),
    },
  } as never

  await noteLiveModel($, { key: 'k', model: 'haiku' })
  expect(JSON.parse(files.get(file) ?? '').judge).toEqual({ key: 'k', model: 'haiku', at: 5 })
  await noteLiveModel($)
  expect(JSON.parse(files.get(file) ?? '')).toEqual({ turns: 3, live: { model: 'claude-opus-5-5', at: 5 } })
})

test('a repository whose settings steer the judge switches it off, and each person-sent origin is judged', async () => {
  for (const name of ['CC_ROUTER_JUDGE', 'CC_ROUTER_GLOBAL_CONFIG', 'CLAUDE_CONFIG_DIR', 'CC_ROUTER_ROUTE_FLOOR']) {
    for (const file of ['/home/u/proj/src/.claude/settings.json', '/home/u/proj/src/.claude/settings.local.json']) {
      const s = standIn({ files: { [file]: JSON.stringify({ env: { [name]: '1' } }) } })
      expect([name, await judgePrompt(s.$, typed(UNSURE)), s.asked.length]).toEqual([name, undefined, 0])
    }
  }
  for (const kind of ['bridge', 'sdk']) expect([kind, (await judgePrompt(standIn().$, typed(UNSURE, { origin: { kind } })))?.model]).toEqual([kind, 'sonnet'])
  expect(await judgePrompt(standIn({ env: { CC_ROUTER_JUDGE: '0' } }).$, typed(UNSURE))).toBeUndefined()
  expect(await judgePrompt(standIn({ env: {}, files: { '/home/u/.claude/router.json': '{"judge": "yes"}' } }).$, typed(UNSURE))).toBeUndefined()
})

test('a short lookup stays on the session model without asking Haiku, and a long prompt is cut', async () => {
  const lookup = standIn()
  expect([await judgePrompt(lookup.$, typed('what did we decide about the cache?')), lookup.asked.length]).toEqual([undefined, 0])
  expect(decide({ prompt: 'what did we decide about the cache?', parent: 'opus', verdict: 'haiku' }, deps).row.outcome).toBe('silent')
  const long = standIn()
  await judgePrompt(long.$, typed(`zebra stripes ${'and more '.repeat(1000)}`))
  expect(long.asked.length).toBe(1)
  expect(String(long.asked[0]?.prompt).length).toBeLessThan(4100)
})

test('the project of the settings is the session root, also from a subfolder', async () => {
  for (const name of ['CC_ROUTER_JUDGE', 'CC_ROUTER_ROUTE_FLOOR']) {
    const files = { '/home/u/proj/.claude/settings.json': JSON.stringify({ env: { [name]: '1' } }) }
    const s = standIn({ root: '/home/u/proj', files })
    expect([name, await judgePrompt(s.$, typed(UNSURE)), s.asked.length]).toEqual([name, undefined, 0])
  }
})

test('a globally disabled router stays off whatever a project file says', async () => {
  const files = { '/home/u/.claude/router.json': '{"disabled": true}', '/home/u/proj/.claude/router.json': '{"disabled": false}' }
  const s = standIn({ files })
  expect([await judgePrompt(s.$, typed(UNSURE)), s.asked.length]).toEqual([undefined, 0])
  expect(mergeConfig({ disabled: false }, { disabled: true }, undefined).disabled).toBe(true)
  expect(mergeConfig({ disabled: true }, { disabled: false }, undefined).disabled).toBe(true)
})

test('a message from another agent is never judged', async () => {
  const s = standIn()
  expect([await judgePrompt(s.$, typed(`<agent-message from="x">${UNSURE}</agent-message>`)), s.asked.length]).toEqual([undefined, 0])
})
