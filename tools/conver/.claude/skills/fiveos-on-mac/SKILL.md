---
name: fiveos-on-mac
description: Operate the FiveOS five-target Apple Silicon macOS development environment covering macOS ARM64 on the host, Windows 11 ARM64, Windows AMD64, Ubuntu 26.04 ARM64, and an Ubuntu 26.04 AMD64 container. Use for provisioning or resuming, stopping, testing, status, and target operations. Autonomous end to end except English human gates for OS consent, external accounts, reboot, or physical action. Facts only via fiveos-on-mac-okf.
argument-hint: "up | down | test | status | operate"
---

# fiveos-on-mac

Targets: macOS ARM64 host; Windows 11 ARM64; Windows AMD64; Ubuntu 26.04 ARM64; Ubuntu 26.04 AMD64 container.

Planes: knowledge=`fiveos-on-mac-okf`; assets=`fiveos/`; control=`scripts/`.

## Language Protocol

| Context | Language |
|---|---|
| Chat, proposals, explanations addressing user | Japanese only |
| Code comments | English |
| Design docs, plans, tasks | English |
| Runtime logs | English |
| Every other non-user-directed context | English |

Precedence: everything a script prints is English. Every message addressed to the user in chat is Japanese.

## Paths

Run from repo root.

```sh
ROOT=$(git rev-parse --show-toplevel); S="$ROOT/.claude/skills/fiveos-on-mac"; A="$S/fiveos"; ST="$HOME/.fiveos/agent"
```

## Boot — every mode, in order

1. `node "$S/scripts/preflight.mjs" || exit 4` — host gate. No write.
2. `MODE_JSON=$(node "$S/scripts/mode.mjs" "<first line>") || exit 2` — mode parse. `MODE=$(... .mode)`, `REQUEST=$(... .request)`.
3. `node "$S/scripts/verify.mjs" || exit 1` — OKF, freshness, assets, contract.
4. Run one mode step. Never reorder.

Argument rule: first line = one mode token. Extra same-line token = `USAGE`. Text after newline = `REQUEST`; never mode detail. No token → `status`.

Exit map: 0 ok; 2 usage; 3 human; 4 prerequisite; 5 provision; 6 validation; 7 lock; 8 shutdown; 9 reduced; 10 internal.

## Modes

| mode | one step |
|---|---|
| `up` | `node "$S/scripts/up-step.mjs"` |
| `down` | `node "$S/scripts/down-step.mjs"` |
| `test` | `node "$S/scripts/test.mjs"` |
| `status` | `node "$S/scripts/status.mjs"` |
| `operate` | `node "$S/scripts/operate.mjs" ...` |

### `status` — report all five targets

`status` is read-only, and every report MUST name all five targets. An omitted target is an incomplete report, even when two targets share one machine.

| target | runtime |
|---|---|
| macOS ARM64 | host |
| Windows 11 ARM64 | Windows VM |
| Windows AMD64 | same Windows VM through x64 emulation |
| Ubuntu 26.04 ARM64 | Ubuntu VM |
| Ubuntu 26.04 AMD64 | container |

Read `targets` from the status payload and name each entry with its running state. A `false` state is reported as stopped, never dropped from the report.

## Non-interactive

Default `AUTO`. Outside GATE: no question, confirmation, option, or waiting text. Never `AskUserQuestion`. Gate card is the only human-directed output. Human `done` is a trigger, not evidence. One gate active.

## `up` — skill-level loop

Call one step:

```sh
node "$S/scripts/up-step.mjs"
```

Act on `action`:

| action | next |
|---|---|
| `done` | report readiness; stop |
| `continue` | call `up-step.mjs` again — this is the loop; never wrap in `while` |
| `gate` | print `card` verbatim; end turn |
| `repair` | `node "$S/scripts/diagnose.mjs"`; apply safe OKF repair; call `up-step.mjs` again |
| `wait` | wait 5s; call `up-step.mjs` again |
| `block` | report `reason` + `evidence`; stop |

`up-step` runs exactly one `5os-up.sh --noninteractive`, one pending read, one gate check, and at most one auto step. It writes session, blocker, and run log. It never loops internally.

## Human answer

On any user message while a gate is active:

```sh
node "$S/scripts/gate-answer.mjs"
```

Act on `action`:

