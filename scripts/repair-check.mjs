// Checks the ledger repair end to end, the way hooks.json runs it, on a throwaway ledger and transcript:
// a row without a model gets one, every other byte stays, and a session with no transcript stays empty.
// It also checks the prices: the import's table against the Board's, and what a reply's cache writes cost.
// Needs only Node, 22.18 or later (it loads a .ts file). Usage: node scripts/repair-check.mjs
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const { CSV_HEADER } = createRequire(import.meta.url)(join(ROOT, 'hooks', 'ponytail-band-import.js'))
const work = mkdtempSync(join(tmpdir(), 'repair-check-'))
const ledger = join(work, 'xdg', 'ponytail', 'band')
const project = join(work, 'claude', 'projects', 'p')
mkdirSync(ledger, { recursive: true })
mkdirSync(project, { recursive: true })
const reply = model => JSON.stringify({ type: 'assistant', message: { model } })
writeFileSync(join(project, 'aaaaaaaa-1.jsonl'), [reply('claude-opus-5-5'), reply('<synthetic>'), reply('claude-opus-5-5'), reply('claude-sonnet-5-5'), 'not json'].join('\n'))

const row = (key, name, model) => `${key},2026-11-10 10:00,demo,${name},1.00,1,1.0,10,5,,0,0,0,not run,full,${model}`
const hole = row('aaaaaaaa-1', '"a, quoted ""name"""', '')
// An older row one column short: it also ends in a comma, but its last column is not the model.
writeFileSync(join(project, 'cccccccc-1.jsonl'), reply('claude-opus-5-5'))
const short = 'cccccccc-1,2026-11-10 10:00,demo,short,1.00,1,1.0,10,5,,0,0,0,not run,'
const before = [CSV_HEADER, hole, row('aaaaaaaa-2', 'kept', 'claude-haiku-5-5'), row('bbbbbbbb-1', 'no transcript', ''), short, ''].join('\n')
const expected = before.replace(hole, `${hole}claude-opus-5-5`)
const file = join(ledger, 'demo-aaaaaaaa.csv')
writeFileSync(file, before)
const oldReading = join(ledger, 'limits-old.json')
const newReading = join(ledger, 'limits-new.json')
writeFileSync(oldReading, '{}')
writeFileSync(newReading, '{}')
const nineDaysAgo = new Date(Date.now() - 9 * 86400000)
utimesSync(oldReading, nineDaysAgo, nineDaysAgo)

