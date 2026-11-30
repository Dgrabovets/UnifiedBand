import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Limit, Live } from '../types'
import { EMPTY_LIVE, afterCompact, afterModelCommand, openPlan, refresh, syncLimits, syncOnTyping } from './band/live'
import { bandDir } from './band/events'
import { mergeLimits, newestLimits, saveReading } from './band/limits'
import { percent } from './band/metrics'
import { track, writeBoard } from './band/track'

const NAME = 'unified-band'
const LEVELS = ['off', 'lite', 'full', 'ultra'] as const
// One drawing holds 100000 characters in all.
const PLAN_MAX = 90000
// Same key as band/live.tsx: the scan needs each module's atoms spelled in the module itself.
const live = atom({ plugin: 'unified-band', key: 'live' } as const, EMPTY_LIVE)
const compact = atom({ plugin: 'unified-band', key: 'compact' } as const, false)
const planText = atom({ plugin: 'unified-band', key: 'plan' } as const, '')
// The tracked task state; band/track.tsx writes it, this file only draws it.
const ponytail = atom(
  { plugin: 'unified-band', key: 'band' } as const,
  {
    level: 'off',
    model: '',
    cost: 0,
    spent: 0,
    turns: 0,
    turnCosts: [] as number[],
    tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    busyMs: 0,
    name: '',
    project: '',
    session: '',
    transcript: '',
    reused: [] as string[],
    created: [] as string[],
    removed: [] as string[],
    openCallers: [] as string[],
    tests: { state: 'none' as 'none' | 'pass' | 'fail' | 'stale', passed: undefined as number | undefined, failed: undefined as number | undefined },
  },
)

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const bar = (percent: number, width = 10) => {
  const filled = Math.max(0, Math.min(width, Math.round((percent / 100) * width)))
  return '█'.repeat(filled) + '░'.repeat(width - filled)
}
const tone = (percent: number) => (percent >= 85 ? 'error' : percent >= 70 ? 'warning' : undefined)
const tokens = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n))
const minutes = (ms: number) => (ms >= 3.6e6 ? `${(ms / 3.6e6).toFixed(1)}h` : `${Math.round(ms / 6e4)}m`)
const until = (iso: string | undefined, now: number) => {
  if (iso === undefined) return ''
  // Whole minutes first: rounding the remainder alone could read "1h 60m".
  const left = Math.round(Math.max(0, Date.parse(iso) - now) / 6e4)
  const hours = Math.floor(left / 60)
  return hours >= 24 ? `Resets In ${Math.floor(hours / 24)}d ${hours % 24}h` : `Resets In ${hours}h ${left % 60}m`
}

type Options = { readonly [field: string]: unknown }

// The same commands a person types, so Ponytail's own skills stay the only logic.
const run = ($: EngineInterface, command: string, args = '') => $.command.run({ command, args })

// The Board is rebuilt from the ledger and the journal at every press, so it is never older than the click.
async function openBoard($: EngineInterface) {
  const file = await writeBoard($, await bandDir($))
  const windows = (await $.env.get('OS')) === 'Windows_NT'
  await $.process.run(windows ? ['cmd', '/c', 'start', '', file] : ['xdg-open', file])
}

