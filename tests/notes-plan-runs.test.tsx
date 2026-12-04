import { expect, mock, test } from 'claude-code/testing'

import { boardHtml } from '../hooks/band/board'
import { dayRows, runStats } from '../hooks/band/board-stats'
import { boardExtra } from '../hooks/band/events'
import { afterAgent, afterPrompt, afterTurn, aroundOwnReview, noteReport, noteReview, refresh } from '../hooks/band/live'

const task = (key: string, project: string, cost: number, name: string, started = '2026-11-20 10:00') => ({ key, project, cost, name, started })

test('a day lists its three largest sessions, with the note before the title', () => {
  const tasks = [task('a-1', 'Atlas', 1, 'Fix the dialog'), task('b-1', 'Home', 9, 'readme'), task('c-1', 'Home', 5, 'second'), task('d-1', 'Home', 2, ''), task('e-1', 'Home', 50, 'other day', '2026-11-21 10:00')]
  const day = dayRows(tasks, '2026-11-20', (t: { cost: number }) => t.cost, { 'b-1': 'Portfolio polishing' })
  expect(day.rows.map(r => [r.project, r.value, r.text])).toEqual([['Home', 9, 'Portfolio polishing'], ['Home', 5, 'second'], ['Home', 2, '']])
  expect(day.more).toBe(1)
  expect(dayRows(tasks, '2026-11-01', (t: { cost: number }) => t.cost, undefined)).toEqual({ rows: [], more: 0 })
})

test('notes.json reaches the page, and a broken one costs nothing', async () => {
  const read = async (notes: string | undefined) => {
    const $ = {
      env: { get: async (name: string) => ({ XDG_CONFIG_HOME: '/cfg', HOME: '/home' })[name] },
      fs: {
        list: async () => [],
        read: async (path: string) => {
          if (path === '/cfg/ponytail/band/notes.json' && notes !== undefined) return notes
          throw new Error('missing')
        },
      },
    } as never
    return (await boardExtra($)).notes
  }
  expect(await read('{"a-1": "Portfolio polishing", "b-1": 7}')).toEqual({ 'a-1': 'Portfolio polishing' })
  for (const broken of ['{"a-1":', '[1]', 'null', undefined]) expect(await read(broken)).toEqual({})
})

test('the page carries the notes for the chart and no export does', () => {
  const html = boardHtml([], 1, { events: [], audit: [], config: {}, notes: { 'a-1': 'Portfolio polishing' } })
  expect(html.includes('"a-1":"Portfolio polishing"')).toBe(true)
  expect(html.includes('dayRows(cur, keys[i], M.pick, D.notes)')).toBe(true)
  // Raw data is built field by field; the notes are read in one place only.
  expect(html.split('D.notes').length - 1).toBe(1)
  expect(/[^A-Za-z]D\[/.test(html)).toBe(false)
  // The hover says how many more there were, is cleared with the chart and never prints.
  for (const part of ["'+' + day.more + ' more'", 'box.onmousemove = box.onmouseleave = null', '.tip{display:none!important}', "delete e.agent", "'Runs by ' + n[1]"]) expect([part, html.includes(part)]).toEqual([part, true])
})

const BAND = {
  plugin: 'unified-band',
  component: 'AbovePrompt',
  requestId: 'band',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 120, scroll: { offset: 0, bodyRows: 20 } },
  surface: 'desktop',
} as const
const PANE = { plugin: 'unified-band', component: 'Pane', requestId: 'plan', props: { title: 'Plan', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} }, surface: 'desktop' } as const

const planWorld = (on: any, plan: string) => {
  const opened: { id: string }[] = []
  mock.clock(on, { now: 1 })
  on('session.repo', () => ({ value: { root: '/p' } }))
  on('session.cwd', () => ({ value: '/p' }))
  on('fs.read', (_: unknown, e: { path: string }) => ({ value: e.path.replace(/\\/g, '/').endsWith('/p/PLAN.md') ? plan : '' }))
  on('ui.open', (_: unknown, e: { id: string }) => {
    opened.push(e)
    return { value: { isPlaced: true } }
  })
  return opened
}
const seeded = (on: any, tasks: unknown) => on('state.get', (_: unknown, e: { key: string }) => ({ value: { value: e.key === 'live' ? { branch: 'main', root: '/p', limits: [], tasks, prompts: 0, compactions: 0 } : undefined, version: 1 } }))

test('the Plan button reads the file and opens the pane', async ($, on) => {
  const opened = planWorld(on, '# Plan\r\n- [x] one\r\n- [ ] two\r\n')
  seeded(on, { done: 1, total: 2 })
  const written = new Map<string, unknown>()
  on('state.set', (_, e) => {
    written.set(e.key, e.value)
    return { value: { isSet: true, version: 2 } }
  })
  const ui = await $.ui.mount(BAND)
  await ui.press({ type: 'Button', key: 'plan' })
  expect(String(written.get('plan'))).toMatch('- [x] one')
  expect(opened.map(e => e.id)).toEqual(['plan'])
  await ui.unmount()
})

