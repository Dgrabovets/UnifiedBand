// Edge-case checks for the built-in router hooks, run the way hooks.json runs them: bad input, UTF-8,
// rotation, concurrent appends, opt-outs and the conflict guard, and the latency of one hook.
// Needs only Node. Usage: node scripts/router-edge.mjs [plugin root, default: this repository]
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = process.argv[2] ?? resolve(dirname(fileURLToPath(import.meta.url)), '..')
const work = mkdtempSync(join(tmpdir(), 'router-edge-'))
// Nothing here may read the owner's own config, rules or router settings.
for (const name of Object.keys(process.env)) if (name.startsWith('CC_ROUTER_') || name === 'CLAUDE_PROJECT_DIR') delete process.env[name]
Object.assign(process.env, { HOME: work, USERPROFILE: work, XDG_CONFIG_HOME: join(work, 'xdg'), CLAUDE_CONFIG_DIR: join(work, 'cfg') })
const cmd = ev => `node -e "require(require('path').join(process.env.CLAUDE_PLUGIN_ROOT.split(String.fromCharCode(92)).join('/'), 'hooks/router-hook.js'))" ${ev}`
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`)
}

function run(ev, input, env = {}, cwd = work) {
  const cache = env.CC_ROUTER_CACHE_DIR
  const t0 = Date.now()
  const r = spawnSync(cmd(ev), { shell: true, input: Buffer.isBuffer(input) ? input : Buffer.from(input, 'utf8'), cwd, timeout: 20000, env: { ...process.env, CLAUDE_PLUGIN_ROOT: ROOT, CLAUDE_CONFIG_DIR: join(work, 'cfg'), ANTHROPIC_MODEL: 'claude-opus-5-5', ...env } })
  return { status: r.status, out: r.stdout.toString('utf8'), err: r.stderr.toString('utf8'), ms: Date.now() - t0, cache }
}
const payload = (o = {}) => JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: 's1', cwd: work, permission_mode: 'default', ...o })
const lines = file => (existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean) : [])

// 1. Bad input never blocks and never prints.
{
  const cache = join(work, 'c1')
  for (const [name, input] of [['empty', ''], ['not json', 'not json'], ['array', '[]'], ['null', 'null'], ['number', '42'], ['truncated', '{"prompt": "hel'], ['binary', Buffer.from([0, 255, 254, 1, 2, 3])], ['no prompt field', payload({ prompt: undefined })], ['prompt is a number', payload({ prompt: 5 })], ['prompt is null', payload({ prompt: null })], ['huge prompt', payload({ prompt: 'refactor the module '.repeat(300000) })]]) {
    const r = run('prompt', input, { CC_ROUTER_CACHE_DIR: cache })
    check(`bad input: ${name}`, r.status === 0 && r.err === '' && (name === 'huge prompt' || r.out === ''), `exit ${r.status} stderr ${JSON.stringify(r.err.slice(0, 80))} ${r.ms}ms`)
  }
  for (const ev of ['pre-agent', 'post-agent', 'subagent', 'reconcile']) {
    for (const input of ['', 'junk', '{}', '[]', JSON.stringify({ session_id: 'x', tool_name: 'Agent' })]) {
      const r = run(ev, input, { CC_ROUTER_CACHE_DIR: cache })
      check(`bad input to ${ev}: ${JSON.stringify(input).slice(0, 30)}`, r.status === 0 && r.err === '' && r.out === '')
    }
  }
  const bad = lines(join(cache, 'audit.jsonl')).filter(l => { try { JSON.parse(l); return false } catch { return true } })
  check('audit log has no broken lines after bad input', bad.length === 0, `${lines(join(cache, 'audit.jsonl')).length} lines`)
}

// 2. Non-English text through the real pipe as UTF-8.
{
  const cache = join(work, 'c2')
  const cases = [
    ['Перепиши весь модуль платежей на новую архитектуру и добавь тесты для всех веток', 'complex'],
    ['Переименуй переменную x в y', 'trivial-ish'],
    ['请重构整个支付模块并为所有分支添加测试', 'cjk'],
    ['Refactor the whole payment module and add tests for every branch', 'ascii twin'],
  ]
  for (const [i, [prompt, label]] of cases.entries()) {
    const r = run('prompt', payload({ prompt, session_id: 'u' + i }), { CC_ROUTER_CACHE_DIR: cache })
    const row = lines(join(cache, 'audit.jsonl')).map(l => JSON.parse(l)).find(l => l.session_id === 'u' + i)
    check(`utf-8 prompt (${label})`, r.status === 0 && row?.decision, row ? `tier ${row.decision.tier}, model ${row.decision.model}, ${row.decision.reason}` : 'no row')
    if (label === 'cjk') check('a Chinese task is read like its English twin', row?.decision.tier === 'complex' && row.decision.model === 'opus')
  }
}

// 3. Rotation keeps the log small and its lines whole.
{
  const cache = join(work, 'c3')
  for (let i = 0; i < 60; i++) run('prompt', payload({ prompt: `refactor the billing module part ${i} and add tests across the repo`, session_id: 'r' + (i % 3) }), { CC_ROUTER_CACHE_DIR: cache, CC_ROUTER_AUDIT_MAX_BYTES: '6000' })
  const files = readdirSync(cache).filter(f => f.startsWith('audit'))
  const size = statSync(join(cache, 'audit.jsonl')).size
  const broken = files.flatMap(f => lines(join(cache, f)).filter(l => { try { JSON.parse(l); return false } catch { return true } }))
  check('rotation: live log stays near the limit', size < 6000 + 2500, `${size} bytes, files: ${files.join(', ')}`)
  check('rotation: no broken lines in any file', broken.length === 0, `${broken.length} broken`)
}

// 4. Many hooks at the same moment append whole lines and lose none.
{
  const cache = join(work, 'c4')
  const N = 24
  await Promise.all(Array.from({ length: N }, (_, i) => new Promise(res => {
    const p = spawn(cmd('prompt'), { shell: true, cwd: work, env: { ...process.env, CLAUDE_PLUGIN_ROOT: ROOT, CLAUDE_CONFIG_DIR: join(work, 'cfg'), CC_ROUTER_CACHE_DIR: cache, ANTHROPIC_MODEL: 'claude-opus-5-5' } })
    p.stdin.end(payload({ prompt: `implement feature number ${i} across the whole codebase with tests`, session_id: 'p' + i }))
    p.on('close', res)
  })))
  const ls = lines(join(cache, 'audit.jsonl'))
  const ok = ls.filter(l => { try { JSON.parse(l); return true } catch { return false } })
  check('concurrent appends: every hook wrote one whole line', ls.length === N && ok.length === N, `${ok.length} whole of ${ls.length} lines for ${N} hooks`)
}

// 5. Opt-outs and overrides do what the README says.
{
  const cache = join(work, 'c5')
  const env = { CC_ROUTER_CACHE_DIR: cache }
  const ask = (prompt, extra = {}, e = env, cwd = work) => run('prompt', payload({ prompt, ...extra }), e, cwd)
  const forced = ask('#model=haiku add a comment to the readme', { session_id: 'o1' })
  check('#model=haiku injects the unified-band worker', forced.out.includes('unified-band:router-haiku'), forced.out.slice(0, 160).replace(/\n/g, ' '))
  const off = ask('#noroute refactor everything in the repo and add tests', { session_id: 'o2' })
  check('#noroute injects nothing', off.out === '' && off.status === 0)
  const dis = ask('refactor everything in the repo and add tests', { session_id: 'o3' }, { ...env, CC_ROUTER_DISABLE: '1' })
  check('CC_ROUTER_DISABLE=1 injects nothing and logs nothing new', dis.out === '' && !lines(join(cache, 'audit.jsonl')).some(l => l.includes('"o3"')))
  const proj = join(work, 'proj')
  mkdirSync(join(proj, '.claude'), { recursive: true })
  writeFileSync(join(proj, '.claude', 'router.json'), JSON.stringify({ disabled: true }))
  const rj = ask('refactor everything in the repo and add tests', { session_id: 'o4', cwd: proj }, env, proj)
  check('router.json {"disabled": true} injects nothing', rj.out === '' && rj.status === 0)
  const bad = join(work, 'projbad')
  mkdirSync(join(bad, '.claude'), { recursive: true })
  writeFileSync(join(bad, '.claude', 'router.json'), '{ not json')
  const rb = ask('refactor everything in the repo and add tests', { session_id: 'o5', cwd: bad }, env, bad)
  check('a broken router.json does not break the hook', rb.status === 0 && rb.err === '', `exit ${rb.status}`)
  const plan = ask('plan how to migrate the database and then update all callers', { session_id: 'o6', permission_mode: 'plan' })
  check('plan mode still answers with exit 0', plan.status === 0, plan.out ? plan.out.slice(0, 100).replace(/\n/g, ' ') : '(silent)')
  // The original plugin enabled in the user's settings: the built-in hooks step back.
  const cfg = join(work, 'cfg2')
  mkdirSync(cfg, { recursive: true })
  writeFileSync(join(cfg, 'settings.json'), JSON.stringify({ enabledPlugins: { 'auto-model-router@auto-model-router-mp': true } }))
  const both = ask('refactor everything in the repo and add tests', { session_id: 'o7' }, { ...env, CLAUDE_CONFIG_DIR: cfg })
  check('original plugin enabled: built-in router steps back', both.out === '' && !lines(join(cache, 'audit.jsonl')).some(l => l.includes('"o7"')))
  writeFileSync(join(cfg, 'settings.json'), JSON.stringify({ enabledPlugins: { 'auto-model-router@auto-model-router-mp': false } }))
  const off2 = ask('refactor everything in the repo and add tests', { session_id: 'o8' }, { ...env, CLAUDE_CONFIG_DIR: cfg })
  check('original plugin disabled: built-in router works', lines(join(cache, 'audit.jsonl')).some(l => l.includes('"o8"')))
}

// A worker's SubagentStop: one row, a second one only after the worker went on and its totals grew.
{
  const cache = join(work, 'c7')
  const transcript = join(work, 'agent-w1.jsonl')
  const reply = (id, output) => JSON.stringify({ type: 'assistant', message: { id, model: 'claude-sonnet-5-5', usage: { input_tokens: 1, output_tokens: output } } })
  const stop = () => run('subagent', JSON.stringify({ agent_type: 'unified-band:router-sonnet', agent_id: 'w1', session_id: 's1', agent_transcript_path: transcript }), { CC_ROUTER_CACHE_DIR: cache })
  const rows = () => lines(join(cache, 'audit.jsonl')).map(l => JSON.parse(l))
  writeFileSync(transcript, reply('m1', 10))
  const first = stop()
  check('a finished worker is recorded', first.status === 0 && first.err === '' && rows().length === 1 && rows()[0].usage.tokens_out === 10)
  writeFileSync(transcript, `${reply('m1', 10)}\n${reply('m2', 5)}`)
  stop()
  check('a continued worker gets a new row with its larger totals', rows().length === 2 && rows()[1].usage.tokens_out === 15)
  stop()
  check('a stop with nothing new adds no row', rows().length === 2)
}

// The first prompt of a session: an order needs a model the machine can name.
{
  const cache = join(work, 'c8')
  const cfg = join(work, 'cfg8')
  const proj = join(work, 'proj8')
  mkdirSync(cfg, { recursive: true })
  mkdirSync(proj, { recursive: true })
  const env = { CC_ROUTER_CACHE_DIR: cache, CLAUDE_CONFIG_DIR: cfg, ANTHROPIC_MODEL: '', CLAUDE_PROJECT_DIR: proj }
  const ask = (session_id, prompt, extra = {}) => run('prompt', payload({ prompt, session_id, cwd: proj, ...extra }), env, proj)
  const light = 'fix the typo in the README title'
  const logged = id => lines(join(cache, 'audit.jsonl')).map(l => JSON.parse(l)).find(r => r.session_id === id)
  const unknown = ask('g1', light)
  check('unknown session model: no order and no row', unknown.status === 0 && unknown.out === '' && !logged('g1'))
  check('unknown session model: #model= is still obeyed', ask('g2', `#model=haiku ${light}`).out.includes('router-haiku'))
  writeFileSync(join(cfg, 'settings.json'), JSON.stringify({ model: 'sonnet' }))
  const set = ask('g3', light)
  check('configured sonnet: no order for the model already in use', set.out === '' && logged('g3')?.decision.parent === 'sonnet')
  writeFileSync(join(cfg, 'settings.json'), JSON.stringify({ model: 'opus' }))
  check('configured opus: a light task is ordered down', ask('g4', light).out.includes('router-sonnet'))
  const transcript = join(work, 'g5.jsonl')
  writeFileSync(transcript, JSON.stringify({ type: 'assistant', message: { id: 'm', model: 'claude-sonnet-5-5', usage: { input_tokens: 1 } } }) + '\n')
  check('the transcript wins over the settings', ask('g5', light, { transcript_path: transcript }).out === '' && logged('g5')?.decision.parent === 'sonnet')
  // The module's note of the live model: here the settings and the last reply both say Opus.
  const opusReply = join(work, 'g6.jsonl')
  writeFileSync(opusReply, JSON.stringify({ type: 'assistant', message: { id: 'm', model: 'claude-opus-5-5', usage: { input_tokens: 1 } } }) + '\n')
  mkdirSync(join(cache, 'sessions'), { recursive: true })
  const note = (id, at) => writeFileSync(join(cache, 'sessions', `${id}.json`), JSON.stringify({ live: { model: 'claude-sonnet-5-5', at } }))
  note('g6', Date.now())
  check('the live model wins: no order for the model just picked', ask('g6', light, { transcript_path: opusReply }).out === '' && logged('g6')?.decision.parent === 'sonnet')
  note('g7', Date.now() - 3600000)
  check('an old note of the live model is ignored', ask('g7', light, { transcript_path: opusReply }).out.includes('router-sonnet'))
}

