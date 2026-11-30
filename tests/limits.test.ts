import { expect, mock, test } from 'claude-code/testing'

import { newestLimits, saveReading } from '../hooks/band/limits'
import { afterTurn } from '../hooks/band/live'

const MIN = 60000
const NOW = Date.UTC(2026, 10, 29, 12)
const reading = (at: number, percentUsed: number, resetsAt = NOW + 120 * MIN) => JSON.stringify({ at, limits: [{ kind: 'five_hour', percentUsed, resetsAt: new Date(resetsAt).toISOString() }] })

// A stand-in for `$`: the readings touch env.get, session.id, clock.now and fs.
const stand = (files: Map<string, string>) =>
  ({
    env: { get: async (name: string) => (name === 'XDG_CONFIG_HOME' ? '/cfg' : undefined) },
    session: { id: async () => 'abcdef12-3456' },
    clock: { now: async () => NOW },
    fs: {
      list: async (dir: string) => [...files.keys()].filter(f => f.startsWith(`${dir}/`)).map(f => ({ name: f.slice(dir.length + 1), kind: 'file' })),
      read: async (path: string) => {
        const text = files.get(path)
        if (text === undefined || text === 'unreadable') throw new Error('unreadable')
        return text
      },
      write: async (path: string, text: string) => void files.set(path, text),
    },
  }) as never

test('a reading goes to the file of its own session, with its time', async () => {
  const files = new Map<string, string>()
  await saveReading(stand(files), [{ kind: 'five_hour', percentUsed: 41 }], true)
  expect(JSON.parse(files.get('/cfg/ponytail/band/limits-abcdef12.json') ?? '')).toEqual({ at: NOW, limits: [{ kind: 'five_hour', percentUsed: 41 }] })
})

test('the newest reading of each limit wins, and a broken file is skipped', async () => {
  const files = new Map([
    ['/cfg/ponytail/band/limits-a.json', reading(NOW - 9 * MIN, 30)],
    ['/cfg/ponytail/band/limits-b.json', reading(NOW - 2 * MIN, 55)],
    ['/cfg/ponytail/band/limits-c.json', '{"at":'],
    ['/cfg/ponytail/band/limits-d.json', 'unreadable'],
    ['/cfg/ponytail/band/limits-e.json', '{"at":' + NOW + ',"limits":[{"kind":"five_hour","percentUsed":"most"}]}'],
    ['/cfg/ponytail/band/board.json', reading(NOW, 99)],
  ])
  const own = [{ kind: 'five_hour', percentUsed: 10 }, { kind: 'seven_day', percentUsed: 7 }]
  const found = await newestLimits(stand(files), own)
  expect(found.map(l => [l.kind, l.percentUsed, l.at])).toEqual([['five_hour', 55, NOW - 2 * MIN], ['seven_day', 7, undefined]])
  // A figure already on the band is not replaced by an older file.
  expect((await newestLimits(stand(files), [{ kind: 'five_hour', percentUsed: 60, at: NOW - MIN }]))[0]?.percentUsed).toBe(60)
})

const BAND = {
  plugin: 'unified-band',
  component: 'AbovePrompt',
  requestId: 'band',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 120, scroll: { offset: 0, bodyRows: 20 } },
  surface: 'desktop',
} as const

