---
name: natenv
description: Operate the native-OS WAN/NAT/VoIP/P2P laboratory: five FiveOS targets, one Ubuntu Server WAN VM, namespace routers, routes, services, capture, build, acceptance, NAT qualification, evidence, and cleanup. Facts only via natenv-okf; target control via fiveos-on-mac.
argument-hint: "up | down | test | status | operate | build | qualify | install | verify | diagnose"
---

# natenv

Targets: the five FiveOS identities (macOS ARM64, Windows ARM64, Windows AMD64
userland, Ubuntu ARM64, Ubuntu AMD64 container), one Ubuntu Server WAN VM, and
the lab namespaces and services inside it.

Planes: knowledge=`natenv-okf`; assets=`natenv/`; control=`scripts/`.

## Language Protocol

| Context | Language |
|---|---|
| Chat, proposals, explanations addressing the user | Japanese only |
| Code comments | English |
| Design docs, plans, tasks | English |
| Runtime logs | English |
| Every other non-user-directed context | English |

Every script prints English. Every message addressed to the user in chat is
Japanese.

## Paths

Run from the repository root.

```sh
ROOT=$(git rev-parse --show-toplevel); S="$ROOT/.claude/skills/natenv"; A="$S/natenv"; ST="$HOME/.natenv"
```

The installed copy lives at the same shape under the home directory. The
external gate reads these exact facts:

```text
test -f ~/.claude/skills/natenv/SKILL.md
test -d ~/.claude/skills/natenv/natenv
test -f ~/.natenv/state/lab.json
command -v natenv
```

## Boot — every mode, in order

1. `node "$S/scripts/preflight.mjs" || exit 4` — host gate. No write.
2. `MODE_JSON=$(node "$S/scripts/mode.mjs" "<first line>") || exit 2` — mode parse.
3. `node "$S/scripts/verify.mjs" || exit 1` — OKF, assets, contract, install record.
4. Run one mode step. Never reorder.

Argument rule: the first line carries one mode token. A second token on that
line is `USAGE`. Text after the newline is `REQUEST`; never mode detail. No
token means `status`.

Exit map: 0 ok; 2 usage; 3 human; 4 prerequisite; 5 provision; 6 validation;
7 lock; 8 shutdown; 9 reduced; 10 internal.

## Modes

| mode | one step |
|---|---|
| `status` | `node "$S/scripts/status.mjs"` |
| `up` | `node "$S/scripts/up-step.mjs"` |
| `down` | `node "$S/scripts/down-step.mjs"` |
| `test` | `node "$S/scripts/test.mjs"` |
| `operate` | `node "$S/scripts/operate.mjs" ...` |
| `build` | `node "$S/scripts/build.mjs" ...` |
| `qualify` | `node "$S/scripts/qualify.mjs" ...` |
| `install` | `node "$S/scripts/install.mjs"` |
| `verify` | `node "$S/scripts/verify.mjs"` |
| `diagnose` | `node "$S/scripts/diagnose.mjs"` |

## Non-interactive

Default `AUTO`. Outside a GATE: no question, confirmation, option, or waiting
text. Never `AskUserQuestion`. The gate card is the only human-directed output.
A human `done` is a trigger, never evidence. One gate is active at a time.

## `up` — skill-level loop

```sh
node "$S/scripts/up-step.mjs"
```

Act on `action`:

| action | next |
|---|---|
| `done` | report readiness; stop |
| `continue` | call `up-step.mjs` again — this is the loop; never wrap in `while` |
| `gate` | print `card` verbatim; end turn |
| `repair` | run `diagnose.mjs`; apply safe repair; call `up-step.mjs` again |
| `wait` | wait 5s; call `up-step.mjs` again |
| `block` | report `reason` and `evidence`; stop |

`up-step` runs exactly one phase action, one pending read, one gate check, and
at most one auto step. It writes session, blocker, and run log. It never loops
internally.

## Human Gate Protocol

Classes: `auto`, `consent`, `gui`, `portal`, `oobe`, `reboot`, `hardware`,
`external`. Only `auto` is executed by the skill. Every other class returns a
card.

Every gate has a machine predicate. A gate whose completion cannot be checked is
`UNSUPPORTED` and blocks; the skill never trusts a human claim.

Gate check: `node "$S/scripts/gate.mjs" evaluate <id> --state <path>`. Exit 0
passed; 2 denied; 3 pending; 4 unknown. Read-only.

Session: `node "$S/scripts/session.mjs" read <path>`; clear with `clear`.

Card is rendered by `up-step` or `gate-answer`; print verbatim. Do not
reformat, translate, or add questions.

## `down`