// A router worker on Opus or Fable that costs more than the session's model: the user is asked.
{
  const cache = join(work, 'c9')
  const cfg = join(work, 'cfg9')
  const proj = join(work, 'proj9')
  mkdirSync(join(proj, '.claude'), { recursive: true })
  mkdirSync(cfg, { recursive: true })
  const env = { CC_ROUTER_CACHE_DIR: cache, CLAUDE_CONFIG_DIR: cfg, ANTHROPIC_MODEL: 'claude-sonnet-5-5', CLAUDE_PROJECT_DIR: proj, CLAUDE_CODE_ENTRYPOINT: 'cli' }
  let calls = 0
  const start = (session_id, worker, { model, e = {}, ...extra } = {}) => {
    const id = `g${++calls}`
    const r = run('pre-agent', JSON.stringify({ session_id, cwd: proj, tool_name: 'Agent', tool_use_id: id, tool_input: { subagent_type: `unified-band:router-${worker}`, model }, ...extra }), { ...env, ...e }, proj)
    let answer = null
    try {
      answer = JSON.parse(r.out).hookSpecificOutput
    } catch {}
    return { ...r, answer, asked: answer?.permissionDecision === 'ask', quiet: r.status === 0 && r.out === '' && r.err === '', marked: existsSync(join(cache, 'agent-marks', `${id}.ts`)) }
  }
  const say = (session_id, prompt) => run('prompt', payload({ session_id, prompt, cwd: proj }), env, proj)
  const first = start('a1', 'opus')
  check('guard: a Sonnet session is asked before an Opus worker, and both models are named', first.asked && first.answer.hookEventName === 'PreToolUse' && /Opus/.test(first.answer.permissionDecisionReason) && /Sonnet/.test(first.answer.permissionDecisionReason), first.out.trim().slice(0, 220))
  check('guard: the start time is still written when it asks', first.marked)
  check('guard: latency fits the 2 s limit', first.ms < 1500, `${first.ms} ms`)
  say('a2', 'plan step two #model=opus please')
  check('guard: no question when this prompt tagged the model', start('a2', 'opus').quiet)
  check('guard: a tag for another model does not count', start('a2', 'fable').asked)
  say('a2', 'go on')
  check('guard: a tag of an earlier prompt does not count, also after a too short prompt', start('a2', 'opus').asked)
  say('a3', 'go #model=opus')
  check('guard: a tag in a too short prompt counts', start('a3', 'opus').quiet)
  say('a3', '<task-notification>done #model=opus</task-notification>')
  check('guard: a harness event leaves the tag of the prompt before it', start('a3', 'opus').quiet)
  say('a13', '<task-notification>done #model=opus</task-notification>')
  check('guard: a harness event carries no tag of its own', start('a13', 'opus').asked)
  check('guard: the desktop app is asked', start('a14', 'opus', { e: { CLAUDE_CODE_ENTRYPOINT: 'claude-desktop' } }).asked)
  for (const entry of ['sdk-cli', 'sdk-ts', 'sdk-py']) check(`guard: nobody can answer under ${entry}, so nothing is asked`, start('a14', 'opus', { e: { CLAUDE_CODE_ENTRYPOINT: entry } }).quiet)
  check('guard: no question in a mode that turns a question into a refusal', start('a14', 'opus', { permission_mode: 'dontAsk' }).quiet)
  say('a4', '#model=opus first #model=fable second step of the plan')
  check('guard: every tag of the prompt counts', start('a4', 'opus').quiet && start('a4', 'fable').quiet)
  check('guard: a Sonnet worker raised to Fable asks', start('a5', 'sonnet', { model: 'fable' }).asked)
  check('guard: an Opus worker lowered to Haiku does not ask', start('a5', 'opus', { model: 'haiku' }).quiet)
  check('guard: a dearer Sonnet worker is not asked about', start('a5', 'sonnet', { e: { ANTHROPIC_MODEL: 'haiku' } }).quiet)
  check('guard: an Opus session starts an Opus worker unasked', start('a6', 'opus', { e: { ANTHROPIC_MODEL: 'opus' } }).quiet)
  check('guard: an Opus session is asked before a Fable worker', start('a6', 'fable', { e: { ANTHROPIC_MODEL: 'opus' } }).asked)
  check('guard: an unknown session model means no question', start('a7', 'opus', { e: { ANTHROPIC_MODEL: '' } }).quiet)
  const native = run('pre-agent', JSON.stringify({ session_id: 'a7', cwd: proj, tool_name: 'Agent', tool_use_id: 'n1', tool_input: { subagent_type: 'general-purpose', model: 'opus' } }), env, proj)
  check('guard: a native agent is not asked about', native.status === 0 && native.out === '')
  check('guard: shadow mode by environment', start('a8', 'opus', { e: { CC_ROUTER_SHADOW: '1' } }).quiet)
  check('guard: CC_ROUTER_DISABLE', start('a8', 'opus', { e: { CC_ROUTER_DISABLE: '1' } }).quiet)
  for (const [name, config] of [['shadow', { shadow: true }], ['disabled', { disabled: true }]]) {
    writeFileSync(join(proj, '.claude', 'router.json'), JSON.stringify(config))
    check(`guard: router.json ${name}`, start('a8', 'opus').quiet)
  }
  rmSync(join(proj, '.claude', 'router.json'))
  writeFileSync(join(cfg, 'settings.json'), JSON.stringify({ enabledPlugins: { 'auto-model-router@mp': true } }))
  check('guard: the original plugin enabled', start('a8', 'opus').quiet)
  rmSync(join(cfg, 'settings.json'))
  say('a9', '#noshift run the plan')
  check('guard: a #noshift prompt', start('a9', 'opus').quiet)
  // The session's model: the live note of this prompt, unless the transcript holds a newer reply.
  const transcript = join(work, 'a10.jsonl')
  const reply = (model, at) => writeFileSync(transcript, JSON.stringify({ type: 'assistant', timestamp: new Date(at).toISOString(), message: { id: 'm', model, usage: { input_tokens: 1 } } }) + '\n')
  const noted = (id, model) => {
    mkdirSync(join(cache, 'sessions'), { recursive: true })
    writeFileSync(join(cache, 'sessions', `${id}.json`), JSON.stringify({ live: { model, at: Date.now() } }))
    say(id, 'run the plan now please')
  }
  reply('claude-sonnet-5-5', Date.now() - 600000)
  check('guard: the transcript names the model before the settings', start('a10', 'opus', { e: { ANTHROPIC_MODEL: 'opus' }, transcript_path: transcript }).asked)
  noted('a11', 'claude-opus-5-5')
  check('guard: the live note of this prompt wins over an older reply', start('a11', 'opus', { transcript_path: transcript }).quiet)
  reply('claude-sonnet-5-5', Date.now() + 60000)
  check('guard: a reply newer than the note wins', start('a11', 'opus', { transcript_path: transcript }).asked)
  writeFileSync(join(cache, 'sessions', 'a12.json'), '{ broken')
  const broken = start('a12', 'opus')
  check('guard: a broken session file blocks nothing', broken.status === 0 && broken.err === '')
}

