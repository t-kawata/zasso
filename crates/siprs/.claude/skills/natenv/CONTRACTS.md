# natenv — control contracts

Status: design stage. This document is the second half of the control design:
knowledge-plane integration, assets and installation, output schemas, test
strategy, Definition of Done, deliberate limits, the `SKILL.md` contract, and
normative sources. The architecture is in `DESIGN.md`.

---

## 19. OKF integration

`okf.mjs` resolves `natenv-okf` in this order: `NATENV_OKF_SKILL`, the canonical
path recorded by `natenv install` in `~/.natenv/state/install.json`, the sibling
of this skill, then the repository-level sibling recorded at install time. It
requires `dist/skill.mjs` and `source/manifest.toml`.

The recorded path matters because the installed control copy lives in
`~/.claude/skills/natenv/`, where the project sibling `natenv-okf` may not
exist. The install record is the bridge; without it the installed copy would
report `OKF_UNAVAILABLE` even though the project has a fresh bundle.

Commands:

```text
natenv okf resolve
natenv okf freshness
natenv okf query list
natenv okf query expand <id>
natenv okf query required --entry <id>
natenv okf query search --query "<terms>"
```

Rules:

- Every factual query goes through the OKF CLI. The control never reads OKF
  pages directly.
- Freshness compares the source manifest hash with the installed bundle. A
  mismatch is `KNOWLEDGE_STALE` and blocks design-fact use.
- Used concept ids are recorded in the run log.
- Missing OKF is `OKF_UNAVAILABLE` with exit 4.

## 20. Asset snapshot and installation

### 20.1 Snapshot

Source: `.claude/skills/natenv-okf/EXEC_ASSETS`.
Target: `.claude/skills/natenv/natenv`.
Manifest: `.claude/skills/natenv/natenv.manifest.json`, schema
`natenv-asset-snapshot/v1`, entries `{path, size, mode, sha256, mutable,
sensitive}`.

- `sync-assets.mjs --source SRC --target DST --manifest FILE` copies
  recursively and writes the manifest.
- `verify-assets.mjs --target DST --manifest FILE` checks missing, size, hash,
  mode, and extra files.
- Mutable paths: generated `artifacts/`, `private/`, and build output.
- Sensitive paths: `private/`, keys, credentials. Contents are never printed;
  existence and mode only.
- The snapshot is tracked so a clone is usable. It is byte-identical to the
  canonical asset root; `natenv verify` fails on divergence.

### 20.2 Installation

`natenv install`:

1. Resolve the skill root and the OKF sibling.
2. Verify the asset snapshot against its manifest.
3. Copy the skill to `~/.claude/skills/natenv/` (the external gate's exact
   path). An existing different copy is refused unless `--force`, and a
   `--force` install writes a timestamped backup first.
4. Mirror the asset snapshot to `~/.claude/skills/natenv/natenv/`.
5. Install the CLI shim at `~/.local/bin/natenv` (preferred) or the prefix given
   by `--prefix`. The shim execs `node ~/.claude/skills/natenv/scripts/natenv.mjs
   "$@"`. An existing non-natenv file is never overwritten.
6. Create `~/.natenv/` with mode 0700 and write
   `~/.natenv/state/install.json` with the canonical `repo_root`, `okf_source`,
   and `fiveos_source` paths. The installed copy uses those paths to resolve
   the knowledge and five-target skills.
7. Create `~/.natenv/state/lab.json` only when it is absent, with
   `schema: natenv-state/v1`, `status: NOT_RUN`, and
   `wan_vm.running: false`. This is an honest empty record, not a readiness
   claim. `status` never writes it; `up` replaces it from observed facts.
8. Verify `command -v natenv` resolves to the shim. A prefix that is not on
   `PATH` is reported with the exact line to add; the install does not silently
   modify a shell profile.
9. Verify the four gate facts and print a machine-readable report.

`natenv verify` re-checks the installed tree, the asset manifest, the install
record, OKF resolution/freshness, the fiveos resolution, the gate registry, the
CLI shim and its `PATH` resolution, and the state root.