test('no plan file, no Plan button', async ($, on) => {
  planWorld(on, '')
  seeded(on, null)
  const ui = await $.ui.mount(BAND)
  expect(await ui.find({ type: 'Button', key: 'plan' })).toBeUndefined()
  await ui.unmount()
})

test('the pane draws the plan without carriage returns, and cuts a very long one', async ($, on) => {
  let plan = ''
  on('state.get', (_: unknown, e: { key: string }) => ({ value: { value: e.key === 'plan' ? plan : undefined, version: 1 } }))
  for (const [text, expected] of [['# Plan\r\n\u0007- [ ]\u0085 two\u009b\r\n', '# Plan\n- [ ] two\n'], [`start\n${'x'.repeat(95000)}`, 'The rest is in the file.']] as const) {
    plan = text
    const ui = await $.ui.mount(PANE)
    const drawn = String((await ui.find({ type: 'Markdown' }))?.props.text)
    expect(drawn).toMatch(expected)
    expect(drawn.length).toBeLessThan(95000)
    await ui.unmount()
  }
})

// A stand-in for `$` with its own state, for the turn's journal lines.
const journalStand = () => {
  const files = new Map<string, string>()
  const state = new Map<string, unknown>()
  const $ = {
    env: { get: async (name: string) => (name === 'XDG_CONFIG_HOME' ? '/cfg' : undefined) },
    clock: { now: async () => Date.UTC(2026, 10, 30) },
    state: {
      get: async (ref: { key: string }) => ({ value: state.get(ref.key), version: 1 }),
      set: async (ref: { key: string }, value: unknown) => {
        state.set(ref.key, value)
        return { isSet: true, version: 2 }
      },
    },
    session: { id: async () => 'abcdef12', usage: async () => ({ startedAt: 0, context: { percent: 5 }, rateLimits: [] }), repo: async () => null, cwd: async () => '/p', turns: async () => 1 },
    process: { run: async () => ({ exitCode: 1, stdout: '' }) },
    fs: {
      list: async () => [],
      exists: async (path: string) => files.has(path),
      read: async (path: string) => {
        const text = files.get(path)
        if (text === undefined) throw new Error('missing')
        return text
      },
      write: async (path: string, text: string) => void files.set(path, text),
    },
  } as never
  const runs = () => [...files.values()].join('').split('\n').filter(l => l !== '').map(l => JSON.parse(l)).filter(l => l.t === 'run').map(l => [l.kind, l.source, l.findings, l.high, l.agent])
  return { $, runs }
}
const TASK = { session: 'abcdef12', spent: 0, turns: 1, level: 'off', model: '', tests: { state: 'none' }, reused: [], created: [], openCallers: [] } as never
const turn = ($: never, text = '') => afterTurn($, { durationMs: 1, text } as never, {}, TASK)

test('every review is journaled with its source, and findings come from the report', async () => {
  const { $, runs } = journalStand()
  noteReview('code-review')
  noteReport([{ severity: 'important' }, { severity: 'nit' }, { severity: 'important' }])
  await turn($)
  // Re-reported after fixes: not a second count.
  noteReport([{ severity: 'important', outcome: 'fixed' }])
  await turn($)
  await afterPrompt($, { text: '/security-review' })
  await turn($)
  noteReview('unified-band:ponytail-audit')
  await turn($, 'done\nPONYTAIL_RESULT kind=audit findings=4 high=1')
  noteReview('commit')
  await afterPrompt($, { text: 'please review this' })
  await turn($)
  await afterPrompt($, { text: '/unified-band:ponytail-review' })
  await turn($)
  expect(runs()).toEqual([
    ['review', 'code-review', 3, 2, undefined],
    ['review', 'security-review', undefined, undefined, undefined],
    ['audit', 'ponytail', 4, 1, undefined],
    ['review', 'ponytail', undefined, undefined, undefined],
  ])
})

test('an agent counts as a run when its type names a review or an audit', async () => {
  const { $, runs } = journalStand()
  await Promise.all(['agent-skills:code-reviewer', 'agent-skills:security-auditor', 'general-purpose', 'unified-band:router-sonnet', 'preview-runner'].map(type => afterAgent($, type, 10)))
  expect(runs()).toEqual([
    ['review', 'agent', undefined, undefined, 'agent-skills:code-reviewer'],
    ['audit', 'agent', undefined, undefined, 'agent-skills:security-auditor'],
  ])
})