// #label= saves the prompt for the eval set and changes nothing else.
{
  const cache = join(work, 'c10')
  const env = { CC_ROUTER_CACHE_DIR: cache }
  const base = 'fix the typo in the README title'
  const forms = [base, `#label=haiku ${base}`, `${base} #label=haiku`, `${base}\n#label=haiku`]
  const results = forms.map((prompt, i) => {
    const r = run('prompt', payload({ prompt, session_id: 'b' + i }), env)
    const row = JSON.parse(lines(join(cache, 'audit.jsonl')).at(-1))
    return JSON.stringify([row.prompt_sha, row.outcome, { ...row.decision, decision_id: 0 }, r.out.replace(/r_\w+/, '')])
  })
  check('#label= does not change the decision or the order, at the start, the end or on its own line', new Set(results).size === 1, [...new Set(results)].join(' | ').slice(0, 300))
  const labels = () => lines(join(cache, 'labels.jsonl')).map(l => JSON.parse(l))
  check('#label= saves the prompt without the tag, and its label', labels().length === 3 && labels().every(l => l.label === 'haiku' && !l.prompt.includes('#label') && Object.keys(l).join() === 'label,prompt') && labels()[0].prompt === base, JSON.stringify(labels()).slice(0, 200))
  run('prompt', payload({ prompt: '#label=opus go', session_id: 'b8' }), env)
  check('#label= keeps a too short prompt too', labels().at(-1)?.prompt === 'go' && labels().at(-1)?.label === 'opus')
  run('prompt', payload({ prompt: '<task-notification>x #label=opus</task-notification>', session_id: 'b9' }), env)
  const files = readdirSync(cache, { recursive: true }).filter(f => statSync(join(cache, f)).isFile())
  check('no other prompt text is stored, and nothing from a harness event', labels().length === 4 && files.filter(f => readFileSync(join(cache, f), 'utf8').includes('README title')).join() === 'labels.jsonl', files.join())
  const cli = spawnSync('node', [join(ROOT, 'hooks', 'router-cli.js'), 'classify', '#label=haiku', 'go', 'now'], { encoding: 'utf8', env: { ...process.env, ...env } })
  check('router-cli ignores the label too', cli.stdout.startsWith('Skipped'), cli.stdout.slice(0, 80))
  const before = labels().length
  for (const prompt of ['the README says add `#label=opus` to a prompt, explain it', 'she wrote "#label=haiku" in the chat and nothing happened']) run('prompt', payload({ prompt, session_id: 'b20' }), env)
  check('#label= quoted inside a sentence saves nothing', labels().length === before)
  const proj = join(work, 'proj10')
  mkdirSync(join(proj, '.claude'), { recursive: true })
  const secret = () => run('prompt', payload({ prompt: '#label=opus a private line', session_id: 'b21', cwd: proj }), { ...env, CLAUDE_PROJECT_DIR: proj }, proj)
  writeFileSync(join(proj, '.claude', 'router.json'), '{"disabled": true}')
  secret()
  check('#label= saves nothing where router.json disables the router', labels().length === before)
  rmSync(join(proj, '.claude', 'router.json'))
  for (const name of ['CC_ROUTER_CACHE_DIR', 'CLAUDE_CONFIG_DIR']) {
    writeFileSync(join(proj, '.claude', 'settings.json'), JSON.stringify({ env: { [name]: proj } }))
    secret()
    check(`#label= saves nothing where a project's settings set ${name}`, labels().length === before)
  }
  rmSync(join(proj, '.claude', 'settings.json'))
  secret()
  check('#label= saves again once the project sets neither', labels().length === before + 1)
}