`natenv uninstall` removes only the installed skill copy and the shim. It never
deletes `~/.natenv/` state or evidence without an explicit `--purge`, and even
then it archives first.

## 21. Output schemas

Every mutating script prints one JSON object on stdout and diagnostics on
stderr.

| Schema | Producer |
|---|---|
| `natenv-status/v1` | `status.mjs` |
| `natenv-up-step/v1` | `up-step.mjs` |
| `natenv-down-step/v1` | `down-step.mjs` |
| `natenv-gate-answer/v1` | `gate-answer.mjs` |
| `natenv-operate/v1` | `operate.mjs` |
| `natenv-wan-vm/v1` | `wan-vm.mjs` |
| `natenv-build/v1` | `build.mjs` |
| `natenv-test/v1` | `test.mjs` |
| `natenv-qualify/v1` | `qualify.mjs` |
| `natenv-evidence/v1` | `evidence.mjs` |
| `natenv-session/v1` | `session.mjs` |
| `natenv-blocker/v1` | `session.mjs` and `gate-answer.mjs` |
| `natenv-state/v1` | `state.mjs` |
| `natenv-run/v1` | `runner.mjs` |
| `natenv-install/v1` | `install.mjs` |
| `natenv-verify/v1` | `verify.mjs` |

All script output is English. User-facing chat is Japanese.

## 22. Test strategy

Tests are written before implementation. Pure evaluators are separated from
host access so they run without a lab.

Unit tests:

- mode parsing and argument validation;
- preflight evaluation;
- gate selection, card rendering, answer classification, attempt limits;
- state atomicity, lock semantics, stale lock reporting;
- manifest schema, address-plan checks, overlap rejection, deterministic render;
- status fixed order and compatibility lines;
- OKF resolution, freshness, query routing;
- fiveos adapter command construction and JSON parsing;
- asset manifest verification;
- evidence index and schema validation;
- cleanup order and residue detection;
- route and namespace argument rendering;
- matrix validation and NOT_RUN behavior.

Integration tests use temporary directories and fake `ssh`, `docker`, and
`fiveos` scripts. They assert the exact commands and the JSON contracts.

Live tests are marked and gated. If a facility is absent, the test reports
`NOT_RUN` naming the facility; it never skips or passes.

Contract tests:

- `SKILL.md` names every mode, the gate protocol, the safety rules, and the OKF
  delegation;
- `SKILL.md` contains no duplicated guide facts (no address literals, no NAT
  profile definitions, no acceptance table);
- runtime scripts never reference the repository OKF asset root or spec pages;
- no file contains a literal user home path;
- the installed gate paths exist after `natenv install`.

Coverage target: 80% lines for the control scripts, 100% of gate decisions and
evidence verdicts.

## 23. Definition of Done

The control skill is done only when all of these hold with machine-verifiable
evidence:

1. `natenv verify` exits 0.
2. `node --test tests/*.test.mjs` passes with no skipped test.
3. `natenv install` creates the four gate facts:
   `~/.claude/skills/natenv/SKILL.md`, `~/.claude/skills/natenv/natenv`,
   `~/.natenv/state/lab.json`, and `command -v natenv`.
4. `natenv status` exits 0 and reports the WAN VM running and admin SSH
   answered.
5. `natenv up` reaches `done` or a named gate; a missing facility is `NOT_RUN`
   with the facility named.
6. `natenv test` validates the matrix, runs the required entries, and writes
   evidence that validates against the OKF schema.
7. Every failed or unexecuted assertion is `FAIL` or `NOT_RUN`; none is `PASS`.
8. `natenv down` leaves no residual process, listener, interface, route, or
   namespace; evidence is preserved.
9. No secret appears in the run log, evidence index, or chat.
10. The gaia gate `bash fixtures/lab/run.sh gate` passes, and the §10.20 scripts
    can run and record their five evidence files.

## 24. Deliberate limits

- External account work (OS media, licenses, portal downloads) remains a human
  gate.
