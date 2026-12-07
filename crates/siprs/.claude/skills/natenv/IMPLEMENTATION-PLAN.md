# natenv — implementation plan

Status: design approved for planning; no script is implemented yet.
This plan is the Red-Green-Refactor sequence for `DESIGN.md`.

Rules:

- Tests are written first and confirmed red for the absence of implementation.
- Every phase ends green; a phase is never opened while the previous one is red.
- No `[::STUB::]` marker, `#[ignore]`, or skipped test.
- A live facility that is absent is `NOT_RUN` with the facility named.
- A phase that changes the installed skill re-runs `natenv verify`.
- The first live acceptance is the gaia-network NAT5-GN-06/10 gate.

---

## Phase 0 — contract skeleton

Deliverable: the skill is invocable, reports its own state, and refuses to run
when its contract is broken.

Red tests (write before code):

1. `contract.test.mjs`: `SKILL.md` names all ten modes, the gate protocol, the
   safety boundary, the OKF delegation, and the exact gate facts.
2. `contract.test.mjs`: `SKILL.md` carries no duplicated guide facts: no
   address-plan literals, no NAT profile table, no acceptance table.
3. `independence.test.mjs`: runtime scripts never reference
   `.claude/skills/natenv-okf` or repository spec pages; only the snapshot.
4. `home-path.test.mjs`: no file contains a literal user home path.
5. `mode.test.mjs`: mode parsing, one-token rule, `USAGE`, default `status`,
   unknown mode exit 2.
6. `preflight.test.mjs`: host facts evaluate to pure verdicts; missing `node`,
   `ssh`, `jq`, `python3`, or `git` is a prerequisite failure.
7. `okf.test.mjs`: resolution order, `OKF_UNAVAILABLE`, freshness mismatch
   `KNOWLEDGE_STALE`, query routed through `dist/skill.mjs`.
8. `state.test.mjs`: atomic write, mode 0600, one lock, stale lock report.
9. `verify.mjs` self-check: contract, mode, OKF, state, and gate registry.
   Asset verification is deferred to Phase 1; before then `verify` reports
   `ASSETS_PENDING` and does not claim the skill is installable.

Green scope:

- `SKILL.md`, `DESIGN.md`, `IMPLEMENTATION-PLAN.md`;
- `scripts/natenv.mjs`, `mode.mjs`, `preflight.mjs`, `okf.mjs`, `session.mjs`,
  `run-log.mjs`, `state.mjs`, `verify.mjs`;
- `schemas/state.schema.json`, `session.schema.json`;
- `tests/` for the above.

Gate: `node --test tests/*.test.mjs` green; `natenv verify` exits 0 without a
lab and reports `ASSETS_PENDING`. Phase 0 is a skeleton, not a shippable state;
Phase 1 makes asset verification mandatory.

---

## Phase 1 — installation and asset mirror

Deliverable: `natenv install` creates the four facts the gaia gate checks.

Red tests:

1. `asset-manifest.test.mjs`: snapshot manifest records path, size, mode,
   sha256, mutable, sensitive; missing, size, hash, mode, and extra findings.
2. `install.test.mjs`: install copies the skill and mirror, writes the shim,
   writes `install.json` with canonical repo/OKF/fiveos paths, creates
   `~/.natenv` 0700, refuses a foreign `natenv`, backs up on `--force`.
3. `install.test.mjs`: after install, the four gate facts exist and
   `command -v natenv` resolves to the shim; a prefix outside `PATH` is reported
   with the exact line to add, not silently accepted.
4. `install.test.mjs`: `verify` detects a divergent mirror, a stale OKF, and a
   missing install record.
5. `install.test.mjs`: an initial `state/lab.json` is created only when absent,
   with `status: NOT_RUN` and `wan_vm.running: false`; `status` never writes it.
6. `independence.test.mjs`: `sync-assets.mjs` is build-time only; runtime
   scripts use the snapshot.

Green scope:

- `scripts/sync-assets.mjs`, `verify-assets.mjs`, `install.mjs`, `bin/natenv`;
- `natenv.manifest.json` generated from the canonical asset root;
- `natenv/natenv/` snapshot.

Gate:

```text
test -f ~/.claude/skills/natenv/SKILL.md
test -d ~/.claude/skills/natenv/natenv
test -f ~/.natenv/state/lab.json
command -v natenv
```