export const register: Register = (on, options) => {
  track(on, options)

  on('session.compact', async ($, e, next) => {
    await update($, live, l => ({ ...l, compactions: l.compactions + 1 }))
    await afterCompact($)
    return next(e)
  }).catch(($, e, next) => next(e))

  // A /model command is how a person overrides the router, so it goes in the journal.
  on('command.run', { command: 'model' }, async ($, e, next) => {
    await afterModelCommand($, e.args ?? '')
    return next(e)
  }).catch(($, e, next) => next(e))

  // None of these waits for the files: a keystroke and a client go on at once.
  on('session.attach', ($, e, next) => {
    void syncLimits($).catch(() => undefined)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('prompt.edit', ($, e, next) => {
    void syncOnTyping($).catch(() => undefined)
    return next(e)
  }).catch(($, e, next) => next(e))

  // Context and this session's own limits move between turns, so they are pushed here, not polled.
  // A toast once per window when a limit crosses 80% and again at 95%, and again after the window resets lower.
  const warned = new Map<string, number>()
  // The cost at the last measurement and whose it was: only a response makes it grow, and /resume brings another total.
  let spent: { session: string; usd: number | undefined } | undefined
  on('session.measure', async ($, e, next) => {
    const usd = e.cost?.usd
    const session = await $.session.id()
    const paid = usd !== undefined && spent?.session === session && spent.usd !== undefined && usd > spent.usd
    spent = { session, usd }
    const own = await saveReading($, e.rateLimits, paid).catch(() => [...e.rateLimits])
    const limits = await newestLimits($, own).catch(() => own)
    await update($, live, l => ({ ...l, context: e.context.percent, limits: mergeLimits(limits, l.limits) }))
    for (const limit of e.rateLimits) {
      const level = limit.percentUsed >= 95 ? 95 : limit.percentUsed >= 80 ? 80 : 0
      if (level > (warned.get(limit.kind) ?? 0)) $.ui.toast(`${limit.kind === 'five_hour' ? '5-Hour' : limit.kind === 'seven_day' ? 'Weekly' : limit.kind} Limit At ${Math.round(limit.percentUsed)}%`)
      warned.set(limit.kind, level)
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: 'plan' }, async ($, e) => {
    const { Box, Markdown } = $.ui.resolve(e)
    // A drawing takes no control character but a tab and a newline.
    const plan = (await read($, planText)).replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '')
    const shown = plan.length > PLAN_MAX ? `${plan.slice(0, PLAN_MAX)}\n\nThe rest is in the file.` : plan
    return (
      <Box flexDirection="column" paddingX={1}>
        <Markdown text={shown === '' ? 'No plan file.' : shown} />
      </Box>
    )
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || (e.plugin !== undefined && e.plugin !== 'unified-band')) return next(e)

    const b = await read($, ponytail).catch(() => undefined)
    if (b === undefined) return next(e)
    const l = await read($, live)
    const isCompact = await read($, compact)
    const now = await $.clock.now()
    const five = l.limits.find(x => x.kind === 'five_hour')
    const week = l.limits.find(x => x.kind === 'seven_day')
    const reuse = percent(b.reused.length, b.created.length)
    const tests =
      b.tests.state === 'pass'
        ? { value: `✓ ${b.tests.passed ?? ''}`.trim(), sub: 'After Last Change', color: 'success' as const }
        : b.tests.state === 'fail'
          ? { value: `✗ ${b.tests.failed ?? ''}`.trim(), sub: 'Last Run', color: 'error' as const }
          : b.tests.state === 'stale'
            ? { value: 'Stale', sub: 'Code Changed Since', color: 'warning' as const }
            : undefined
    const pct = l.tasks ? Math.round((l.tasks.done / l.tasks.total) * 100) : undefined

    // The band shows the new level at once; the command's own hooks then write the flag, and the turn confirms it.
    const setLevel = async (level: string) => {
      // Pressing the level already shown would only queue a turn that changes nothing.
      if (level === b.level) return
      await update($, ponytail, x => ({ ...x, level }))
      // Not awaited: the command runs a whole turn, and a press handler has ten seconds.
      void run($, 'unified-band:ponytail', level).catch(() => $.ui.toast('Could Not Switch The Level'))
    }
    const { Box, Text, Button } = $.ui.resolve(e)
    const width = e.surface === 'terminal' ? e.props.bodyColumns : undefined

    const progressFile = typeof options.progressFile === 'string' && options.progressFile !== '' ? options.progressFile : 'PLAN.md'
    const folder = l.root.replace(/\\/g, '/').replace(/\/+$/, '').split('/').pop() ?? ''

    const header = (
      <Box flexDirection="row" alignItems="center" gap={1}>
        {LEVELS.map(level => (
          <Button
            key={`level-${level}`}
            label={cap(level)}
            {...(level === b.level ? { variant: 'primary' as const } : { plain: true as const, dimColor: true })}
            onPress={() => setLevel(level)}
          />
        ))}
        <Box flexGrow={1} />
        <Button key="review" plain label="Review" onPress={() => void run($, 'unified-band:ponytail-review').catch(() => $.ui.toast('Review Failed To Start'))} />
        <Button key="audit" plain label="Audit" onPress={() => void run($, 'unified-band:ponytail-audit').catch(() => $.ui.toast('Audit Failed To Start'))} />
        <Button key="board" plain label="Board" onPress={() => openBoard($).catch(() => $.ui.toast('Could Not Open The Board'))} />
        <Button key="compact" plain label={isCompact ? 'Expand' : 'Compact'} onPress={() => update($, compact, c => !c)} />
      </Box>
    )

    if (isCompact) return <Box flexDirection="column" width={width}>{header}</Box>

    // The desktop's proportional font breaks block and line glyphs; an SVG with a fixed pixel height draws real ones.
    const svg = (vw: number, vh: number, shapes: string, alt: string, px: number, wpx?: number) => {
      const { Svg } = $.ui.resolve(e)
      return <Svg source={`<svg xmlns="http://www.w3.org/2000/svg" width="${vw}" height="${vh}" viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="none">${shapes}</svg>`} alt={alt} height={px} {...(wpx === undefined ? {} : { width: wpx })} />
    }
    const meter = (percent: number, color?: 'success' | 'warning' | 'error') => {
      if (e.surface !== 'desktop') return <Text color={color}>{bar(percent, 20)}</Text>
      const fill = color === 'success' ? '#2e9e5b' : color === 'warning' ? '#d99a1c' : color === 'error' ? '#d64545' : '#4a7fe0'
      const w = Math.max(0, Math.min(100, percent)) * 10
      return svg(1000, 6, `<rect width="1000" height="6" rx="3" fill="#888" fill-opacity="0.3"/><rect width="${w}" height="6" rx="3" fill="${fill}"/>`, `${Math.round(percent)}%`, 6)
    }
    // Fixed columns: each cell is an equal share of the row. The first line is the label and value, the second a sub line or a meter,
    // and a tall cell has a third (the meter's sub line). The inner box clips, so a long sub line never runs over the next bar.
    const Cell = (p: { k: string; cols: number; grow?: number; first?: boolean; tall?: boolean; label: string; value: string; sub?: string; color?: 'success' | 'warning' | 'error'; percent?: number; open?: () => Promise<unknown> }) => (
      <Box key={p.k} flexDirection="row" {...(p.grow === undefined ? { width: `${Math.floor(100 / p.cols)}%` } : { flexGrow: p.grow, flexShrink: 1 })}>
        <Box flexDirection="column" flexGrow={1} flexShrink={1} overflow="hidden" paddingRight={1}>
          <Box flexDirection="row" gap={1}>
            <Text dimColor wrap="truncate-end">
              {p.label}
            </Text>
            <Text bold color={p.color} wrap="truncate-end">
              {p.value}
            </Text>
            {p.open === undefined ? null : <Button key="plan" plain label="Plan" onPress={p.open} />}
          </Box>
          {p.percent !== undefined ? (
            meter(p.percent, p.color)
          ) : (
            <Text dimColor wrap="truncate-end">
              {p.sub === undefined || p.sub === '' ? ' ' : p.sub}
            </Text>
          )}
          {p.tall ? (
            <Text dimColor wrap="truncate-end">
              {p.percent !== undefined && p.sub ? p.sub : ' '}
            </Text>
          ) : null}
        </Box>
      </Box>
    )

    const session = [l.startedAt !== undefined ? `Session ${minutes(now - l.startedAt)}` : '', `${l.prompts} Prompts`].filter(x => x !== '').join(' · ')
    const router = l.router
    // The cell names the model that answers: the worker's for an order, else the session's. A short follow-up has no pick of its own.
    const last = router?.last
    const ordered = last?.outcome === 'injected'
    const routerValue = last ? (ordered ? `${cap(last.model)} ${cap(last.effort)}` : cap(last.parent)) : router ? 'No Decision Yet' : 'No Log'
    // The "default" tier is Haiku only because no rule matched: that is no suggestion.
    const suggested = last && last.tier !== 'default' && last.model !== last.parent ? ` · Suggested ${cap(last.model)}` : ''
    const routerWords = ordered ? 'Order Sent To A Worker' : last?.outcome === 'plan_mode' ? 'Plan Mode' : last?.outcome === 'shadow' ? `Shadow Mode${suggested}` : `Kept Session Model${suggested}`
    const routerSub = last ? `${routerWords} · ${minutes(now - last.at)} Ago` : router ? 'Log Exists, None This Session' : 'Router Has Not Run'
    const callers = b.openCallers.length > 0 ? ` · ⚠ ${b.openCallers.length} Callers Open` : ''

    // One limit on one line: name, a long meter, the figure, and when it resets. Percent widths, so the columns line up row to row.
    const Meter = (k: string, label: string, percent: number | undefined, sub = '', value = percent === undefined ? 'N/A' : `${Math.round(percent)}%`) => {
      const color = percent === undefined ? undefined : tone(percent)
      return (
        <Box key={k} flexDirection="row" alignItems="center">
          <Box width="19%" flexShrink={0}>
            <Text dimColor wrap="truncate-end">
              {label}
            </Text>
          </Box>
          <Box width="32%" flexShrink={0} flexDirection="column" paddingRight={2}>
            {meter(percent ?? 0, color)}
          </Box>
          <Box width="9%" flexShrink={0}>
            <Text bold color={color} wrap="truncate-end">
              {value}
            </Text>
          </Box>
          {/* A long reset line is cut here; left to the row, it would squeeze that row's bar. */}
          <Box flexGrow={1} flexShrink={1} minWidth={0} overflow="hidden">
            <Text dimColor wrap="truncate-end">
              {sub === '' ? ' ' : sub}
            </Text>
          </Box>
        </Box>
      )
    }

    // A limit may come from another session, so it says how old it is. Past its reset the old percentage means nothing.
    const quota = (k: string, label: string, limit: Limit | undefined) => {
      const age = limit?.at === undefined ? '' : `${minutes(now - limit.at)} Ago`
      if (limit?.resetsAt !== undefined && Date.parse(limit.resetsAt) <= now) return Meter(k, label, undefined, age, 'Reset')
      return Meter(k, label, limit?.percentUsed, [until(limit?.resetsAt, now), age].filter(x => x !== '').join(' · '))
    }

    // Left: where the session is, as wide as its text. Right: the three limits. Three lines either side, inset one cell, like the text in the facts frame (its border and padding).
    const body = (
      <Box flexDirection="row" paddingX={1}>
        <Box flexDirection="column" flexShrink={0} paddingRight={3}>
          <Text dimColor wrap="truncate-end">
            {l.branch !== '' ? 'Branch' : 'Folder'}
          </Text>
          <Text bold wrap="truncate-end">
            {l.branch !== '' ? l.branch : folder}
          </Text>
          <Text dimColor wrap="truncate-end">
            {session}
          </Text>
        </Box>
        <Box flexDirection="column" flexGrow={1}>
          {Meter('context', 'Context', l.context)}
          {quota('five', '5-Hour Limit', five)}
          {quota('week', 'Weekly Limit', week)}
        </Box>
      </Box>
    )

    const facts = (framed: boolean) => (
      <Box flexDirection="row" {...(framed ? { borderStyle: 'round', borderDimColor: true, paddingX: 1 } : {})}>
        {Cell({ k: 'tests', cols: 4, grow: 1, first: true, label: 'Tests', value: tests ? tests.value : 'Not Run', color: tests?.color, sub: tests ? tests.sub : 'No Test Command Seen' })}
        {Cell({ k: 'reuse', cols: 4, grow: 1, label: 'Reuse', value: reuse !== undefined ? `${reuse}%` : 'N/A', sub: `${b.reused.length} Reused · ${b.created.length} New${callers}` })}
        {Cell({ k: 'router', cols: 4, grow: 1, label: 'Model Router', value: routerValue, color: router ? undefined : 'warning', sub: routerSub })}
        {Cell({ k: 'project', cols: 4, grow: 1, label: 'Project', value: pct !== undefined ? `${pct}%` : 'N/A', color: pct !== undefined ? 'success' : undefined, sub: l.tasks ? `${l.tasks.done} Of ${l.tasks.total} Done` : `No ${progressFile}`, open: l.tasks ? () => openPlan($, options).catch(() => $.ui.toast('Could Not Open The Plan')) : undefined })}
      </Box>
    )

    // Cost, Tokens and Agent Time are tracked but not drawn here; they move to the Board.
    // What the window can hold decides the spacing, so the panel never needs scrolling:
    //   10 lines and up: a blank line between the blocks and a frame round the facts (1 + 1 + 3 + 1 + 4)
    //    8 lines: no blank lines, the frame stays (1 + 3 + 4)
    //    6 lines: no frame (1 + 3 + 2); less than that drops the facts, then the body.
    const rows = e.props.maxRows
    const airy = rows >= 10
    const framed = rows >= 8
    const gap = airy ? 1 : 0

    return (
      <Box flexDirection="column" width={width}>
        {header}
        {rows >= 4 ? <Box flexDirection="column" marginTop={gap}>{body}</Box> : null}
        {rows >= 6 ? <Box flexDirection="column" marginTop={gap}>{facts(framed)}</Box> : null}
      </Box>
    )
  }).catch(($, e, next) => next(e))
}