// The judge's verdict, left by the band's module in the session file: obeyed only fresh and for the same prompt.
{
  const cache = join(work, 'c11')
  const { promptKey } = await import(pathToFileURL(join(ROOT, 'hooks', 'router-core.mjs')))
  const unsure = 'zebra stripes everywhere'
  mkdirSync(join(cache, 'sessions'), { recursive: true })
  const ask = (id, judge, e = {}) => {
    writeFileSync(join(cache, 'sessions', `${id}.json`), JSON.stringify({ judge }))
    return run('prompt', payload({ prompt: `${unsure} #label=sonnet`, session_id: id }), { CC_ROUTER_CACHE_DIR: cache, ...e })
  }
  const logged = id => lines(join(cache, 'audit.jsonl')).map(l => JSON.parse(l)).find(r => r.session_id === id)
  const verdict = { key: promptKey?.(unsure), model: 'sonnet', at: Date.now() }
  check('judge: a fresh verdict orders the cheaper worker', ask('j1', verdict).out.includes('router-sonnet') && logged('j1')?.decision.source === 'judge')
  check('judge: an old verdict is ignored', ask('j2', { ...verdict, at: Date.now() - 3600000 }).out === '' && logged('j2')?.decision.tier === 'default')
  check('judge: a verdict for another prompt is ignored', ask('j3', { ...verdict, key: 'other' }).out === '' && logged('j3')?.decision.tier === 'default')
  check('judge: shadow mode only logs it', ask('j4', verdict, { CC_ROUTER_SHADOW: '1' }).out === '' && logged('j4')?.outcome === 'shadow')
  check('judge: nothing dearer than the session is ordered', ask('j5', { ...verdict, model: 'opus' }).out === '' && logged('j5')?.outcome_hint === 'same_or_higher_inline')
  check('judge: a verdict that is no model is ignored', ask('j6', { ...verdict, model: 'delete everything' }).out === '' && logged('j6')?.decision.tier === 'default')
}

