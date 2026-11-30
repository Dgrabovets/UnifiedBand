import { expect, test } from 'claude-code/testing'

import { boardHtml, tasksFrom } from '../hooks/band/board'
import { resume, upsertCsv } from '../hooks/band/metrics'

const CSV = [
  'key,started,project,name,cost_usd,turns,agent_minutes,tokens_total,tokens_output,reuse_pct,reused,new,callers_open,tests,level,model',
  's1-1,2026-11-10 10:00,D:\\Repos\\Steward,Fix it,1.5,10,12,1000,100,50,1,2,0,passed,ultra,claude-sonnet-5-5',
  's2-2,0.32,D:\\Repos\\Old,Broken row,1,1,1,1,1,,0,0,0,,ultra,',
].join('\n')

test('tasksFrom keeps the folder name and drops a row without a start time', () => {
  const tasks = tasksFrom(CSV)
  expect(tasks.length).toBe(1)
  expect(tasks[0]?.project).toBe('Steward')
  expect(tasks[0]?.key).toBe('s1-1')
})

test('the page has every section, the grouped buttons, the export dialog and no session table', () => {
  const html = boardHtml(tasksFrom(CSV), Date.UTC(2026, 10, 19))
  for (const id of ['projects', 'context', 'reuse', 'router', 'plans', 'runs', 'extras']) expect(html.includes(`id="sec-${id}"`)).toBe(true)
  expect(html.includes('id="export-json"')).toBe(false)
  for (const id of ['copy-summary', 'export-all', 'share', 'export-dialog']) expect(html.includes(`id="${id}"`)).toBe(true)
  for (const id of ['overview', 'context', 'reuse', 'router', 'plans', 'runs', 'extras']) expect(html.includes(`data-page="${id}"`)).toBe(true)
  for (const id of ['export-go', 'picker', 'share-menu', 'with-titles', 'export-all-sections']) expect(html.includes(`id="${id}"`)).toBe(true)
  expect(html.includes('@keyframes bd-rise')).toBe(true)
  for (const name of ['bd-hot', 'bd-confetti', 'bd-reveal', '#card.assemble']) expect(html.includes(name)).toBe(true)
  expect(html.includes('data-motion="rich"')).toBe(true)
  expect(html.includes('id="motion"')).toBe(false)
  expect(html.includes('prefers-reduced-motion')).toBe(true)
  expect(html.includes('data-page="projects"')).toBe(false)
  expect(html.indexOf('id="sec-projects"')).toBeGreaterThan(html.indexOf('data-page="overview"'))
  expect(html.indexOf('id="sec-projects"')).toBeLessThan(html.indexOf('class="card heat"'))
  expect(html.includes('<title>Unified Band</title>')).toBe(true)
  expect(html.includes('ponytail.dev')).toBe(false)
  expect(html.includes('Open ›')).toBe(false)
  expect(html.includes('id="legend"')).toBe(false)
  expect(html.includes('.prow{display:grid')).toBe(true)
  expect(html.includes('id="back"')).toBe(false)
  expect(html.includes('id="rows"')).toBe(false)
  expect(html.includes('Search sessions')).toBe(false)
})

test('the journal, the router log and board.json reach the page as data', () => {
  const html = boardHtml([], 1, { events: [{ t: 'turn', ts: 1 }], audit: [{ ts: 1, parent: 'sonnet' }], config: { projects: { A: { label: 'Sip & Tell' } } } })
  const data = JSON.parse(html.split('<script type="application/json" id="board-data">')[1]?.split('</script>')[0] ?? '{}')
  expect(data.events.length).toBe(1)
  expect(data.audit[0].parent).toBe('sonnet')
  expect(data.config.projects.A.label).toBe('Sip & Tell')
})

test('board.json can rename the dashboard, and the name is escaped', () => {
  const html = boardHtml([], 1, { events: [], audit: [], config: { title: 'My <Board>' } })
  expect(html.includes('<title>My &lt;Board&gt;</title>')).toBe(true)
  expect(html.includes('<title>Unified Band</title>')).toBe(false)
})

test('the projects table tells you when a category is empty', () => {
  expect(boardHtml([], 1, { events: [], audit: [], config: {} }).includes('No projects in this category.')).toBe(true)
})

