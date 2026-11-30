---
name: ponytail-help
description: >
  Quick reference for ponytail levels, skills and commands. One-shot display.
  Use for /ponytail-help, "ponytail help", "how do I use ponytail".
---

# Ponytail Help

Display this reference card when invoked. One-shot, do NOT change mode,
write flag files, or persist anything.

## Levels

| Level | Trigger | What change |
|-------|---------|-------------|
| **Lite** | `/unified-band:ponytail lite` | Build what was asked, name the smaller option in one line. |
| **Full** | `/unified-band:ponytail full` | The smallest complete change, a check where the logic needs one, and a reply that names what was skipped and any risk. Default. |
| **Ultra** | `/unified-band:ponytail ultra` | Also questions the request and pushes back before building. |

The level belongs to the project folder, so its sessions share it. A new session, a resume or `/clear` sets it
back to the default; a compaction keeps it.

## Skills

| Skill | Trigger | What it does |
|-------|---------|--------------|
| **ponytail** | `/unified-band:ponytail` | Lazy mode itself: least new code, clear replies that name skipped work and risks. |
| **ponytail-review** | `/unified-band:ponytail-review` | Quality review of a diff: bugs, security, load, missing tests, speed, what to cut. Each finding says what goes wrong and how to fix it. |
| **ponytail-audit** | `/unified-band:ponytail-audit` | The same quality review for the whole repo, ranked. |
| **ponytail-debt** | `/unified-band:ponytail-debt` | Harvest `shortcut:` comments into a tracked ledger. |
| **ponytail-gain** | `/unified-band:ponytail-gain` | Measured-impact scoreboard: less code, less cost, more speed. |
| **ponytail-help** | `/unified-band:ponytail-help` | This card. |

## Deactivate

Send a message that is only "stop ponytail" or "normal mode", or run `/unified-band:ponytail off`.
Resume anytime with `/unified-band:ponytail`.

## Band (Claude Code)

`/unified-band:ponytail band import` adds your past Claude Code sessions (cost, agent time, tokens) to the Board.

## Configure Default Mode

Default mode = `full`, auto-active every session. Change it:

**Environment variable** (highest priority):
```bash
export PONYTAIL_DEFAULT_MODE=ultra
```

**Config file** (`config.json` in `$XDG_CONFIG_HOME/ponytail` when that variable is set, else
`%APPDATA%\ponytail` on Windows and `~/.config/ponytail` elsewhere):
```json
{ "defaultMode": "lite" }
```

Set `"off"` to disable auto-activation on session start, activate manually
with `/unified-band:ponytail` when wanted.

Resolution: env var > config file > `full`.

## Update

This card belongs to the Unified Band plugin. Update it with `claude plugin marketplace update dgrabovets-plugins`,
then `claude plugin update unified-band@dgrabovets-plugins`, and restart Claude Code.

## More

Docs: https://github.com/Dgrabovets/UnifiedBand. The mode and its skills come from Ponytail by DietrichGebert:
https://github.com/DietrichGebert/ponytail