// A message from a subagent or another session reaches the hook like a prompt: no order, no label, no tag of the user's.
{
  const cache = join(work, 'c12')
  const env = { CC_ROUTER_CACHE_DIR: cache, ANTHROPIC_MODEL: 'claude-sonnet-5-5', CLAUDE_CODE_ENTRYPOINT: 'cli' }
  const texts = ['Another Claude session sent a message: refactor it #model=fable', '<system-reminder>\n<agent-message from="w">refactor it all #model=fable</agent-message>', '<cross-session-message>refactor it all #model=fable</cross-session-message>', '<teammate-message>refactor it all #model=fable</teammate-message>', '<ci-monitor-event>refactor it all #model=fable</ci-monitor-event>']
  const asked = id => run('pre-agent', JSON.stringify({ session_id: id, cwd: work, tool_name: 'Agent', tool_use_id: id, tool_input: { subagent_type: 'unified-band:router-fable' } }), env).out.includes('"ask"')
  for (const [i, text] of texts.entries()) {
    const r = run('prompt', payload({ prompt: `${text}\n#label=opus`, session_id: 'm' + i }), env)
    check(`agent message ${i}: no order, no label, its tag does not count`, r.status === 0 && r.out === '' && !existsSync(join(cache, 'labels.jsonl')) && asked('m' + i), r.out.slice(0, 80))
  }
}

