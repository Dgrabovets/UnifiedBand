# Security

## Reporting a vulnerability

Please do not open a public issue for a security problem. Use **Report a vulnerability** on the repository's **Security** tab, which opens a private report. Include what you found, how to reproduce it, and which version you tested.

You will get an answer as soon as the maintainer can read the report. This is a one-person project, so there is no fixed response time.

## What the mod touches

- It reads Claude Code's session transcripts and `~/.config/ponytail`, and writes the task ledger, the event journal, the usage-limit readings and `board.html` there. Ponytail's `config.json` is under `%APPDATA%\ponytail` on Windows, and the level flags are in `~/.claude`.
- The event journal stores counts and flags, never prompt text.
- The model router keeps prompt text only for a prompt you tag with `#label=`, in `~/.claude/cache/router/labels.jsonl`.
- The Haiku judge is off by default. When you switch it on, part of an unclear prompt goes to Haiku through your own Claude Code session. A repository's files cannot switch it on, and a repository whose settings try to steer it turns it off. The same holds for saving labelled prompts.
- Text from a subagent, another session or a CI monitor is not treated as your prompt: it is not judged or saved, and its `#model=` tag does not let a dearer worker start unasked.
- The mod's records leave your machine only if you set a webhook URL in the plugin options. Then each finished turn sends the task's row to that address: row key, start time, project, session ID, level, model, session cost, last turn's cost, turns, agent time, token counts, reuse figures, open callers, the test result and, if enabled, the task name, which can be the start of your first prompt. The token is sent only over HTTPS, or over plain HTTP to a local address.
- The Board page is one local file. It loads no scripts and makes no network requests.

## Supported versions

Only the latest release on `master` gets fixes.