const ratio = (a: string, b: string) => {
  const light = (hex: string) => {
    const [r, g, bl] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (bl ?? 0)
  }
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x)
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05)
}
// Six digits for either spelling of a color.
const long = (hex: string) => (hex.length === 3 ? [...hex].map(c => c + c).join('') : hex)

test('muted and faint text reach 4.5:1 on the page and card colors of both themes', () => {
  const html = boardHtml([], 1)
  for (const theme of ['dark', 'light']) {
    const rule = html.match(new RegExp(`color-scheme:${theme};--bg:[^'}\`]+`))?.[0] ?? ''
    const colors = (name: string) => [...(rule.match(new RegExp(`--${name}:([^;]+)`))?.[1] ?? '').matchAll(/#([0-9a-f]{3,6})/g)].map(m => long(m[1] ?? ''))
    const backgrounds = ['bg', 'panel', 'card', 'track'].flatMap(colors)
    expect(backgrounds.length).toBeGreaterThan(3)
    for (const text of ['muted', 'faint']) {
      for (const back of backgrounds) expect([theme, text, back, ratio(colors(text)[0] ?? '', back) >= 4.5]).toEqual([theme, text, back, true])
    }
  }
  // The share card draws its own greys on a dark poster.
  for (const grey of [...html.matchAll(/fill="#([0-9a-f]{6})">measured in/g)]) expect(ratio(grey[1] ?? '', '070707')).toBeGreaterThan(4.49)
})

test('the router legend names the picks, and CSV cells go through the guard', () => {
  const html = boardHtml([], 1)
  for (const words of ['Picked yours', 'Picked dearer', 'Picked cheaper']) expect(html.includes(words)).toBe(true)
  // The page's own calls, not the functions' definitions: the CSV cells are guarded and every export masks names.
  for (const call of ['v = String(guardCell(v))', 'return nameMap(', '), CFG) }', 'maskTree(exportOf(id), m)', 'out = maskTree(out, m); out.config = maskTree(CFG, m, true)']) expect([call, html.includes(call)]).toEqual([call, true])
  for (const words of ['Sent up', 'Sent down', 'Stayed:']) expect(html.includes(words)).toBe(false)
})

test('on a phone the decisions table scrolls by itself and the share menu stays on screen', () => {
  const html = boardHtml([], 1)
  expect(html).toMatch(/@media \(max-width:640px\)\{[^@]*\.dt\{display:block;overflow-x:auto\}/)
  expect(html).toMatch(/@media \(max-width:520px\)\{\.picker\.share \.menu\{left:0;right:auto\}\}/)
})

test('a name that starts like a formula survives the ledger', () => {
  const row = { key: 's1-9', started: '2026-11-10 10:00', project: '=proj', name: '=HYPERLINK("x")', cost: 1, turns: 1, agentMs: 0, tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, reuse: null, reused: 0, created: 0, callersOpen: 0, tests: '', level: 'ultra', model: '' }
  const csv = upsertCsv('', row as never)
  expect(csv.includes(`'=proj`)).toBe(true)
  expect(csv.includes(`"'=HYPERLINK`)).toBe(true)
  const [task] = tasksFrom(csv)
  expect([task?.project, task?.name]).toEqual(['=proj', '=HYPERLINK("x")'])
  const band = { name: '', model: '', busyMs: 0, tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } }
  expect(resume(band as never, csv, 's1-9').name).toBe('=HYPERLINK("x")')
})

test('a name with its own apostrophe, and a cell opening with a tab, survive the ledger', () => {
  const base = { key: 's1-9', started: '2026-11-10 10:00', cost: 1, turns: 1, agentMs: 0, tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, reuse: null, reused: 0, created: 0, callersOpen: 0, tests: '', level: 'ultra', model: '' }
  for (const name of ["'=x", "'-draft", '\t=cmd', "'quoted'"]) {
    const csv = upsertCsv('', { ...base, project: 'p', name } as never)
    expect([name, tasksFrom(csv)[0]?.name]).toEqual([name, name])
  }
  expect(upsertCsv('', { ...base, project: 'p', name: '\t=cmd' } as never).includes("'\t=cmd")).toBe(true)
})
