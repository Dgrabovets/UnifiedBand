import { atom, read, update } from 'claude-code'
import type { EngineInterface, Timer, TurnCompleteInput } from 'claude-code'

import type { Band, Live } from '../../types'
import { isHarnessEvent } from '../router-core.mjs'
import { NEGATIVE, RESULT, baseName, logEvent, routerLogPath, tallyTool } from './events'
import type { ToolTally } from './events'
import { mergeLimits, newestLimits } from './limits'

type Options = { readonly [field: string]: unknown }

export const EMPTY_LIVE: Live = { branch: '', root: '', limits: [], tasks: null, prompts: 0, compactions: 0 }

export const live = atom({ plugin: 'unified-band', key: 'live' } as const, EMPTY_LIVE)
// The plan file as last read. Its own value, so the band's timer does not redraw the pane.
const planText = atom({ plugin: 'unified-band', key: 'plan' } as const, '')

// What the model router decided in this session, read from the audit log it writes. Absent log: the router has never run.
// shortcut: $.fs.read refuses a log over 4 MiB (the built-in router rotates at 3 MiB; the original plugin at 5), then the card shows "No Log".
async function readRouter($: EngineInterface): Promise<Live['router']> {
  const text = await $.fs.read(await routerLogPath($)).catch(() => undefined)
  if (text === undefined) return undefined
  const id = await $.session.id()
  const rows = text
    .split('\n')
    .slice(-400)
    .flatMap(line => {
      try {
        return [JSON.parse(line)]
      } catch {
        return []
      }
    })
    // The log also holds outcome rows (a delegated worker, a reconciled decision) that carry no decision.
    .filter(r => r.session_id === id && r.decision)
  const last = rows[rows.length - 1]
  return {
    last: last && {
      // A short follow-up picks no model: it stays on the session's.
      model: String(last.decision?.model || last.decision?.parent || ''),
      parent: String(last.decision?.parent ?? ''),
      tier: String(last.decision?.tier ?? ''),
      confidence: Number(last.decision?.confidence ?? 0),
      effort: String(last.decision?.effort ?? ''),
      reason: String(last.decision?.reason ?? ''),
      outcome: String(last.outcome ?? ''),
      at: Date.parse(last.ts),
    },
  }
}

// Rereads only the shared limit readings: no git command and no router log, so it can run often.
export async function syncLimits($: EngineInterface) {
  const found = await newestLimits($, [])
  const checkedAt = await $.clock.now()
  // Merged inside the update, so a measurement that lands meanwhile is not overwritten.
  await update($, live, l => ({ ...l, limits: mergeLimits(l.limits, found), checkedAt }))
}

const TICK_MS = 15000
let timer: Timer | undefined

// An idle session hears nothing from the engine, so the readings are reread on a timer.
// session.start runs again after a hot reload, and one timer is enough.
export function startTicking($: EngineInterface) {
  timer?.cancel()
  timer = $.clock.every(TICK_MS, () => void syncLimits($).catch(() => undefined))
}

export const stopTicking = () => timer?.cancel()

const TYPING_GAP_MS = 5000
let typed = -Infinity

// The first keystroke after a pause refreshes the limits.
export async function syncOnTyping($: EngineInterface) {
  const now = await $.clock.now()
  if (now - typed < TYPING_GAP_MS) return
  typed = now
  await syncLimits($)
}

async function readPlan($: EngineInterface, root: string, options: Options): Promise<string> {
  const file = typeof options.progressFile === 'string' && options.progressFile !== '' ? options.progressFile : 'PLAN.md'
  return $.fs.read(`${root}/${file}`).then(text => text as string).catch(() => '')
}

// Opens the pane on the plan as it is now; register.tsx draws it.
export async function openPlan($: EngineInterface, options: Options) {
  const plan = await readPlan($, (await read($, live)).root, options)
  await update($, planText, () => plan)
  await $.ui.open({ id: 'plan', title: 'Plan' })
}