// The world under the mod: the readings on disk and a clock the test moves.
const world = (on: any) => {
  const files = new Map<string, string>()
  const seen = { lists: 0 }
  const disk = { isReadOnly: false }
  const session = { id: 'abcdef12-3456' }
  const clock = mock.clock(on, { now: NOW })
  on('env.get', (_: unknown, e: { name: string }) => ({ value: e.name === 'XDG_CONFIG_HOME' ? '/cfg' : undefined }))
  on('session.id', () => ({ value: session.id }))
  on('fs.list', () => {
    seen.lists += 1
    return { value: [...files.keys()].map(name => ({ name, kind: 'file', size: 1, mtimeMs: 0 })) }
  })
  on('fs.read', (_: unknown, e: { path: string }) => ({ value: files.get(e.path.split(/[\\/]/).pop() ?? '') ?? '' }))
  on('fs.write', (_: unknown, e: { path: string; text: string }) => {
    if (disk.isReadOnly) throw new Error('read only')
    files.set(e.path.split(/[\\/]/).pop() ?? '', e.text)
    return { value: undefined }
  })
  on('session.measure', (_: unknown, e: { changed: string[] }) => ({ changed: e.changed }))
  on('prompt.submit', (_: unknown, e: { text: string }) => ({ text: e.text }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('session.end', (_: unknown, e: { sessionId: string }) => ({ sessionId: e.sessionId }))
  on('session.attach', (_: unknown, e: { clientId: string }) => ({ clientId: e.clientId }))
  on('prompt.edit', (_: unknown, e: { text: string; cursor: number }) => ({ text: e.text, cursor: e.cursor }))
  return { files, clock, seen, disk, session }
}

const START = { cwd: '/p', surface: 'desktop', isInteractive: true } as const
const END = (reason: 'clear' | 'resume' | 'other') => ({ reason, sessionId: 'abcdef12-3456', resume: { id: 'abcdef12-3456' } }) as never

test('an idle band rereads the readings on a timer, shows their age and a window that reset', async ($, on) => {
  const { files, clock } = world(on)
  await $.session.start(START)
  const ui = await $.ui.mount(BAND)
  expect(await ui.find({ type: 'Text', text: /^55%$/ })).toBeUndefined()

  files.set('limits-b.json', reading(NOW, 55, NOW + 10 * MIN))
  await clock.advance(15000)
  expect(await ui.find({ type: 'Text', text: /^55%$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Resets In 0h 10m · 0m Ago/ })).toBeDefined()

  // No new reading: the age still moves, and past its reset the old percentage goes.
  await clock.advance(5 * MIN)
  expect(await ui.find({ type: 'Text', text: /· 5m Ago/ })).toBeDefined()
  await clock.advance(6 * MIN)
  expect(await ui.find({ type: 'Text', text: /^Reset$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^55%$/ })).toBeUndefined()
  await ui.unmount()
})

test('entering the session and typing refresh at once, typing at most once in five seconds', async ($, on) => {
  const { files, clock } = world(on)
  const ui = await $.ui.mount(BAND)
  files.set('limits-b.json', reading(NOW, 20))
  await $.session.attach({ surface: 'desktop', clientId: 'desktop:default' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /^20%$/ })).toBeDefined()

  const type = () => $.prompt.edit({ origin: { kind: 'composer' }, text: '', cursor: 0, start: 0, end: 0, inputText: 'a' })
  files.set('limits-b.json', reading(NOW + 1, 21))
  await type()
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /^21%$/ })).toBeDefined()

  files.set('limits-b.json', reading(NOW + 2, 22))
  await type()
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /^21%$/ })).toBeDefined()
  await clock.advance(5000)
  await type()
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /^22%$/ })).toBeDefined()
  await ui.unmount()
})

test('one timer runs: /clear and /resume keep it, the end of the session stops it', async ($, on) => {
  const { clock, seen } = world(on)
  await $.session.start(START)
  await $.session.start(START)
  await clock.settle()
  const before = seen.lists
  await clock.advance(15000)
  expect(seen.lists - before).toBe(1)

  await $.session.end(END('clear'))
  await clock.advance(15000)
  expect(seen.lists - before).toBe(2)
  await $.session.end(END('resume'))
  await clock.advance(15000)
  expect(seen.lists - before).toBe(3)

  await $.session.end(END('other'))
  await clock.advance(60000)
  expect(seen.lists - before).toBe(3)
})

const WEEK = { kind: 'seven_day', percentUsed: 40, resetsAt: new Date(NOW + 4000 * MIN).toISOString() }
const FIVE = { kind: 'five_hour', percentUsed: 12, resetsAt: new Date(NOW + 90 * MIN).toISOString() }
const measured = (rateLimits: readonly (typeof FIVE)[], changed: string[], usd = 1) => ({ context: { percent: 10 }, rateLimits, changed, cost: { usd } }) as never

test('a measurement counts as news only when it was paid for or a figure changed', async ($, on) => {
  const { files, clock } = world(on)
  const ui = await $.ui.mount(BAND)
  const savedAt = () => JSON.parse(files.get('limits-abcdef12.json') ?? '{}').at

  await $.session.measure(measured([FIVE, WEEK], ['rateLimits', 'cost']))
  expect(savedAt()).toBe(NOW)
  expect(await ui.find({ type: 'Text', text: /^12%$/ })).toBeDefined()

  await clock.advance(MIN)
  // The engine dropped an expired window, then a compaction moved the context: nothing new was heard about the limits.
  await $.session.measure(measured([WEEK], ['rateLimits']))
  await $.session.measure(measured([WEEK], ['context']))
  expect(savedAt()).toBe(NOW)

  await $.session.measure(measured([WEEK], ['cost'], 2))
  expect(savedAt()).toBe(NOW + MIN)
  await clock.advance(MIN)
  await $.session.measure(measured([{ ...WEEK, percentUsed: 41 }], ['rateLimits'], 2))
  expect(savedAt()).toBe(NOW + 2 * MIN)
  await ui.unmount()
})

