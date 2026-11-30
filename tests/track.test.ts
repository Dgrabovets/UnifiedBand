import { expect, mock, test } from 'claude-code/testing'

// The world under the mod for the tracking hooks: what they write to the band's state.
const world = (on: any, files: Record<string, string> = {}, root: () => string = () => '/work/proj') => {
  const state = new Map<string, any>()
  mock.clock(on, { now: 1 })
  on('env.get', (_: unknown, e: { name: string }) => ({ value: ({ CLAUDE_CONFIG_DIR: '/cfg', XDG_CONFIG_HOME: '/xdg' } as Record<string, string>)[e.name] }))
  on('state.get', (_: unknown, e: { key: string }) => ({ value: { value: state.get(e.key), version: 1 } }))
  on('state.set', (_: unknown, e: { key: string; value: unknown }) => (state.set(e.key, e.value), { value: { isSet: true, version: 2 } }))
  // The engine hands a hook the path resolved for this machine: on Windows with a drive and backslashes.
  on('fs.read', (_: unknown, e: { path: string }) => ({ value: files[e.path.replace(/\\/g, '/').replace(/^[A-Za-z]:/, '')] ?? '' }))
  on('fs.exists', () => ({ value: false }))
  on('fs.list', () => ({ value: [] }))
  on('fs.write', () => ({ value: undefined }))
  on('session.id', () => ({ value: 'abcdef12' }))
  on('session.root', () => ({ value: root() }))
  on('session.cwd', () => ({ value: root() }))
  on('session.repo', () => ({ value: null }))
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }))
  return state
}

test('a test run counts from Bash and PowerShell, but not one left in the background', async ($, on) => {
  const state = world(on)
  on('tool.call', () => ({ result: {}, text: '3 passed' }) as never)
  const call = (tool: string, extra: object = {}) => $.tool.call({ tool, command: 'npm test', ...extra } as never)
  for (const tool of ['Bash', 'PowerShell']) {
    state.clear()
    await call(tool, { run_in_background: true })
    expect([tool, state.get('band')]).toEqual([tool, undefined])
    await call(tool)
    expect([tool, state.get('band')?.tests]).toEqual([tool, { state: 'pass', passed: 3 }])
  }
})

// The flag's name as ponytail-runtime.js gives it: the SHA-256 of path.normalize(project dir).
const FLAGS = [
  ['/work/proj', '/work/proj'],
  ['C:/work/proj', 'C:\\work\\proj'],
] as const

test('the band reads the level of its own project, not the flag every session shares', async ($, on) => {
  const files: Record<string, string> = { '/cfg/.ponytail-active': 'ultra' }
  for (const [, normalized] of FLAGS) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized))
    files[`/cfg/ponytail-modes/${[...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')}`] = 'lite'
  }
  let root = ''
  const state = world(on, files, () => root)
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  for (const [given, expected] of [[FLAGS[0][0], 'lite'], [FLAGS[1][0], 'lite'], ['/work/other', 'off']] as const) {
    root = given
    state.clear()
    await $.session.start({ cwd: given, surface: 'desktop', isInteractive: true })
    expect([given, state.get('band')?.level]).toEqual([given, expected])
  }
})

test('a message from another agent does not name the task', async ($, on) => {
  const state = world(on)
  on('prompt.submit', (_: unknown, e: { text: string }) => ({ text: e.text }))
  await $.prompt.submit({ text: '<agent-message from="x">report</agent-message>', origin: { kind: 'unclassified' } } as never)
  expect(state.get('band')?.name ?? '').toBe('')
  await $.prompt.submit({ text: 'fix the dialog', origin: { kind: 'composer' } } as never)
  expect(state.get('band')?.name).toBe('fix the dialog')
})