// Pulls everything this band shows that is not Ponytail's: branch, usage, context and the checklist.
export async function refresh($: EngineInterface, options: Options) {
  const usage = await $.session.usage().catch(() => undefined)
  const repo = await $.session.repo().catch(() => null)
  const root = repo?.root ?? (await $.session.cwd())
  const git = await $.process.run(['git', 'rev-parse', '--abbrev-ref', 'HEAD']).catch(() => undefined)
  const text = await readPlan($, root, options)
  const boxes = text.match(/^\s*[-*]\s+\[[ xX]\]/gm) ?? []
  const done = boxes.filter(b => /x/i.test(b)).length
  const prompts = await $.session.turns().catch(() => 0)
  const router = await readRouter($)
  const own = usage?.rateLimits ?? []
  const limits = await newestLimits($, own).catch(() => own)
  await update($, live, l => ({
    ...l,
    router,
    branch: git?.exitCode === 0 ? git.stdout.trim() : '',
    root,
    context: usage?.context.percent,
    limits: mergeLimits(limits, l.limits),
    tasks: boxes.length > 0 ? { done, total: boxes.length } : null,
    startedAt: usage?.startedAt,
    prompts,
  }))
  await update($, planText, () => text)
}


// A review or audit asked for in this turn, the findings it reported, and the edits made in it. All start over when
// the turn ends.
let pendingRun: { kind: 'review' | 'audit'; source: string } | undefined
let reported: Report | undefined
// A typed /code-review runs in a fork of its own, with no prompt and no turn of this session: the command hook counts it.
let typed_review: { reported?: Report } | undefined
// A code-review Claude starts through its skill runs in a forked agent as well, inside a turn of this session.
let ownFork = false
let edits = 0
// The turn's tool counts and the skills it started, for the journal's turn line.
let tools: ToolTally = {}
let skills: string[] = []

type Report = { findings: number; high?: number }

const REVIEWS = /^(?:unified-band:)?(ponytail-review|ponytail-audit|code-review|security-review)$/

// A command or a skill, by name: a person types it or Claude starts it.
export function noteReview(name: string) {
  const found = REVIEWS.exec(name)?.[1]
  if (found) pendingRun = { kind: found === 'ponytail-audit' ? 'audit' : 'review', source: found.startsWith('ponytail') ? 'ponytail' : found }
}

// The findings report of /code-review. A report with outcomes repeats an earlier one after fixes. An agent's report
// counts only for the typed command it is running; elsewhere the agent is a run of its own.
export function noteReport(findings: readonly { severity?: string; outcome?: string }[], fromAgent = false) {
  if (findings.some(f => f.outcome !== undefined)) return
  // Without severities nobody said how many must be fixed.
  const report = { findings: findings.length, high: findings.some(f => f.severity !== undefined) ? findings.filter(f => f.severity === 'important').length : undefined }
  if (typed_review) typed_review.reported = report
  else if (!fromAgent || ownFork) reported = report
}

// Runs the code-review skill Claude started: the report of its fork belongs to this turn. A failed start keeps none.
export async function aroundOwnReview<T extends { deny?: unknown; isError?: boolean }>(run: () => Promise<T>): Promise<T> {
  const before = reported
  let ran: T | undefined
  ownFork = true
  try {
    ran = await run()
    return ran
  } finally {
    ownFork = false
    if (ran === undefined || ran.deny !== undefined || ran.isError) reported = before
  }
}

// Runs a typed /code-review and journals it when it is over.
export async function aroundReview<T>($: EngineInterface, run: () => Promise<T>): Promise<T> {
  const started = await $.clock.now()
  const mine: { reported?: Report } = {}
  typed_review = mine
  const result = await run().finally(() => {
    typed_review = undefined
  })
  const ms = (await $.clock.now()) - started
  await logEvent($, { t: 'run', ...(await where($)), kind: 'review', source: 'code-review', ms, findings: mine.reported?.findings, high: mine.reported?.high }).catch(() => undefined)
  return result
}

// An agent whose type names a review or an audit is a run of its own.
export async function afterAgent($: EngineInterface, type: string, ms: number) {
  // The word must begin there: a preview runner is no review.
  const kind = /(?<![a-z])audit/i.test(type) ? 'audit' : /(?<![a-z])review/i.test(type) ? 'review' : undefined
  if (kind) await logEvent($, { t: 'run', ...(await where($)), kind, source: 'agent', agent: type.slice(0, 80), ms })
}

// Called by the tool hook for every edit that lands in the project.
export const countEdit = () => {
  edits += 1
}

