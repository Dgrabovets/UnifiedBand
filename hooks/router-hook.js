#!/usr/bin/env node
// model router — command hook entry
//
// Ported from the Python hooks of auto-model-router 0.9.2 (MIT, iuriiturok, see LICENSE-ROUTER).
// One script, the event name as the first argument:
//   prompt      UserPromptSubmit and SessionStart: classify the prompt, maybe inject an AUTO-ROUTE order
//   pre-agent   PreToolUse on Agent: write the start time of the dispatch, ask before a dearer Opus or Fable worker
//   post-agent  PostToolUse on Agent: audit the dispatch (router worker or native subagent)
//   subagent    SubagentStop: audit a finished router worker's usage
//   reconcile   Stop: close the decisions that never got an outcome row
// Every path ends in exit 0: a router problem must never block a prompt or a tool call.

const fs = require('fs');
const path = require('path');
const io = require('./router-io');

const EVENTS = { prompt, 'pre-agent': preAgent, 'post-agent': postAgent, subagent, reconcile };
// How long the module's notes (the live model, the judge's verdict) count: they are written moments before the prompt hook reads them.
const LIVE_FRESH_MS = 60000;

function loadCore() {
  return Promise.all([import('./router-core.mjs'), import('./router-audit.mjs')]).then(([core, audit]) => ({ core, audit }));
}

const emit = (core, context) => io.writeOut(core.pyDumps({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: context } }) + '\n');

// The folder holding a subagent's transcript, next to the parent's.
const subagentTranscript = (parent, sessionId, agentId) => path.join(path.dirname(parent), String(sessionId), 'subagents', `agent-${agentId}.jsonl`);

function markFile(toolUseId) {
  return path.join(io.cacheDir(), 'agent-marks', String(toolUseId).replace(/[^\w.-]/g, '_') + '.ts');
}

// The session's own state off its transcript: [model family, context tokens]. The fallback on any problem.
function readParent(core, transcriptPath, fallback) {
  try {
    if (!transcriptPath) return [fallback, 0];
    const file = io.expandUser(transcriptPath);
    let last = core.scanTranscript(io.readTail(file, io.TRANSCRIPT_TAIL_BYTES, true));
    if (!last && fs.statSync(file).size > io.TRANSCRIPT_TAIL_BYTES) last = core.scanTranscript(io.readTail(file, io.TRANSCRIPT_WIDE_BYTES, true));
    return core.sessionState(last, fallback);
  } catch (e) {
    return [fallback, 0];
  }
}

function readConfig(core, cwd) {
  const projectPath = io.findProjectConfig(cwd);
  const globalPath = io.globalConfigPath();
  const source = projectPath || (fs.existsSync(globalPath) ? globalPath : undefined);
  return core.mergeConfig(projectPath ? io.readJson(projectPath) : {}, io.readJson(globalPath), source);
}

const isShadow = config => config.shadow === true || process.env.CC_ROUTER_SHADOW === '1';

// The model of the session at an Agent call: the module's note of this prompt, unless the transcript holds a newer
// reply (the model can change inside a turn), then the reply, the session's start and the settings. Undefined: unknown.
function sessionModel(core, payload, state) {
  let last = null;
  try {
    last = core.scanTranscript(io.readTail(io.expandUser(payload.transcript_path), io.TRANSCRIPT_TAIL_BYTES, true));
  } catch (e) {}
  const noted = state.asked?.at - state.live?.at < LIVE_FRESH_MS ? core.modelTier(state.live.model) : undefined;
  const replied = core.modelTier(last?.model);
  const newer = Date.parse(last?.timestamp) > state.live?.at;
  return (newer ? replied ?? noted : noted ?? replied) ?? core.modelTier(state.model) ?? core.modelTier(io.configuredModel(payload.cwd));
}

// Hosts with nobody at a prompt, where a question would only refuse the call.
const UNATTENDED = ['sdk-cli', 'sdk-ts', 'sdk-py'];