- GUI-only consent (macOS TCC, Windows OOBE, audio permission) cannot be
  completed by a non-interactive process. The skill prepares the pane, explains
  the action, and verifies the machine predicate.
- A host reboot gate ends the turn; the session is persisted.
- The live lab is not run in the unit or integration job. `NOT_RUN` is the
  correct result there.
- The control does not certify product behavior; it orchestrates and records.
  The product adapter and the evidence assertions make the claim.
- A missing product adapter is `INPUT_REQUIRED`, not a pass.

## 25. `SKILL.md` contract

The manual is the control contract the agent reads. It is written in Phase 0
after its Red tests, not before.

Frontmatter:

```yaml
name: natenv
description: Operate the native-OS WAN/NAT/VoIP/P2P laboratory: five FiveOS
  targets, one Ubuntu Server WAN VM, namespace routers, routes, services,
  capture, build, acceptance, NAT qualification, evidence, and cleanup. Facts
  only via natenv-okf.
argument-hint: "up | down | test | status | operate | build | qualify"
```

Required sections, in order:

1. **Language Protocol** — chat Japanese; tools, code comments, design docs,
   logs English.
2. **Paths** — `ROOT`, `S`, `A`, `ST`; the exact `~/.natenv` root and the
   installed `~/.claude/skills/natenv` root.
3. **Boot** — preflight, mode parse, verify, one mode step; never reorder.
4. **Modes** — the ten modes and their one-step scripts.
5. **Non-interactive** — no question outside a gate; never `AskUserQuestion`;
   the card is the only human-directed output.
6. **`up`** — one step; the `done|continue|gate|repair|wait|block` protocol;
   the caller repeats; no loop in the script.
7. **Human Gate Protocol** — classes, predicate kinds, card, answer,
   resume/reinstruct/fallback/block, one active gate.
8. **`down`** — stop only; state preserved; residual reported truthfully.
9. **`test`** — matrix, runner, evidence, `NOT_RUN`.
10. **`status`** — the fixed order and the compatibility lines.
11. **`operate`** — exec/copy/admin; fiveos delegation.
12. **`build`** — one target, one product, provenance.
13. **`qualify`** — profiles, axes, fixtures.
14. **OKF** — resolution and query commands; never read pages directly.
15. **Execution Assets** — snapshot and manifest verification.
16. **Install** — the four gate facts and the CLI shim.
17. **Safety** — the prohibitions.
18. **Limits** — human-only work and `NOT_RUN`.

Invariants the manual must satisfy:

- No address-plan literal, NAT profile table, acceptance matrix, or evidence
  field list. Those are `natenv-okf` facts.
- Every command string in the manual is runnable exactly as printed.
- The status section requires the exact lines `WAN VM: running` and
  `admin SSH: answered`, and requires them only when the probes say so.
- The safety section forbids host-wide firewall flush, indiscriminate route
  deletion, global prune, privileged product containers, public listeners, and
  secret output.
- The limits section says `NOT_RUN` is not a pass and a missing facility keeps
  the ticket open.

## 26. Normative sources

The control design is grounded in:

- `natenv-okf` pages: `fiveos/natenv-control`, `fiveos/wan-vm-topology`,
  `fiveos/target-matrix`, `fiveos/client-routes-and-aliases`,
  `fiveos/nat-qualification`, `fiveos/cross-os-acceptance`,
  `fiveos/evidence-schema`, `fiveos/defect-ledger`;
- `natenv-okf` original sections 0, 2, 3, 4, 5, 11, 24, 27, 28, 29, 30, 31;
- `natenv-okf/EXEC_ASSETS`: `MANIFEST.json`, `lab`, `wan-vm/`,
  `netns/`, `routes/`, `tests/`, `evidence/`, `adapters/adapter-contract.md`;
- the sibling control design `fiveos-on-mac/DESIGN.md` and its scripts;
- the gaia-network `RFC.md` §10.20 and §10.21, which consume this control plane
  through the four gate facts and the five evidence files.