// Nothing here may read the owner's own config.
const env = { ...process.env, HOME: work, USERPROFILE: work, CLAUDE_PLUGIN_ROOT: ROOT, CLAUDE_CONFIG_DIR: join(work, 'claude'), XDG_CONFIG_HOME: join(work, 'xdg') }
const hooks = JSON.parse(readFileSync(join(ROOT, 'hooks', 'hooks.json'), 'utf8')).hooks
const hook = hooks.SessionStart.flatMap(group => group.hooks).find(h => h.command.endsWith(' repair'))
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`)
}

const started = spawnSync(hook.command, { shell: true, env, input: '{}', timeout: 5000 })
check('the hook returns at once and prints nothing', started.status === 0 && String(started.stdout) === '' && String(started.stderr) === '')
// The repair itself runs detached: wait for it.
for (let i = 0; i < 100 && readFileSync(file, 'utf8') !== expected; i++) await new Promise(done => setTimeout(done, 100))
check('only the empty model with a transcript is filled', readFileSync(file, 'utf8') === expected)
const kept = readdirSync(ledger).filter(f => f.startsWith('limits-'))
check('a limit reading older than eight days is removed, a new one stays', String(kept) === 'limits-new.json', String(kept))
check('no temporary file is left', readdirSync(ledger).filter(f => !f.startsWith('limits-')).join() === 'demo-aaaaaaaa.csv')
const again = spawnSync(process.execPath, [join(ROOT, 'hooks', 'ponytail-band-import.js'), '--repair'], { env, timeout: 20000 })
check('a second run changes nothing', again.status === 0 && readFileSync(file, 'utf8') === expected, String(again.stdout).trim())
const none = spawnSync(hook.command, { shell: true, env: { ...env, XDG_CONFIG_HOME: join(work, 'nothing') }, input: '{}', timeout: 5000 })
check('a machine with no ledger is fine', none.status === 0)

// A name that a spreadsheet would run as a formula leaves the import guarded too.
const { csvRow } = createRequire(import.meta.url)(join(ROOT, 'hooks', 'ponytail-band-import.js'))
const guarded = csvRow('abcdef12', '=proj', { startedMs: 0, name: '@x', cost: null, turns: 1, agentMs: 0, tokens: 0, output: 0, model: '-5' })
check('the import guards formula cells and keeps numbers', guarded.includes(",'=proj,'@x,") && guarded.endsWith(',-5'), guarded)

// The import prices sessions and the Board prices router workers: one table in two places, kept equal here.
const { PRICES, HAIKU_55_LONG, replyCost } = createRequire(import.meta.url)(join(ROOT, 'hooks', 'ponytail-band-import.js'))
const { LIST_PRICE, HAIKU_LONG } = await import('../hooks/band/board-stats.ts')
const sorted = table => JSON.stringify(Object.entries(table).sort(([a], [b]) => a.localeCompare(b)))
check('the Board and the import price the same models the same way', sorted(PRICES) === sorted(LIST_PRICE) && String(HAIKU_55_LONG) === String(HAIKU_LONG))
// A reply of several passes: the split names only one pass, the total all of them. (4016 x $5 + 1M x $0.2) / 1M.
const passes = { cache_creation_input_tokens: 4016, cache_read_input_tokens: 1e6, cache_creation: { ephemeral_5m_input_tokens: 1139, ephemeral_1h_input_tokens: 0 } }
check('every cache write of a reply is priced', Math.abs(replyCost('claude-opus-5-5', passes) - 0.22008) < 1e-9, String(replyCost('claude-opus-5-5', passes)))
const hour = { cache_creation_input_tokens: 1000, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 1000 } }
check('a 1-hour write keeps its own price', Math.abs(replyCost('claude-opus-5-5', hour) - 0.008) < 1e-9, String(replyCost('claude-opus-5-5', hour)))

// `/ponytail band off` has nothing to switch: no flag is written and no success is claimed.
const plain = Object.fromEntries(Object.entries(env).filter(([name]) => !/^(COPILOT_PLUGIN_DATA|PLUGIN_DATA|QODER_SESSION_ID|CODEBUDDY_PLUGIN_ROOT|CURSOR_VERSION|CLAUDE_PROJECT_DIR)$/.test(name)))
const track = prompt => spawnSync(process.execPath, [join(ROOT, 'hooks', 'ponytail-mode-tracker.js')], { env: plain, input: JSON.stringify({ prompt }), encoding: 'utf8', timeout: 5000 })
// The hook fails silently, so first see that it answers at all.
check('the mode tracker answers a level switch', track('/ponytail lite').stdout.includes('PONYTAIL MODE CHANGED'))
for (const prompt of ['/ponytail band off', '/ponytail band', '/unified-band:ponytail band on']) {
  const said = track(prompt)
  check(`${prompt}: nothing is switched or confirmed`, said.status === 0 && said.stdout === '' && !existsSync(join(work, 'claude', '.ponytail-band')), said.stdout)
}

// The Board steps through calendar days, also across a clock change: 00:30 on the Monday after the spring one.
process.env.TZ = 'Europe/Berlin'
const { dayKeys, runStats } = await import('../hooks/band/board-stats.ts')
const spring = new Date(2026, 2, 30, 0, 30).getTime()
check('no day is skipped across a clock change', String(dayKeys?.(spring, 3)) === '2026-03-28,2026-03-29,2026-03-30', String(dayKeys?.(spring, 3)))
const weeks = runStats([{ t: 'run', ts: spring, session: 's', kind: 'review' }], spring).weekKeys.slice(-3).join()
check('no week is skipped across a clock change', weeks === '2026-03-16,2026-03-23,2026-03-30', weeks)

// Every relative import, also of a type, names a file.
const isFile = path => existsSync(path) && statSync(path).isFile()
const broken = ['hooks', 'hooks/band', 'types'].flatMap(dir => readdirSync(join(ROOT, dir)).filter(f => /\.(tsx?|mjs)$/.test(f)).flatMap(file =>
  [...readFileSync(join(ROOT, dir, file), 'utf8').matchAll(/ from '(\.[^'\n]+)'/g)].map(m => m[1])
    .filter(path => !['', '.ts', '.tsx', '.d.ts', '/index.d.ts'].some(end => isFile(join(ROOT, dir, path + end)))).map(path => `${dir}/${file}: ${path}`)))
check('every relative import resolves', broken.length === 0, broken.join('; '))

// shortcut: a folder still held by the last detached run is left to the system.
try {
  rmSync(work, { recursive: true, force: true })
} catch {}
console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)