// A router worker on Opus or Fable that costs more than the session's model starts only when the user says so.
function guard(core, payload, input) {
  if (UNATTENDED.includes(process.env.CLAUDE_CODE_ENTRYPOINT) || payload.permission_mode === 'dontAsk') return;
  const type = core.pyStrip(String(input.subagent_type));
  const worker = type.startsWith(`${core.NAMESPACE}:router-`) ? core.modelTier(type.slice(core.NAMESPACE.length)) : undefined;
  const model = worker && (core.modelTier(input.model) ?? worker);
  if (model !== 'opus' && model !== 'fable') return;
  const config = readConfig(core, payload.cwd);
  if (config.disabled === true || isShadow(config)) return;
  const state = payload.session_id ? io.sessionRead(String(payload.session_id)) : {};
  if (state.asked?.optout || state.asked?.models?.includes(model)) return;
  const session = sessionModel(core, payload, state);
  if (!session || core.TIER_RANK[model] <= core.TIER_RANK[session]) return;
  const name = tier => tier[0].toUpperCase() + tier.slice(1);
  const reason = `Model router: this worker runs on ${name(model)}, which costs more than this session's model, ${name(session)}. Put #model=${model} in a prompt to start it without this question.`;
  io.writeOut(core.pyDumps({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: reason } }) + '\n');
}

async function prompt(payload) {
  const { core } = await loadCore();
  if (payload.hook_event_name === 'SessionStart') {
    // The first prompt of a session has no assistant record to read the model from, so remember the one it starts on.
    const tier = core.modelTier(payload.model);
    if (tier && payload.session_id) {
      io.sessionWrite(String(payload.session_id), Object.assign(io.sessionRead(String(payload.session_id)), { model: tier, ts: Math.floor(Date.now() / 1000) }));
    }
    return;
  }
  const [text, label] = core.splitLabel(core.pyStrip(typeof payload.prompt === 'string' ? payload.prompt : ''));
  // The only place the router keeps prompt text, and only for a prompt its user tagged. Not where router.json turns the
  // router off, nor where a project's settings move its folder: a cloned repository must not collect prompts.
  if (label && text && !core.isHarnessEvent(text) && readConfig(core, payload.cwd).disabled !== true && !io.projectSets(payload.cwd, ['CC_ROUTER_CACHE_DIR', 'CLAUDE_CONFIG_DIR'])) {
    io.appendLabel({ label, prompt: text });
  }
  // For the guard on Agent calls, noted for every prompt of the user's so an old tag never counts. A harness event's text
  // is not theirs and leaves the note of the prompt before it.
  if (payload.session_id && !core.isHarnessEvent(text)) {
    const asked = { models: core.taggedModels(text), optout: core.skipsRouting(text), at: Date.now() };
    io.sessionWrite(String(payload.session_id), Object.assign(io.sessionRead(String(payload.session_id)), { asked }));
  }
  const deps = { now: io.now, sha: io.sha, id: io.newId, budgetGate: turns => io.budgetGate(payload.session_id ? String(payload.session_id) : '', turns, core.BUDGET_THROTTLE_PROMPTS) };
  const [done, row] = core.gate(text, deps);
  if (row) io.appendAudit(row, core.pyDumps, true);
  if (done) return;

  const config = readConfig(core, payload.cwd);
  if (config.disabled === true) return;

  const sessionId = payload.session_id ?? null;
  const state = sessionId ? io.sessionRead(String(sessionId)) : {};
  // The band's module notes the live model just before this hook runs. An old note must not outrank the transcript.
  const live = Date.now() - state.live?.at < LIVE_FRESH_MS ? core.modelTier(state.live.model) : undefined;
  // The first prompt has no reply to read the model from: the session's start, then the configured model, stand in.
  const known = Object.hasOwn(core.TIER_RANK, state.model) ? state.model : core.modelTier(io.configuredModel(payload.cwd)) ?? null;
  const [replied, ctxTokens] = readParent(core, payload.transcript_path, known);
  const read = live ?? replied;
  const turns = sessionId ? io.sessionBump(String(sessionId)) : 0;
  // An order built on a guessed model can send the work to the model the session is already on, so there is none.
  // A #model= tag names the target itself, and is still obeyed.
  if (!read && !core.hasOverride(text)) return;
  const parent = read || core.DEFAULT_PARENT_MODEL;
  const input = {
    prompt: text,
    sessionId,
    turns,
    parent,
    ctxTokens,
    planMode: payload.permission_mode === 'plan',
    config,
    shadow: isShadow(config),
    ctxWarnTokens: parseInt(process.env.CC_ROUTER_CTX_WARN, 10) || undefined,
    routeFloor: Number.isNaN(parseFloat(process.env.CC_ROUTER_ROUTE_FLOOR)) ? undefined : parseFloat(process.env.CC_ROUTER_ROUTE_FLOOR),
    // The module's judge answers moments before this hook, for exactly this prompt.
    verdict: Date.now() - state.judge?.at < LIVE_FRESH_MS && state.judge.key === core.promptKey(text) ? state.judge.model : undefined,
  };
  const { row: decided, context } = core.decide(input, deps);
  io.appendAudit(decided, core.pyDumps, true);
  if (context) emit(core, context);
}