`state/lab.json` at this phase is the install-created empty record with
`status: NOT_RUN` and `wan_vm.running: false`; it must not claim readiness.
`status` is read-only; the first `up` replaces the record from probes.

---

## Phase 2 — lab manifest

Deliverable: one validated manifest renders every topology input.

Red tests:

1. `manifest.test.mjs`: schema accept/reject; duplicate alias; overlapping
   prefix; OOB experimental use; client without route; client without namespace;
   service without address; matrix without runner.
2. `manifest.test.mjs`: deterministic render of WAN VM autoinstall/netplan,
   namespace arguments, route arguments, service configuration, matrix.
3. `manifest.test.mjs`: a profile change is a new run; an existing run is not
   mutated.
4. `manifest.test.mjs`: a completed run's threshold cannot change.

Green scope:

- `scripts/manifest.mjs`, `schemas/lab.manifest.schema.json`;
- `lab.manifest.example.json` without machine-specific values;
- phase order constants.

Gate: render twice, byte-identical; validate against the schema; no address in
a script.

---

## Phase 3 — fiveos adapter, status, diagnose

Deliverable: `natenv status` reports the five targets and delegates target
operations to `fiveos-on-mac`.

Red tests:

1. `fiveos-adapter.test.mjs`: resolution order; absent skill is
   `NOT_RUN: fiveos-on-mac`; commands are the skill's public scripts; JSON is
   parsed; no in-process substitute.
2. `status-report.test.mjs`: fixed order of five targets, WAN VM, lab networks,
   routes, services, capture, last run; a false state is reported stopped.
3. `status-report.test.mjs`: the text report contains `WAN VM: running` and
   `admin SSH: answered` only when the probes say so.
4. `status-report.test.mjs`: unreadable state exits 4; status does not mutate.
5. `diagnose.test.mjs`: decision tree order; no mutation; next action for each
   boundary.

Green scope:

- `scripts/fiveos.mjs`, `status.mjs`, `diagnose.mjs`,
  `schemas/status.schema.json`.

Gate: with the current FiveOS environment, `natenv status` names all five
targets and the WAN VM as stopped or missing; exit 0; no false readiness.

---

## Phase 4 — WAN VM lifecycle and gates

Deliverable: the WAN VM can be provisioned, booted, bootstrapped, and reported.

Red tests:

1. `wan-vm.test.mjs`: provision refuses absent media/license/account with a
   portal gate; never downloads an unapproved image.
2. `wan-vm.test.mjs`: boot waits for OOB SSH; timeout is a named failure.
3. `wan-vm.test.mjs`: bootstrap copies and runs the snapshot script; verifies
   `/var/lib/natenv/bootstrap.json`.
4. `wan-vm.test.mjs`: destroy requires the run-owned identity; a user VM is
   refused.
5. `gate.test.mjs`: registry schema; every gate has a machine predicate; a
   gate without one is `UNSUPPORTED`; only `auto` runs.
6. `gate.test.mjs`: card contains why, do-this, I-will-check, time, safety,
   fallback, done.
7. `gate-answer.test.mjs`: resume only on predicate exit 0; denied is a blocker;
   three attempts with fallback; no fallback blocks; one active gate.

Green scope:

- `scripts/wan-vm.mjs`, `gate.mjs`, `gate-answer.mjs`,
  `natenv/gates.json`, `schemas/gate.registry.schema.json`.

Gate: with the WAN VM absent, `natenv up` returns `gate` or `block` with the
facility named; `state/lab.json` says `wan_vm.running: false`.

---

## Phase 5 — lab networks, routes, services, capture

Deliverable: one `up` step can construct one lab layer and report it.

Red tests:

1. `netns.test.mjs`: one client create; duplicate refused; destroy idempotent;
   reverse teardown; argument rendering from the manifest.
2. `routes.test.mjs`: add/remove idempotent; exact restore; no table flush it
   did not create; Windows and macOS paths.
3. `services.test.mjs`: protocol readiness; a process that is up but not ready
   is not ready.
4. `capture.test.mjs`: capture starts before discovery; stop/flush; ring suffix
   read; per-service path.
5. `up-step.test.mjs`: one action per call; `continue|done|gate|repair|wait|block`;
   no internal loop; session and run log written.