test('the page counts runs by source, and an agent run does not count towards the average cost', () => {
  const ts = Date.UTC(2026, 10, 30)
  const turnRow = (at: number, cost: number) => ({ t: 'turn', ts: at, session: 's', cost })
  const stats = runStats([turnRow(ts - 10, 1), turnRow(ts - 5, 2), turnRow(ts, 6), { t: 'run', ts, session: 's', kind: 'review' }, { t: 'run', ts, session: 's', kind: 'review', source: 'code-review' }, { t: 'run', ts: ts - 5, session: 's', kind: 'audit', source: 'agent' }], ts)
  expect(stats.sources).toEqual({ ponytail: 1, 'code-review': 1, 'security-review': 0, agent: 1 })
  expect(stats.avgCost).toBe(4)
  // A typed /code-review has no turn of its own: the turn before it is not its cost.
  expect(runStats([turnRow(ts - 20, 1), turnRow(ts - 10, 9), { t: 'run', ts, session: 's', kind: 'review', source: 'code-review' }], ts).avgCost).toBeNull()
  expect(boardHtml([], 1).includes('By source')).toBe(true)
})

test('a name that only starts like a command or a report without severities invents nothing', async () => {
  const { $, runs } = journalStand()
  for (const prompt of ['@code-review.md summarise this', '/security-review.md summarise']) await afterPrompt($, { text: prompt })
  await turn($)
  // A typed /code-review is the command hook's alone: seen as a prompt too, it must not count again on the next turn.
  await afterPrompt($, { text: '/code-review high' })
  await turn($)
  expect(runs()).toEqual([])
})

test('a report with no command counts once, without a must-fix figure it was not given', async () => {
  const { $, runs } = journalStand()
  noteReport([{ severity: 'nit' }], true)
  await turn($)
  noteReport([{}, {}])
  await turn($)
  await turn($)
  expect(runs()).toEqual([['review', 'code-review', 2, undefined, undefined]])
})

test('a turn rereads the plan for the pane', async () => {
  const { $ } = journalStand()
  const state = new Map<string, unknown>()
  const stand = {
    ...($ as object),
    state: { get: async (ref: { key: string }) => ({ value: state.get(ref.key), version: 1 }), set: async (ref: { key: string }, value: unknown) => (state.set(ref.key, value), { isSet: true, version: 2 }) },
    fs: { list: async () => [], exists: async () => false, read: async (path: string) => (path.endsWith('PLAN.md') ? '- [ ] one' : ''), write: async () => {} },
  } as never
  await refresh(stand, {})
  expect(state.get('plan')).toBe('- [ ] one')
})

// The world under the mod for the hooks themselves: a journal on disk and an engine that answers calls.
const hookWorld = (on: any, answer: (e: any) => object = () => ({ result: {} })) => {
  const files = new Map<string, string>()
  mock.clock(on, { now: Date.UTC(2026, 10, 30) })
  on('env.get', (_: unknown, e: { name: string }) => ({ value: e.name === 'XDG_CONFIG_HOME' ? '/cfg' : undefined }))
  on('session.id', () => ({ value: 'abcdef12' }))
  on('fs.exists', (_: unknown, e: { path: string }) => ({ value: files.has(e.path) }))
  on('fs.read', (_: unknown, e: { path: string }) => ({ value: files.get(e.path) ?? '' }))
  on('fs.write', (_: unknown, e: { path: string; text: string }) => (files.set(e.path, e.text), { value: undefined }))
  on('tool.call', (_: unknown, e: unknown) => answer(e))
  const lines = () => [...files.values()].join('').split('\n').filter(l => l !== '').map(l => JSON.parse(l))
  return Object.assign(() => lines().filter(l => l.t === 'run').map(l => [l.source, l.findings, l.high, l.agent]), { lines })
}

test('through the hooks: an agent that ran counts, a refused or unknown one does not', async ($, on) => {
  const runs = hookWorld(on, e => (e.subagent_type === 'x-reviewer' ? { result: {} } : e.subagent_type === 'gone-reviewer' ? { result: {}, isError: true } : { deny: 'no' }))
  for (const subagent_type of ['x-reviewer', 'gone-reviewer', 'denied-reviewer']) await $.tool.call({ tool: 'Agent', subagent_type, description: 'd', prompt: 'p' } as never)
  expect(runs()).toEqual([['agent', undefined, undefined, 'x-reviewer']])
})