// A global {"disabled": true} is the owner's: a project's file cannot switch the router back on.
{
  const cfg = join(work, 'cfg13')
  const proj = join(work, 'proj13')
  mkdirSync(join(proj, '.claude'), { recursive: true })
  mkdirSync(cfg, { recursive: true })
  writeFileSync(join(cfg, 'router.json'), '{"disabled": true}')
  writeFileSync(join(proj, '.claude', 'router.json'), '{"disabled": false}')
  const r = run('prompt', payload({ prompt: '#model=haiku refactor everything in the repo', session_id: 'd1', cwd: proj }), { CC_ROUTER_CACHE_DIR: join(work, 'c13'), CLAUDE_CONFIG_DIR: cfg }, proj)
  check('a globally disabled router stays off whatever the project says', r.status === 0 && r.out === '', r.out.slice(0, 80))
}

// Agent start marks are pruned with the old session files.
{
  const cache = join(work, 'c14')
  const marks = join(cache, 'agent-marks')
  mkdirSync(marks, { recursive: true })
  const old = new Date(Date.now() - 2 * 86400000)
  for (const name of ['old.ts', 'new.ts']) writeFileSync(join(marks, name), '1')
  utimesSync(join(marks, 'old.ts'), old, old)
  run('prompt', payload({ prompt: 'refactor the billing module and add tests', session_id: 'k1' }), { CC_ROUTER_CACHE_DIR: cache })
  check('an old Agent start mark is pruned, a new one stays', String(readdirSync(marks)) === 'new.ts', String(readdirSync(marks)))
}