6. `up-step.test.mjs`: a partial layer is resumed, not rebuilt.

Green scope:

- `scripts/netns.mjs`, `routes.mjs`, `services.mjs`, `capture.mjs`,
  `up-step.mjs`.

Gate: `natenv up` reaches `lab-up` on the ready FiveOS environment, or stops at
the named human gate. No Docker bridge NAT for experimental traffic.

---

## Phase 6 — build orchestration

Deliverable: one product builds on one native target with provenance.

Red tests:

1. `build.test.mjs`: target toolchain gate; stopped target is prerequisite.
2. `build.test.mjs`: native build command through fiveos operate; no container
   substitute for native validation.
3. `build.test.mjs`: one build at a time; source SHA, lock hash, toolchain,
   image id, artifact path, artifact hash recorded.
4. `build.test.mjs`: artifact hash verified before staging; partial matrix is
   not complete.

Green scope:

- `scripts/build.mjs`; build records in the run directory.

Gate: the gaia-network node/server build can be staged on each target; a
missing toolchain is a gate, not a pass.

---

## Phase 7 — acceptance, NAT qualification, evidence

Deliverable: the matrix runs; evidence validates; NOT_RUN is explicit.

Red tests:

1. `test-orchestration.test.mjs`: matrix schema; required entries; a matrix
   without a runner is `NOT_RUN`; no silent pass.
2. `test-orchestration.test.mjs`: runner drives one entry end to end; capture
   before discovery; assertions carry expected/observed/threshold/evidence.
3. `qualify.test.mjs`: profiles; separate axes; fixture apply/verify/reset;
   double NAT per stage; profile change is a new run.
4. `evidence.test.mjs`: schema validation; missing evidence is `NOT_RUN`;
   report fails on any non-PASS; index hashes; secret exclusion.
5. `evidence.test.mjs`: a passed run with an unexecuted required assertion is
   not PASS.
6. `test-orchestration.test.mjs`: a missing adapter is `INPUT_REQUIRED`.

Green scope:

- `scripts/test.mjs`, `runner.mjs`, `qualify.mjs`, `evidence.mjs`,
  `endpoints.mjs`.

Gate: `natenv test` on a ready lab produces schema-valid evidence; on this host
without the lab it produces `NOT_RUN`, never PASS.

---

## Phase 8 — cleanup and recovery

Deliverable: `down` and `cleanup` remove exactly what the run created.

Red tests:

1. `down-step.test.mjs`: stop only; state preserved; `done|wait|incomplete`.
2. `cleanup.test.mjs`: exact order 1–8; residual detection; failed runs
   preserved; no global prune/flush.
3. `cleanup.test.mjs`: route restore equals the pre-run table.
4. `cleanup.test.mjs`: run identity is required for clone deletion.

Green scope:

- `scripts/down-step.mjs`, `cleanup.mjs`.

Gate: `natenv down` leaves zero residual managed objects and keeps evidence.

---

## Phase 9 — gaia adapter and NAT5-GN-06/10

Deliverable: the gaia gate and the §10.20 runbook can consume natenv.

Red tests:

1. `gaia-adapter.test.mjs`: read the gaia lab manifest; map the Windows pair
   aliases, single and double NAT, and the cut expectation.
2. `gaia-adapter.test.mjs`: write the five §10.20 evidence files into the gaia
   run directory.
3. `gaia-adapter.test.mjs`: `source-tuples.json` names both aliases; the single
   profile has one translation per flow and the double two; filtering admits
   the declared flow and refuses the undeclared one.
4. `gaia-adapter.test.mjs`: `NOT_RUN` is never a pass; the gaia ticket stays
   open without evidence.

Green scope:

- `scripts/gaia-adapter.mjs` (or `adapters/gaia.mjs`);
- runbook mapping in `DESIGN.md` and `SKILL.md`.

Gate:

```text
bash fixtures/lab/run.sh gate fixtures/lab/evidence/<run-id>   # exit 0
fixtures/lab/bind-aliases.sh --windows-pair <ipv4> <ipv4>      # PASS
fixtures/lab/assert-source-tuples.sh --pcap <pcap0>            # PASS
fixtures/lab/nat-qualify.sh --profile single,double --evidence <dir>  # PASS
```

The five evidence files exist and hash. `NOT_RUN` leaves the ticket open.

---