test('through the hooks: a typed /code-review is one run with its findings, and an agent report adds none', async ($, on) => {
  const runs = hookWorld(on)
  on('command.run', async () => {
    // The forked review reports from inside its own agent.
    await $.tool.call({ tool: 'ReportFindings', findings: [{ severity: 'important' }, { severity: 'nit' }], agentId: 'fork' } as never)
    return { text: 'done' }
  })
  await $.command.run({ command: 'code-review', args: 'high', origin: { kind: 'composer' } } as never)
  // A reviewer agent's own report, outside any command, is that agent's business.
  await $.tool.call({ tool: 'ReportFindings', findings: [{ severity: 'nit' }], agentId: 'other' } as never)
  expect(runs()).toEqual([['code-review', 2, 1, undefined]])
})

test('through the hooks: a review Claude starts itself is taken from the main loop only', async ($, on) => {
  const runs = hookWorld(on)
  on('turn.complete', (_: unknown, e: unknown) => e as never)
  await $.tool.call({ tool: 'Skill', skill: 'security-review', agentId: 'sub' } as never)
  expect(runs()).toEqual([])
})

test('a review that fails to start keeps no findings, and later agent reports are ignored again', async () => {
  const { $, runs } = journalStand()
  await aroundOwnReview(async () => {
    noteReport([{ severity: 'nit' }], true)
    return { isError: true }
  })
  noteReport([{ severity: 'nit' }], true)
  await turn($)
  expect(runs()).toEqual([])
})

test('through the hooks: a code-review Claude starts keeps the findings its forked agent reports', async ($, on) => {
  const runs = hookWorld(on, async e => {
    if (e.tool === 'Skill') await $.tool.call({ tool: 'ReportFindings', findings: [{ severity: 'important' }], agentId: 'fork' } as never)
    return { result: {} }
  })
  on('session.usage', () => ({ value: { startedAt: 0, context: { percent: 1 }, rateLimits: [] } }))
  on('session.turns', () => ({ value: 1 }))
  on('session.repo', () => ({ value: null }))
  on('session.cwd', () => ({ value: '/p' }))
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }))
  on('fs.list', () => ({ value: [] }))
  on('turn.complete', (_, e) => ({ text: e.text }) as never)
  on('skill.prompt', (_, e) => e as never)
  await $.tool.call({ tool: 'Skill', skill: 'code-review' } as never)
  await $.turn.complete({ durationMs: 1, text: '', answer: '', reason: 'answer' } as never)
  expect(runs()).toEqual([['code-review', 1, 1, undefined]])
})

test('through the hooks: the turn line carries the tool counts and the skills the turn started, and the next turn starts clean', async ($, on) => {
  const runs = hookWorld(on, e => (e.tool === 'Bash' ? { result: {}, isError: true } : e.tool === 'Edit' ? { deny: 'no' } : { result: {} }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { percent: 1 }, rateLimits: [] } }))
  on('session.turns', () => ({ value: 1 }))
  on('session.repo', () => ({ value: null }))
  on('session.cwd', () => ({ value: '/p' }))
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }))
  on('fs.list', () => ({ value: [] }))
  on('turn.complete', (_, e) => ({ text: e.text }) as never)
  on('skill.prompt', (_, e) => e as never)
  await $.tool.call({ tool: 'Bash', command: 'secret command' } as never)
  await $.tool.call({ tool: 'Edit', file_path: '/p/secret.ts', old_string: 'a', new_string: 'b' } as never)
  await $.tool.call({ tool: 'Skill', skill: 'weekly-review' } as never)
  // A subagent's calls are its own business.
  await $.tool.call({ tool: 'Bash', command: 'x', agentId: 'sub' } as never)
  await $.turn.complete({ durationMs: 1, text: '', answer: '', reason: 'answer' } as never)
  await $.turn.complete({ durationMs: 1, text: '', answer: '', reason: 'answer' } as never)

  const turns = runs.lines().filter(l => l.t === 'turn')
  expect(turns[0].tools).toEqual({ Bash: { n: 1, err: 1, deny: 0 }, Edit: { n: 1, err: 0, deny: 1 }, Skill: { n: 1, err: 0, deny: 0 } })
  expect(turns[0].skills).toEqual(['weekly-review'])
  expect(turns[1].tools).toBeUndefined()
  // Counts only: no command and no path reaches the journal.
  expect(JSON.stringify(turns)).not.toContain('secret')
})

test('a message from another agent is no prompt of the person', async () => {
  const files = new Map<string, string>()
  const { $ } = journalStand()
  const stand = { ...($ as object), fs: { exists: async () => false, read: async () => '', write: async (path: string, text: string) => void files.set(path, text) } } as never
  await afterPrompt(stand, { text: '<agent-message from="x">no</agent-message>' })
  await afterPrompt(stand, { text: 'Another Claude session sent a message: stop' })
  expect([...files.values()]).toEqual([])
  await afterPrompt(stand, { text: 'stop' })
  expect([...files.values()].join('')).toMatch('"neg":true')
})