test('a fresh measurement beats an older file even when it cannot be saved', async ($, on) => {
  const { files, disk } = world(on)
  disk.isReadOnly = true
  files.set('limits-b.json', reading(NOW - 30 * MIN, 30))
  const ui = await $.ui.mount(BAND)
  await $.session.measure(measured([FIVE], ['cost']))
  expect(await ui.find({ type: 'Text', text: /^12%$/ })).toBeDefined()
  await ui.unmount()
})

test('sending a prompt refreshes at once', async ($, on) => {
  const { files, clock } = world(on)
  const ui = await $.ui.mount(BAND)
  files.set('limits-b.json', reading(NOW, 33))
  await $.prompt.submit({ text: '/help', origin: { kind: 'composer' } } as never)
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /^33%$/ })).toBeDefined()
  await ui.unmount()
})

// A stand-in for `$` with its own state, for the turn's journal line.
const turnStand = (files: Map<string, string>, own: readonly object[]) => {
  const state = new Map<string, unknown>()
  const $ = {
    ...(stand(files) as object),
    state: {
      get: async (ref: { key: string }) => ({ value: state.get(ref.key), version: 1 }),
      set: async (ref: { key: string }, value: unknown) => {
        state.set(ref.key, value)
        return { isSet: true, version: 2 }
      },
    },
    session: { id: async () => 'abcdef12-3456', usage: async () => ({ startedAt: 0, context: { percent: 5 }, rateLimits: own }), repo: async () => null, cwd: async () => '/p', turns: async () => 1 },
    process: { run: async () => ({ exitCode: 1, stdout: '' }) },
  } as any
  $.fs.exists = async (path: string) => files.has(path)
  return { $, state }
}
const TASK = { session: 'abcdef12-3456', spent: 0, turns: 1, level: 'off', model: '', tests: { state: 'none' }, reused: [], created: [], openCallers: [] } as never

test('the journal keeps the limits of its own session while the band shows the newest', async () => {
  for (const [own, five] of [[[FIVE], 12], [[], undefined]] as const) {
    const files = new Map([['/cfg/ponytail/band/limits-b.json', reading(NOW, 90)]])
    const { $, state } = turnStand(files, own)
    await afterTurn($, { durationMs: 1, text: '' } as never, {}, TASK)
    const journal = [...files].find(([name]) => name.includes('/events-'))?.[1] ?? ''
    expect(JSON.parse(journal.trim().split('\n').pop() ?? '{}').five).toBe(five)
    expect((state.get('live') as { limits: { percentUsed: number }[] }).limits[0]?.percentUsed).toBe(90)
  }
})

test('figures another session file already holds are not news until a response is paid for', async ($, on) => {
  const { files } = world(on)
  // After /clear the session has a new id and no file, while the engine still holds the old figures.
  files.set('limits-before.json', JSON.stringify({ at: NOW - 60 * MIN, limits: [WEEK] }))
  const ui = await $.ui.mount(BAND)
  await $.session.measure(measured([WEEK], ['context', 'rateLimits', 'cost'], 3))
  expect(files.has('limits-abcdef12.json')).toBe(false)
  expect(await ui.find({ type: 'Text', text: /· 1\.0h Ago/ })).toBeDefined()

  await $.session.measure(measured([WEEK], ['cost'], 4))
  expect(await ui.find({ type: 'Text', text: /· 0m Ago/ })).toBeDefined()
  await ui.unmount()
})

test('after /resume the old figures of the other session are not dated as new', async ($, on) => {
  const { files, session } = world(on)
  files.set('limits-before.json', JSON.stringify({ at: NOW - 60 * MIN, limits: [WEEK] }))
  const ui = await $.ui.mount(BAND)
  await $.session.measure(measured([WEEK], ['cost'], 1))
  // The resumed session has spent more, but nothing was paid for since the switch.
  session.id = 'fedcba98-7654'
  await $.session.measure(measured([WEEK], ['cost'], 9))
  expect(files.has('limits-fedcba98.json')).toBe(false)
  await $.session.measure(measured([WEEK], ['cost'], 10))
  expect(files.has('limits-fedcba98.json')).toBe(true)
  await ui.unmount()
})

test('a countdown never reads 60 minutes', async ($, on) => {
  const { files, clock } = world(on)
  await $.session.start(START)
  const ui = await $.ui.mount(BAND)
  // At the first tick 119 minutes and 55 seconds are left.
  files.set('limits-b.json', reading(NOW, 55, NOW + 120 * MIN + 10000))
  await clock.advance(15000)
  expect(await ui.find({ type: 'Text', text: /Resets In 2h 0m/ })).toBeDefined()
  await ui.unmount()
})