// Called by the tool hook for every call of the main session, whatever the outcome.
export function noteTool(tool: string, ran: { deny?: unknown; isError?: boolean }, skill?: string) {
  tallyTool(tools, tool, ran)
  if (skill && ran.deny === undefined && !ran.isError && !skills.includes(skill.slice(0, 80))) skills.push(skill.slice(0, 80))
}

async function where($: EngineInterface) {
  const l = await read($, live)
  return { session: await $.session.id(), project: baseName(l.root), root: l.root, ts: await $.clock.now() }
}

// A prompt: whether a review or audit was asked for, and whether it was a short push back on the last answer.
export async function afterPrompt($: EngineInterface, e: { text: string }) {
  const text = e.text.trim()
  const command = /^[/$]([\w:-]+)(?=\s|$)/.exec(text)?.[1]
  // A typed /code-review is counted by its command hook alone: counted here too, it would show up again a turn later.
  if (command && command !== 'code-review') noteReview(command)
  // A message from an agent, another session or the harness is nobody's push back.
  if (text === '' || text.startsWith('/') || isHarnessEvent(text)) return
  const words = text.split(/\s+/).length
  await logEvent($, { t: 'prompt', ...(await where($)), words, neg: words <= 6 && NEGATIVE.test(text) })
}

// `tailCache` is the cache share read from the transcript, for an engine whose turn event carries no usage.
export async function afterTurn($: EngineInterface, e: TurnCompleteInput, options: Options, b: Band, tailCache?: number) {
  await refresh($, options)
  // A subagent's turn is not the session's last turn; the journal keeps its size for the Extras section.
  if (e.agentId !== undefined) {
    await logEvent($, { t: 'agent', ...(await where($)), ms: e.durationMs, tokens: e.usage ? e.usage.input + e.usage.output : 0 })
    return
  }
  const u = e.usage
  const total = u ? u.input + u.cacheRead + u.cacheWrite : 0
  const cache = total > 0 && u ? Math.round((u.cacheRead / total) * 100) : tailCache
  const at = await $.clock.now()

  const l = await read($, live)
  const w = { session: b.session, project: baseName(l.root), root: l.root, ts: at }
  // The journal keeps what this session's own responses reported, never another session's reading.
  const own = (await $.session.usage().catch(() => undefined))?.rateLimits ?? []
  const five = own.find(x => x.kind === 'five_hour')
  const seven = own.find(x => x.kind === 'seven_day')
  const hit = RESULT.exec(e.text ?? '')
  const kind = hit ? hit[1] : (pendingRun?.kind ?? (reported ? 'review' : undefined))
  await logEvent($, {
    t: 'turn',
    ...w,
    ms: e.durationMs,
    cost: b.spent,
    turns: b.turns,
    level: b.level,
    model: b.model,
    ctx: l.context,
    five: five?.percentUsed,
    fiveReset: five?.resetsAt,
    seven: seven?.percentUsed,
    sevenReset: seven?.resetsAt,
    compactions: l.compactions,
    cache,
    tests: b.tests.state,
    reused: b.reused.length,
    created: b.created.length,
    callers: b.openCallers.length,
    edits,
    tools: Object.keys(tools).length > 0 ? tools : undefined,
    skills: skills.length > 0 ? skills : undefined,
    plan: l.tasks ?? undefined,
    router: l.router?.last,
  })
  if (kind) {
    await logEvent($, {
      t: 'run',
      ...w,
      kind,
      // Ponytail ends its report with the result line; a findings report without a command is /code-review's.
      source: hit ? 'ponytail' : (pendingRun?.source ?? 'code-review'),
      ms: e.durationMs,
      findings: hit ? Number(hit[2]) : reported?.findings,
      high: hit ? (hit[3] !== undefined ? Number(hit[3]) : undefined) : reported?.high,
      edits,
    })
  }
  pendingRun = undefined
  reported = undefined
  edits = 0
  tools = {}
  skills = []
}

export async function afterCompact($: EngineInterface) {
  const l = await read($, live)
  await logEvent($, { t: 'compact', ...(await where($)), ctx: l.context })
}

export async function afterModelCommand($: EngineInterface, args: string) {
  await logEvent($, { t: 'model', ...(await where($)), arg: args.trim().slice(0, 40) })
}
