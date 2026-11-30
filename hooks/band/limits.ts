import type { EngineInterface } from 'claude-code'

import type { Limit } from '../../types'
import { bandDir } from './events'

// The engine reports the limits of this session's own last response only, so each session leaves its reading for the others.
// One file per session, written whole, so two sessions never write the same file. ponytail-band-import.js removes old ones.
// A reading is news when a response was paid for or a figure is in no session's file: without either, the engine may only
// have dropped an expired window or kept old figures past a /clear, and those must keep their time. Dated when news.
export async function saveReading($: EngineInterface, limits: readonly Limit[], paid: boolean): Promise<Limit[]> {
  if (limits.length === 0) return []
  const known = paid ? [] : await readings($)
  if (!paid && limits.every(l => known.some(x => x.kind === l.kind && x.percentUsed === l.percentUsed && x.resetsAt === l.resetsAt))) return [...limits]
  const session = (await $.session.id()).slice(0, 8).replace(/[^\w-]/g, '_')
  const at = await $.clock.now()
  // A reading that cannot be saved is still this session's newest.
  await $.fs.write(`${await bandDir($)}/limits-${session}.json`, JSON.stringify({ at, limits })).catch(() => undefined)
  return limits.map(l => ({ ...l, at }))
}

// Of two figures of one limit the later reading wins. An undated one only fills a limit nothing else has.
export function mergeLimits(have: readonly Limit[], others: readonly Limit[]): Limit[] {
  const newest = new Map(have.map(l => [l.kind, l]))
  for (const l of others) {
    const held = newest.get(l.kind)
    if (held === undefined || (l.at ?? 0) > (held.at ?? 0)) newest.set(l.kind, l)
  }
  return [...newest.values()]
}

// Every dated figure of every session's file.
async function readings($: EngineInterface): Promise<Limit[]> {
  const dir = await bandDir($)
  const files = (await $.fs.list(dir).catch(() => [])).filter(f => f.kind === 'file' && /^limits-[\w-]+\.json$/.test(f.name))
  const texts = await Promise.all(files.map(f => $.fs.read(`${dir}/${f.name}`).catch(() => '')))
  const found: Limit[] = []
  for (const text of texts) {
    // A file that is unreadable or caught half written is skipped.
    try {
      const { at, limits } = JSON.parse(text as string)
      for (const l of limits) {
        if (typeof at === 'number' && typeof l.percentUsed === 'number') found.push({ ...l, at })
      }
    } catch {}
  }
  return found
}

// `have` with the newer readings of the session files over it.
export async function newestLimits($: EngineInterface, have: readonly Limit[]): Promise<Limit[]> {
  return mergeLimits(have, await readings($))
}