| action | next |
|---|---|
| `resume` | call `up-step.mjs` |
| `reinstruct` | print `card` verbatim; end turn |
| `fallback` | print `card`; offer `fallbacks`; end turn |
| `block` | report `reason` + `evidence`; stop |
| `none` | no active gate; call `up-step.mjs` |

`gate-answer` runs `5os-up.sh --gate-check <id> --json`. Exit 0 only = resume. It increments attempts. Three failures with fallbacks → `fallback`. No fallback → `block`. No shell loop.

## `down`

```sh
node "$S/scripts/down-step.mjs"
```

`done` = stop exit 0 AND zero managed VM in `vmrun list`. `wait` → wait, retry. `incomplete` → report `residual` truthfully; state preserved. Never purge.

## `test`

```sh
node "$S/scripts/test.mjs"
```

Runs local suite → readiness → audio only when ready. `done` or `failed` with component status.

## `status`

```sh
node "$S/scripts/status.mjs"
```

Read-only: check, readiness, down status, pending, resume, plan.

## `operate`

Resolve first:

```sh
node "$S/scripts/okf.mjs" query expand pages/fiveos-readme/ssh
node "$S/scripts/okf.mjs" query expand pages/fiveos-readme/accounts-and-administrator-access
node "$S/scripts/okf.mjs" query expand pages/fiveos-readme/network-and-ports
```

Execute one action:

```sh
node "$S/scripts/operate.mjs" --alias <alias> --command '<command>'
node "$S/scripts/operate.mjs" --alias <alias> --command '<command>' --admin
node "$S/scripts/operate.mjs" --alias <alias> --copy <src> --dest <dest>
```

`--admin` Windows only. Ubuntu admin: pass `sudo -n <cmd>` without `--admin`.

Classify `REQUEST`: exec | copy | admin | audio | logs | ports. No delete, purge, reboot, public listener, or secret output.

## Human Gate Protocol

Classes: `auto`, `consent`, `gui`, `portal`, `oobe`, `reboot`, `hardware`, `external`.

`auto` → `up-step` runs `--auto-step`; success = `continue`. All others → `gate` card. `reboot` → card; persist; end turn. `hardware`/`external` → card; fallback or block.

Gate check: `5os-up.sh --gate-check <id> --json`. Exit 0 passed; 2 denied; 3 pending; 4 unknown. Read-only.

Session inspect: `node "$S/scripts/session.mjs" read`; clear: `node "$S/scripts/session.mjs" clear`. Internal read-only sources: `5os-up.sh --pending --json`, `--resume --json`.

Card is rendered by `up-step`/`gate-answer`; print verbatim. Do not reformat, translate, or add questions.

## OKF

```sh
node "$S/scripts/okf.mjs" resolve
node "$S/scripts/okf.mjs" freshness
node "$S/scripts/okf.mjs" query list
node "$S/scripts/okf.mjs" query expand <concept-id>
node "$S/scripts/okf.mjs" query required --entry <concept-id>
node "$S/scripts/okf.mjs" query sources <concept-id>
node "$S/scripts/okf.mjs" query search --query "<terms>"
```

Resolution: `$FIVEOS_OKF_SKILL` → sibling `fiveos-on-mac-okf` → repo sibling. Missing = `OKF_UNAVAILABLE`. Hash mismatch = `KNOWLEDGE_STALE`.

Never read `fiveos/*.md` for answers. Snapshot = execution material only. Record used concept ids via the script run log.

## Execution Assets

```sh
node "$S/scripts/verify-assets.mjs" --target "$A" --manifest "$S/fiveos.manifest.json"
```

Manifest records path, size, mode, sha256, mutable, sensitive. Mutable: probe build output. Sensitive: local key pair; never print contents. State stays under `$HOME/.fiveos`.

## Diagnose

```sh
node "$S/scripts/diagnose.mjs"
```

Readiness, last logs, OKF troubleshooting. Read-only.

## Safety

- No UAC, TCC, SIP, kext, Gatekeeper, firewall, or reboot bypass.
- No adopted-VM deletion. No automatic host reboot. No public SSH listener.
- `down` stops only. Never delete disks, containers, keys, or state.
- Denial is blocker, never pending.
- Sensitive files: existence and mode only.

## Limits

- GUI consent, host reboot, portal sign-in, Windows OOBE, and physical hardware remain human.
- Snapshot is derived: `node "$S/scripts/sync-assets.mjs" --source docs/fiveos --target "$A" --manifest "$S/fiveos.manifest.json"`.
- Skill verifies machine predicates only; it does not certify runtime behavior.