## Phase 10 — cross-OS matrix, repetitions, soak

Deliverable: the required matrix and confidence policy run reproducibly.

Red tests:

1. `matrix.test.mjs`: all required entries from `natenv/tests/matrix.json`;
   emulation labels are mandatory for AMD64 targets.
2. `repetition.test.mjs`: baseline repetitions; success/total; confidence
   interval; a zero-failure sample is not zero probability.
3. `soak.test.mjs`: warmup, resource slopes, leak detection, expiry cleanup;
   soak is `NOT_RUN` without the facility.
4. `security.test.mjs`: redaction before upload; no secret in evidence; no
   production credential.

Green scope:

- repetition and soak policy modules; evidence extensions.

Gate: the matrix result is scoped and reproducible; a missing target is
`NOT_RUN`, never dropped.

---

## Ticket sequence

Each row is one ticket. A ticket is not done until its Red tests were observed
failing, Green passes, and its gate contract is recorded.

| Ticket | Title | Depends on |
|---|---|---|
| N-01 | natenv contract skeleton: modes, preflight, OKF, state, session, verify | — |
| N-02 | asset snapshot, install, CLI shim, four gate facts | N-01 |
| N-03 | lab manifest schema, validation, deterministic render | N-02 |
| N-04 | fiveos adapter, status report, diagnose | N-03 |
| N-05 | WAN VM lifecycle and gate registry | N-04 |
| N-06 | namespace routers, routes, services, capture, up-step | N-05 |
| N-07 | build orchestration and provenance | N-06 |
| N-08 | acceptance runner, NAT qualification, evidence | N-07 |
| N-09 | down-step and exact cleanup | N-08 |
| N-10 | gaia adapter and NAT5-GN-06/10 runbook | N-09 |
| N-11 | cross-OS matrix, repetitions, soak | N-10 |

Parallelism:

- N-01 must finish first.
- N-02 can proceed with N-03 after N-01.
- N-04 can proceed with N-05 only after N-03.
- N-08 can be developed against fake adapters after N-06; the live gate waits
  for N-05 and the environment.
- N-10 is the integration gate and is not parallelized with N-09.

## Verification commands

Per phase:

```text
node --test tests/*.test.mjs
node scripts/verify.mjs
natenv verify
```

Before a live claim:

```text
natenv status
natenv up
natenv test
natenv down
```

Before the gaia integration claim:

```text
bash fixtures/lab/run.sh gate fixtures/lab/evidence/<run-id>
bash fixtures/lab/bind-aliases.sh --windows-pair <ipv4> <ipv4>
bash fixtures/lab/assert-source-tuples.sh --pcap <pcap0>
bash fixtures/lab/nat-qualify.sh --profile single,double --evidence <dir>
```

## Environment preparation (the "1" step)

The current host already satisfies the FiveOS half:

- fiveos status: all five targets ready, Windows and Ubuntu VMs running,
  AMD64 container running;
- Docker and Docker Compose available;
- natenv control is absent: no `~/.claude/skills/natenv/`, no
  `~/.natenv/state/lab.json`, no `natenv` command.

The first live run therefore needs:

1. N-01 and N-02 installed.
2. The Ubuntu Server WAN VM media or template, and its license/account gate.
3. WAN VM autoinstall, first boot, admin SSH, and `wan-vm/bootstrap.sh`.
4. The five targets' admin SSH paths and the Windows second alias gate.
5. `natenv up` to a ready lab, then the §10.20 runbook.

Until step 2–5 complete, every live test is `NOT_RUN` with the missing facility
named. That is the correct result, not a pass.

## Risks

| Risk | Mitigation |
|---|---|
| WAN VM media/license absent | portal gate; no unapproved download |
| Windows admin SSH or credential absent | consent/external gate; DPAPI CLIXML |
| macOS route change needs sudo | consent gate; exact add/remove |
| Capture permission | consent gate; per-service capture |
| FiveOS target stopped | prerequisite block, never a container substitute |
| OKF and snapshot diverge | hash verify; `ASSET_DIVERGED` blocker |
| Docker Desktop NAT workaround returns | WAN VM namespaces only; no bridge NAT for experimental traffic |
| Product adapter missing | `INPUT_REQUIRED`, never a pass |
| Live lab short-circuited in unit tests | live tests gated; `NOT_RUN` named |