```sh
node "$S/scripts/down-step.mjs"
```

`done` = stop exit 0 and zero residual. `wait` → wait, retry. `incomplete` →
report `residual` truthfully; state preserved. Never purge.

## `test`

```sh
node "$S/scripts/test.mjs" --matrix <file>
```

Validate the matrix, bind `NATENV_RUNNER` to `runner.mjs`, run the required
entries, and write evidence. No runner is `NOT_RUN`; any `FAIL` or `NOT_RUN`
fails the run. A missing facility is named and never converted into a pass.

## `status`

`status` is read-only and names, in fixed order: the five targets, the WAN VM,
lab networks, routes, services, capture, and the last run. A `false` state is
reported stopped, never dropped.

The text report contains exactly these compatibility lines, and emits them only
when the probes say so:

```text
WAN VM: running
admin SSH: answered
```

`--json` returns `natenv-status/v1`. An unreadable state root exits 4.

## `operate`

Resolve the target and the command through `natenv-okf`. Execute one action
through `fiveos-on-mac`:

```sh
node "$S/scripts/operate.mjs" --alias <alias> --command '<command>'
node "$S/scripts/operate.mjs" --alias <alias> --command '<command>' --admin
node "$S/scripts/operate.mjs" --alias <alias> --copy <src> --dest <dest>
```

`--admin` is Windows-only. Ubuntu admin uses an explicit `sudo -n` command.
Classify `REQUEST`: exec | copy | admin | logs | ports. No delete, purge,
reboot, public listener, or secret output.

## `build`

```sh
node "$S/scripts/build.mjs" --target <id> --product <name> [--revision <rev>]
```

One target, one product, one build at a time. Build natively through
`fiveos-on-mac`; no container substitutes for native validation. Record source
SHA, lock hash, toolchain, artifact path, and artifact hash.

## `qualify`

```sh
node "$S/scripts/qualify.mjs" --profile <id> [--client <id>]
```

Apply a finite fixture, observe, and reset. Mapping, filtering, lifetime, port,
hairpin, and TCP are separate axes. Double NAT captures both translations. A
profile change is a new run.

## OKF

```sh
node "$S/scripts/okf.mjs" resolve
node "$S/scripts/okf.mjs" query list
node "$S/scripts/okf.mjs" query expand <concept-id>
node "$S/scripts/okf.mjs" query required --entry <concept-id>
node "$S/scripts/okf.mjs" query sources <concept-id>
node "$S/scripts/okf.mjs" query search --query "<terms>"
```

Resolution: `$NATENV_OKF_SKILL` → install record → sibling `natenv-okf` →
repository sibling. Missing = `OKF_UNAVAILABLE`. Hash mismatch =
`KNOWLEDGE_STALE`.

Never read the OKF pages, the guide, or the canonical asset root directly. The
snapshot is execution material only. Record used concept ids in the run log.

## Execution Assets

```sh
node "$S/scripts/verify-assets.mjs" --target "$A" --manifest "$S/natenv.manifest.json"
```

The manifest records path, size, mode, sha256, mutable, and sensitive. Mutable
paths are generated build output. Sensitive paths are existence and mode only;
never print their contents. State stays under `$HOME/.natenv`.

## Install

```sh
node "$S/scripts/install.mjs"
```

Install copies the skill and the asset mirror, writes the install record and
the initial `NOT_RUN` state, and installs the `natenv` shim. It refuses a
foreign `natenv` unless `--force`; a forced install backs up first. A prefix
outside `PATH` is reported with the exact line to add; the install never edits
a shell profile.

## Diagnose

```sh
node "$S/scripts/diagnose.mjs"
```

Readiness, last logs, and OKF troubleshooting. Read-only. Follow the decision
tree: target identity, OOB, client route, router/NAT profile, product protocol,
media quality. Repair the narrowest failing layer; never reinstall
automatically.

## Safety

- No host-wide firewall flush, global prune, or indiscriminate route deletion.
- No privileged product containers, host-network containers, or Docker-socket
  mounts into a system under test.
- No public listener, public fallback, production credentials, or secret output.
- Root only for network construction; product binaries run unprivileged.
- `down` stops only. Never delete disks, containers, keys, or state.
- A denial is a blocker, never a pending state.
- Sensitive files: existence and mode only.

## Limits

- GUI consent, host reboot, portal sign-in, and physical actions remain human.
- The WAN VM media, license, and account are external human gates.
- A missing facility is `NOT_RUN` with the facility named; it is never a pass
  and never marks a NAT-crossing ticket done.
- The live lab is not run in the unit or integration job.
- The skill verifies machine predicates only; it does not certify runtime
  behavior.