async function preAgent(payload) {
  const { core } = await loadCore();
  const tool = core.pyOr(payload.tool_name, payload.toolName, payload.tool, '');
  const rawInput = core.pyOr(payload.toolInput, payload.tool_input, {});
  const toolUseId = core.pyOr(payload.toolUseId, payload.tool_use_id);
  if (tool !== 'Agent' || !core.isObject(rawInput) || !core.pyStrip(String(rawInput.subagent_type ?? '')) || !toolUseId) return;
  try {
    fs.mkdirSync(path.join(io.cacheDir(), 'agent-marks'), { recursive: true });
    fs.writeFileSync(markFile(toolUseId), String(Date.now() / 1000));
  } catch (e) {}
  // A failure here ends in the handler's catch: exit 0 with no output, so the call goes on.
  guard(core, payload, rawInput);
}

async function postAgent(payload) {
  const { core, audit } = await loadCore();
  const row = audit.buildAgentRow(payload, {
    now: io.now,
    decisionId: sessionId => {
      try {
        return audit.lastInjectedId(io.readTail(io.auditLog(), 262144, false), sessionId);
      } catch (e) {
        return null;
      }
    },
    modelActual: (transcriptPath, sessionId, agentId) => {
      if (!transcriptPath || !sessionId || !agentId) return null;
      try {
        return audit.lastModel(io.readTail(subagentTranscript(transcriptPath, sessionId, agentId), 2000000, false));
      } catch (e) {
        return null;
      }
    },
    wallMs: toolUseId => {
      if (!toolUseId) return null;
      try {
        const started = parseFloat(fs.readFileSync(markFile(toolUseId), 'utf8').trim());
        if (Number.isNaN(started)) return null;
        try {
          fs.unlinkSync(markFile(toolUseId));
        } catch (e) {}
        return Math.trunc((Date.now() / 1000 - started) * 1000);
      } catch (e) {
        return null;
      }
    },
  });
  if (row) io.appendAudit(row, core.pyDumps, false);
}

async function subagent(payload) {
  const { core, audit } = await loadCore();
  const agentType = core.pyStrip(String(core.pyOr(payload.agent_type, payload.subagent_type, '')));
  if (audit.classifySubagent(agentType)[0] !== 'router') return;
  const { agent_id: agentId, session_id: sessionId } = payload;
  let file = payload.agent_transcript_path ? io.expandUser(payload.agent_transcript_path) : null;
  if (!file && payload.transcript_path && sessionId && agentId) file = subagentTranscript(io.expandUser(payload.transcript_path), sessionId, agentId);
  if (!file) return;
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    return;
  }
  const summed = audit.sumWorkerUsage(text);
  if (!summed) return;
  let tail = '';
  try {
    tail = io.readTail(io.auditLog(), 2 * 1024 * 1024, false);
  } catch (e) {}
  const [decisionId, recorded] = audit.scanAuditTail(tail, sessionId, agentId);
  // A continued worker stops again: it gets a new row only when its totals grew, and the Board reads the newest one.
  if (recorded && !(summed[0].tokens_out > (recorded.tokens_out || 0))) return;
  io.appendAudit(audit.buildStopRow(payload, summed, decisionId, io.now()), core.pyDumps, false);
}

async function reconcile(payload) {
  const { core, audit } = await loadCore();
  const sessionId = payload.session_id;
  if (!sessionId || !fs.existsSync(io.auditLog())) return;
  const unresolved = audit.unresolvedDecisions(io.readText(io.auditLog()), sessionId);
  if (!unresolved.length) return;
  let usage = null;
  const transcript = core.pyOr(payload.transcript_path, payload.transcriptPath);
  if (transcript) {
    try {
      usage = audit.sumInlineUsage(io.readTail(transcript, 2000000, false));
    } catch (e) {}
  }
  io.appendAudit(audit.reconcileRows(unresolved, sessionId, usage, io.now()), core.pyDumps, false);
}

// `node -e "require(...)" prompt` puts the name at argv[1], `node router-hook.js prompt` at argv[2].
const handler = EVENTS[process.argv.slice(1).find(arg => Object.hasOwn(EVENTS, arg))];
if (handler && !io.disabled()) {
  io.readPayload(payload => {
    const run = payload && typeof payload === 'object' && !Array.isArray(payload) ? handler(payload) : Promise.resolve();
    run.catch(() => {}).finally(() => process.exit(0));
  });
} else {
  process.exit(0);
}
