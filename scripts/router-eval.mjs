// How often the router's classifier is right on the prompts tagged with #label=. Reads, prints, writes nothing.
// Needs only Node. Usage: node scripts/router-eval.mjs [labels file, default: labels.jsonl in the router's cache folder]
// The rules of the router.json files that apply to the current folder count; CC_ROUTER_ROUTE_FLOOR sets the floor.
import { createRequire } from 'node:module'

import { mergeConfig } from '../hooks/router-core.mjs'
import { evaluate, formatReport, parseLabels } from '../hooks/router-eval.mjs'

const io = createRequire(import.meta.url)('../hooks/router-io.js')
const file = process.argv[2] ?? io.labelsFile()
const project = io.findProjectConfig(process.cwd())
const config = mergeConfig(project ? io.readJson(project) : {}, io.readJson(io.globalConfigPath()))
const floor = parseFloat(process.env.CC_ROUTER_ROUTE_FLOOR)

console.log(`Labels: ${file}\n`)
console.log(formatReport(evaluate(parseLabels(io.readText(file)), config, Number.isNaN(floor) ? undefined : floor)))