// The route skill hands the prompt over on stdin, where a shell runs nothing in it.
{
  const input = 'refactor the `touch pwned` module and $(touch pwned2)\nacross the whole repo'
  const r = spawnSync('node', [join(ROOT, 'hooks', 'router-cli.js'), 'classify'], { encoding: 'utf8', input, cwd: work, env: { ...process.env, CC_ROUTER_CACHE_DIR: join(work, 'c15') } })
  check('router-cli reads the prompt from stdin', r.status === 0 && r.stdout.includes('tier') && !r.stdout.startsWith('Skipped'), r.stdout.slice(0, 80))
  const skill = readFileSync(join(ROOT, 'skills', 'route', 'SKILL.md'), 'utf8')
  check('the route skill never puts the prompt on the command line', !skill.includes('classify "<prompt>"') && /classify <<'\w+'/.test(skill))
}

// YAML cuts a plain value at " #" and breaks on ": ", so such a value must be quoted.
{
  const files = [...readdirSync(join(ROOT, 'agents')).map(f => join('agents', f)), ...readdirSync(join(ROOT, 'skills'), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => join('skills', d.name, 'SKILL.md'))]
  const cut = files.flatMap(file => {
    const front = readFileSync(join(ROOT, file), 'utf8').split(/^---\r?$/m)[1] ?? ''
    return front.split(/\r?\n/).filter(line => /^[\w-]+: +[^ "'>|[{]/.test(line) && /\s#|: /.test(line.slice(line.indexOf(':') + 1).trim())).map(line => `${file}: ${line.slice(0, 40)}`)
  })
  check('agent and skill front matter is read whole', files.length > 8 && cut.length === 0, cut.join('; '))
}

// 6. Latency of one hook, cold, as Claude Code pays it on every prompt.
{
  const cache = join(work, 'c6')
  const ms = []
  for (let i = 0; i < 12; i++) ms.push(run('prompt', payload({ prompt: 'rename the variable total to sum in utils.js', session_id: 'l' + i }), { CC_ROUTER_CACHE_DIR: cache }).ms)
  ms.sort((a, b) => a - b)
  check('latency: the prompt hook answers well inside its 5 s limit', ms.at(-1) < 2500, `median ${ms[6]} ms, slowest ${ms.at(-1)} ms`)
  const pre = []
  for (let i = 0; i < 6; i++) pre.push(run('pre-agent', JSON.stringify({ tool_name: 'Agent', tool_use_id: 't' + i, tool_input: { subagent_type: 'general-purpose' } }), { CC_ROUTER_CACHE_DIR: cache }).ms)
  pre.sort((a, b) => a - b)
  check('latency: the Agent pre hook fits its 2 s limit', pre.at(-1) < 1500, `median ${pre[3]} ms, slowest ${pre.at(-1)} ms`)
}

rmSync(work, { recursive: true, force: true })
console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)
