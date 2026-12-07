# natenv — control skill design

Status: design stage. This document is the build contract. No runtime script,
gate card, or state file exists yet; implementation follows the Red-Green-
Refactor order in `IMPLEMENTATION-PLAN.md`.

The skill is the control plane for the native-OS WAN/NAT/VoIP/P2P laboratory.
Its standing relative to `natenv-okf` is the same as `fiveos-on-mac` relative to
`fiveos-on-mac-okf`: one skill decides and acts, the other supplies cited facts.

---

## 1. Mandate

`natenv` MUST make these commands real:

```text
natenv status
natenv up
natenv down
natenv test
natenv operate
natenv build
natenv qualify
```

The immediate external acceptance is the gaia-network NAT5-GN-06/10 gate, which
checks exactly:

```text
test -f ~/.claude/skills/natenv/SKILL.md
test -d ~/.claude/skills/natenv/natenv
test -f ~/.natenv/state/lab.json
natenv status        # exit 0, WAN VM running, admin SSH answered
```

The skill MUST satisfy that gate without weakening it. A blocked facility is
reported as `NOT_RUN` with the facility named; it is never converted into a pass.

## 2. Position: three planes

| Plane | Owner | Purpose |
|---|---|---|
| Knowledge | `natenv-okf` | Topology, address plan, NAT semantics, profiles, acceptance matrix, evidence schema, diagnostic facts |
| Assets | `natenv/natenv/` | Byte-identical mirror of `natenv-okf/EXEC_ASSETS`: lab wrapper, WAN VM cloud-init, namespaces, routes, services, capture, fixtures, adapters, evidence collectors |
| Control | `SKILL.md` + `scripts/` | Mode routing, state, gates, orchestration, evidence assembly, cleanup |

The planes are separate on purpose.

- `SKILL.md` MUST NOT duplicate guide facts. No address-plan table, NAT profile
  definition, acceptance table, or evidence-field list belongs in the manual.
  A fact query goes through `natenv-okf`.
- Runtime scripts MUST NOT read `natenv-okf/EXEC_ASSETS` or OKF pages directly.
  They use the verified snapshot under `natenv/natenv/`.
- The snapshot MUST be hash-identical to the canonical asset root. Divergence is
  a blocker (`ASSET_DIVERGED`), never a warning.
- The control owns modes, state, gates, process lifecycle, and orchestration.
  Those are not knowledge facts and are not placed in `natenv-okf`.

## 3. Standing relative to `fiveos-on-mac`

`fiveos-on-mac` owns the five targets: macOS ARM64 host, Windows ARM64,
Windows AMD64 userland, Ubuntu ARM64, and Ubuntu AMD64 container. `natenv` MUST
call that skill for target status, up/down, and `operate`; it MUST NOT duplicate
fiveos provisioning.

`natenv` owns everything the five-target skill does not:

- the Ubuntu Server WAN VM;
- the `wan` and `ns-a`..`ns-e` namespaces and their routers;
- client routes and Windows aliases;
- Asterisk, Coturn, P2P bootstrap/relay, observers, and capture;
- build, acceptance, NAT qualification, evidence, and cleanup orchestration.

The adapter is `scripts/fiveos.mjs`. It resolves the sibling skill in this order:
`NATENV_FIVEOS_SKILL`, the canonical path recorded by `natenv install` in
`~/.natenv/state/install.json`, the sibling of this skill, then the
repository-level sibling recorded at install time. It shells out to the skill's
public scripts (`status.mjs`,
`operate.mjs`, `up-step.mjs`, `down-step.mjs`) and parses their JSON. If the
skill is absent, the result is `NOT_RUN: fiveos-on-mac` with exit 4. It never
falls back to an in-process substitute.

## 4. Directory layout

```text
.claude/skills/natenv/
├── SKILL.md                      # control manual
├── DESIGN.md                     # this design
├── IMPLEMENTATION-PLAN.md        # phases, tests, acceptance
├── IMPLEMENTATION-LEFTOVERS.md   # deliberate limits, if any
├── natenv.manifest.json          # asset snapshot manifest
├── natenv/                       # runtime asset snapshot (mirror)
│   ├── MANIFEST.json
│   ├── lab
│   ├── wan-vm/
│   ├── netns/
│   ├── routes/
│   ├── build/
│   ├── adapters/
│   ├── media/
│   ├── evidence/
│   ├── tests/
│   ├── scripts/
│   ├── config/
│   ├── bootstrap/
│   ├── jobs/
│   ├── validation/
│   ├── vm/
│   └── ...
├── schemas/
│   ├── lab.manifest.schema.json
│   ├── state.schema.json
│   ├── session.schema.json
│   ├── status.schema.json
│   ├── run.schema.json
│   └── gate.registry.schema.json
├── bin/
│   └── natenv                    # shell shim; execs scripts/natenv.mjs
├── scripts/
│   ├── natenv.mjs                # CLI entry point
│   ├── preflight.mjs             # host prerequisite evaluator
│   ├── mode.mjs                  # mode and argument parser
│   ├── verify.mjs                # skill self-check
│   ├── verify-assets.mjs         # asset manifest verifier
│   ├── sync-assets.mjs           # build-time snapshotter
│   ├── okf.mjs                   # knowledge-plane resolution and query
│   ├── fiveos.mjs                # five-target adapter
│   ├── state.mjs                 # state store, atomic writes, lock
│   ├── session.mjs               # durable gate session
│   ├── run-log.mjs               # JSONL run log
│   ├── gate.mjs                  # gate registry, card renderer, state machine
│   ├── gate-answer.mjs           # verify one human answer
│   ├── manifest.mjs              # lab manifest validate and render
│   ├── status.mjs                # read-only status report
│   ├── diagnose.mjs              # read-only decision tree
│   ├── up-step.mjs               # one orchestration step
│   ├── down-step.mjs             # one stop step
│   ├── operate.mjs               # one target operation
│   ├── wan-vm.mjs                # WAN VM lifecycle
│   ├── netns.mjs                 # namespace router lifecycle
│   ├── routes.mjs                # client route lifecycle
│   ├── services.mjs              # lab service lifecycle
│   ├── capture.mjs               # capture start/stop/collect
│   ├── endpoints.mjs             # product adapter lifecycle
│   ├── build.mjs                 # build orchestration
│   ├── test.mjs                  # acceptance orchestration
│   ├── runner.mjs                # one acceptance-matrix entry
│   ├── qualify.mjs               # NAT qualification profiles
│   ├── evidence.mjs              # evidence index, schema, report
│   ├── cleanup.mjs               # exact cleanup order
│   └── install.mjs               # project-to-home install, CLI shim
└── tests/
    ├── contract.test.mjs
    ├── independence.test.mjs
    ├── home-path.test.mjs
    ├── mode.test.mjs
    ├── preflight.test.mjs
    ├── okf.test.mjs
    ├── fiveos-adapter.test.mjs
    ├── state.test.mjs
    ├── status-report.test.mjs
    ├── manifest.test.mjs
    ├── gate.test.mjs
    ├── gate-answer.test.mjs
    ├── up-step.test.mjs
    ├── down-step.test.mjs
    ├── operate.test.mjs
    ├── wan-vm.test.mjs
    ├── netns.test.mjs
    ├── routes.test.mjs
    ├── services.test.mjs
    ├── capture.test.mjs
    ├── build.test.mjs
    ├── test-orchestration.test.mjs
    ├── qualify.test.mjs
    ├── evidence.test.mjs
    ├── cleanup.test.mjs
    ├── install.test.mjs
    └── asset-manifest.test.mjs
```

## 5. CLI

`natenv` is shell-invocable because the gaia gate calls `natenv status` from
bash. The CLI is one ESM entry point with a stable JSON contract.

### 5.1 Modes

| Mode | Meaning |
|---|---|
| `status` | Read-only report of targets, WAN VM, lab networks, routes, services, capture, and last run |
| `up` | One orchestration step toward a ready lab |
| `down` | One stop step; state preserved |
| `test` | Validate the acceptance matrix and run it through the configured runner |
| `operate` | One exec/copy/admin action on one target |
| `build` | Build one product for one target |
| `qualify` | Apply, observe, and reset one NAT qualification profile |
| `install` | Install the skill, asset mirror, state root, and CLI shim |
| `verify` | Verify the installed skill, OKF freshness, asset hashes, and gate registry |
| `diagnose` | Read-only decision tree and next action |

`status`, `up`, `down`, `test`, `operate`, `build`, and `qualify` are the
normative modes. `install`, `verify`, and `diagnose` are control-plane
maintenance modes required by the external gate and by reproducible operation.

### 5.2 Argument rule

For the Claude-facing invocation, the first line carries one mode token. A
second token on that line is `USAGE`. Detail after the first newline is the
request. No token means `status`. The CLI flags are not request text:

```text
natenv status [--json]
natenv up-step [--json]
natenv up [--json]                  # alias of one up-step
natenv down [--json]
natenv test [--matrix FILE] [--runner FILE] [--json]
natenv operate --alias NAME (--command CMD | --copy SRC [--dest DST]) [--admin]
natenv build --target ID --product NAME [--revision REV] [--json]
natenv qualify --profile ID [--client ID] [--json]
natenv install [--prefix DIR] [--force]
natenv verify [--json]
natenv diagnose [--json]
```

Unknown mode, unknown flag, or a missing required value exits 2. No mutation
happens before argument validation.

### 5.3 Exit map

| Code | Meaning |
|---|---|
| 0 | ok |
| 2 | usage |
| 3 | human gate required |
| 4 | prerequisite absent (`NOT_RUN` facility) |
| 5 | provisioning failed |
| 6 | validation failed |
| 7 | lock held |
| 8 | shutdown incomplete |
| 9 | reduced capability |
| 10 | internal error |

The exit code is the machine result. The JSON payload carries the detail.

## 6. State model

### 6.1 Root and files

```text
~/.natenv/
├── state/
│   ├── lab.json            # the external gate reads this exact path
│   ├── install.json        # canonical repo, OKF, and fiveos paths
│   ├── inventory.json      # resolved FiveOS target inventory
│   ├── manifest.json       # validated lab manifest snapshot
│   ├── readiness.json      # last readiness verdict
│   ├── session.json        # one active gate, atomically written
│   ├── blocker.json        # last blocker, atomically written
│   └── lock               # O_EXCL lock
├── runs/
│   └── <run-id>/
│       ├── run.json
│       ├── manifest.json   # resolved manifest for this run
│       ├── agent/          # per-target command results
│       ├── logs/           # stdout, stderr, product events
│       ├── capture/        # pcap per node/router/observer
│       └── evidence/       # evidence index and artifacts
└── logs/
    └── run.jsonl
```

Rules:

- State is written atomically: write a temporary file with mode 0600, then
  rename. No partial state is observable.
- Only one mutation holds the lock. A held lock exits 7; a stale lock is
  reported with its owner and age, never deleted silently.
- State never lives under an asset root.
- A run directory is unique: UTC timestamp plus random suffix. A failed run is
  preserved.
- Evidence is hashed and indexed before cleanup.
- `state/lab.json` is written only from observed facts. `natenv install` creates
  an initial record with `status: NOT_RUN` and `wan_vm.running: false` when the
  file is absent; that is an honest empty state, not a readiness claim. `status`
  never writes the file; `up` replaces it from probes.
- `state/install.json` records the canonical `repo_root`, `okf_source`, and
  `fiveos_source`. It is the path bridge between the project copy and the
  installed copy under `~/.claude/skills/natenv/`.

### 6.2 `state/lab.json`

```json
{
  "schema": "natenv-state/v1",
  "generated_at": "<ISO-8601>",
  "wan_vm": {
    "name": "<vm name>",
    "address": "<OOB address>",
    "running": true,
    "admin_ssh": "answered",
    "kernel": "<observed>",
    "last_seen": "<ISO-8601>"
  },
  "targets": [
    {"id": "macos-arm64", "running": true, "emulation": "none"}
  ],
  "lab_networks": [
    {"id": "ns-a", "profile": "single-basic", "present": true}
  ],
  "routes": [
    {"target": "windows-arm64", "prefix": "<from manifest>", "present": true}
  ],
  "services": [
    {"id": "p2p-bootstrap", "namespace": "wan", "ready": true}
  ],
  "capture": {"active": false, "last_path": null},
  "matrix": {"entries": 0, "required": 0},
  "last_run": {"run_id": null, "status": "NOT_RUN"}
}
```

`status` merges this record with live probes. A probe that cannot answer is
reported as `unknown`, never as `true`.

### 6.3 Session and blocker

Session states mirror the proven `fiveos-on-mac` protocol:

```text
AUTO -> GATE_CARD -> VERIFY -> RESUME | REINSTRUCT
                              -> FALLBACK | BLOCKED
```

- `session.json` carries `schema`, `mode`, `state`, `gate`, `activeGate`,
  `attempts`, `updatedAt`.
- `blocker.json` carries `schema`, `gate`, `reason`, `evidence`, `resume`, `at`.
- A human "done" is a trigger, never evidence. Only the gate predicate exits 0
  into `RESUME`.
- Three failed attempts with a fallback enter `FALLBACK`; no fallback enters
  `BLOCKED`.
- One active gate at a time.

## 7. Lab manifest: one source of truth

The manifest is the only editable input for topology. Scripts receive rendered
arguments; they never carry a second address table.

`lab.manifest.json`, schema `natenv-lab-manifest/v1`:

```json
{
  "schema": "natenv-lab-manifest/v1",
  "run": {"profile": "distributed-fiveos", "seed": null},
  "fiveos": {"inventory": "inventory.json", "required": ["macos-arm64"]},
  "wan_vm": {
    "name": "<vm name>",
    "oob_address": "<from guide>",
    "autoinstall": "wan-vm/autoinstall.yaml",
    "netplan": "wan-vm/netplan.yaml",
    "bootstrap": "wan-vm/bootstrap.sh"
  },
  "clients": [
    {
      "id": "A",
      "target": "windows-arm64",
      "source": "<alias>",
      "tunnel": "<prefix>",
      "namespace": "ns-a",
      "profile": "single-basic"
    }
  ],
  "routers": [],
  "services": [],
  "acceptance": {"matrix": "tests/matrix.json"},
  "thresholds": {},
  "redaction": {"exclude": ["private/", "keys/"]}
}
```

Validation MUST reject:

- a schema mismatch;
- an address outside the plan the OKF supplies;
- an experimental use of the OOB prefix;
- a duplicate alias or overlapping prefix;
- a client with no route to the WAN VM;
- a client with no namespace mapping;
- a required service without a namespace and address;
- a required matrix entry with no runner;
- a threshold that changed inside an existing run.

Rendering produces, deterministically:

- WAN VM autoinstall and netplan;
- `create-client-router.sh` arguments per client;
- route arguments per target;
- Asterisk, Coturn, and P2P server configuration;
- the acceptance matrix;
- the optional gaia adapter manifest.

A profile change is a new run. A completed run is never mutated in place.

## 8. Phase model and step protocol

Phase order is fixed:

```text
inventory -> preflight -> wan-vm -> toolchain -> build -> install
-> lab-up -> endpoints -> path-acceptance -> product-tests
-> evidence -> cleanup
```

`up-step.mjs` runs exactly one phase action, one pending read, one gate check,
and at most one auto step. It never loops internally. The caller repeats the
command on `continue`.

`natenv-up-step/v1` actions:

| Action | Meaning | Caller |
|---|---|---|
| `done` | Ready | Report and stop |
| `continue` | Step made progress | Call again |
| `gate` | Human gate | Print `card` verbatim; end turn |
| `repair` | Safe narrow repair needed | Run `diagnose`, apply safe repair, retry |
| `wait` | Lock or service settling | Wait, retry |
| `block` | Unresolved condition | Report `reason` and `evidence`; stop |

Idempotency rules:

- Inspect before mutate. An absent dependency is installed; an existing one is
  not overwritten silently.
- A generator refuses an existing live configuration; the operator stops and
  archives first.
- A reboot gate checkpoints the session; the next invocation verifies the gate
  before any mutation.
- A timeout kills the local transport, not remote children. Long-lived nodes
  are stopped through OOB control and their process trees are recorded.

## 9. Gates

`natenv/gates.json` is the gate registry, schema `natenv-gate-registry/v1`.
Each step carries:

```text
id, stage, class, title, why, actions[], verify{kind,name}, timeout_seconds,
fallbacks[], safety[]
```

Classes: `auto`, `consent`, `gui`, `portal`, `oobe`, `reboot`, `hardware`,
`external`. Only `auto` is executed by the skill. Every other class returns a
card.

Required gate steps:

- WAN VM media, license, and autoinstall consent;
- WAN VM first boot and guest credential enrollment;
- admin SSH to the WAN VM and to every target;
- Windows second alias installation;
- host route changes on macOS (sudo consent);
- Windows route and firewall changes (UAC/admin consent);
- Ubuntu container route and forwarding changes;
- Build Tools / libclang availability;
- audio permission for media scope;
- lab network construction and destructive cleanup;
- external portal downloads or accounts.

Every gate MUST have a machine predicate. A gate whose "done" cannot be
verified is `UNSUPPORTED` and blocks; the skill never trusts a human claim.
The predicate kinds are:

- `internal`: a skill script returns 0;
- `fiveos`: a `fiveos-on-mac` script returns 0;
- `natenv`: a live probe (SSH, `ip netns`, route, service socket) returns 0;
- `state`: a state field transitions to the required value.

Cards are English, rendered once, and printed verbatim. No reformatting, no
translation, no extra question.

## 10. WAN VM lifecycle

`wan-vm.mjs`:

| Action | Behavior |
|---|---|
| `provision` | Create the Ubuntu Server VM from approved media and autoinstall; a missing media/license/account is a portal gate |
| `boot` | Start the VM and wait for OOB SSH within the deadline |
| `status` | Report running, admin SSH, kernel, and lab tool versions |
| `bootstrap` | Copy and run `natenv/wan-vm/bootstrap.sh` as root; verify `/var/lib/natenv/bootstrap.json` |
| `stop` | Graceful stop only; state preserved |
| `destroy` | Only an explicit run-owned VM identity; never a user VM |

The WAN VM is the only lab host with root network authority. It owns the `wan`
and client router namespaces. Product binaries never run as root.

If `fiveos-on-mac` registers the WAN VM as an alias, the adapter uses
`fiveos operate`; otherwise it uses the same BatchMode SSH contract directly.
Credentials are per target, stored outside the repository, and never printed.

## 11. Lab network lifecycle

- `netns.mjs` applies `natenv/netns/create-client-router.sh` once per client and
  profile, then verifies `ip netns list`, `ip rule`, veths, and nftables. Destroy
  runs in reverse order. Repeated apply is refused; repeated destroy is
  idempotent.
- `routes.mjs` applies `natenv/routes/*` through the target's native path. It is
  idempotent and reversible. Removal restores the pre-run table exactly; it
  never flushes a table it did not create.
- `services.mjs` starts Asterisk, Coturn, P2P bootstrap/relay, observers, and
  capture in the `wan` namespace. Readiness is protocol-level, not just a
  process check.
- `capture.mjs` starts capture before discovery, stops and flushes it, reads the
  ring suffix, and collects per-service pcap. A capture is evidence only when it
  records the source tuple, translation, and timestamp of the same exchange.
- `endpoints.mjs` installs and drives product adapters per the asset contract:
  `prepare`, `start`, `stop`, `kill`, `device-id`, `send`, `event`, `collect`.
  A missing adapter is `INPUT_REQUIRED`, never a pass.
- Every mutation records command, exit code, stdout, stderr, and timestamp in
  the run log.

## 12. Build orchestration

Input: target id, repository revision, PJSIP artifact triple, product name.

- Ensure the target toolchain through `fiveos-on-mac`; a stopped target is a
  prerequisite block.
- Build natively on the target through `fiveos operate`. No Linux container
  substitutes for native Windows or macOS validation.
- One build at a time to respect host resources.
- Record source SHA, lock hash, toolchain, image id, artifact path, and artifact
  hash.
- Stage artifacts under the repository's vendor path only after hash
  verification. A partial matrix is never committed as complete.
- Product adapters are built from the repository source. The gaia adapter is the
  first concrete adapter; `doors` follows the same contract.

## 13. Test orchestration

`test.mjs`:

1. Validate the matrix with `natenv/tests/run-acceptance.sh`.
   Without `NATENV_RUNNER`, the script exits 3 and the result is `NOT_RUN`;
   matrix validation is not an acceptance pass.
2. Bind `NATENV_RUNNER` to `scripts/runner.mjs`.
3. For each required entry:
   - resolve target ids, NAT profile, expected path, and required services;
   - ensure the lab is up;
   - start capture before discovery;
   - drive the product adapter (send/call/media);
   - collect events, state, pcap, counters, and timing;
   - assert the entry's expected path and evidence;
   - stop capture and collect.
4. Write `run.json` and `evidence/index.json`; validate against
   `natenv/evidence/schema.json`.
5. Run `natenv/evidence/report.py`; any `FAIL` or `NOT_RUN` fails the run.

Result scopes are explicit: `STATIC_CHECKED`, `INFRA_CLI`, `PATH_PASS`,
`NAT_PASS`, `PRODUCT_PASS`, `MEDIA_PASS`, `SOAK_PASS`, `NOT_RUN`,
`UNSUPPORTED`, `INPUT_REQUIRED`, `HUMAN_ACTION_REQUIRED`, `REBOOT_REQUIRED`.
A higher scope never absorbs a lower one silently.

Repetitions and soak follow the policy in the OKF: version-controlled
thresholds, success/total, confidence interval, and resource slopes. Zero
observed failures is not zero probability.

## 14. NAT qualification

`qualify.mjs` supports the profiles the OKF defines:

- `single-basic`, `double-basic`;
- `single-port-preserve`, `single-eim-apdm`, `single-symmetric`;
- `fault-cut`, `fault-udp-block`, `impair-wan`.

Axes are separate and each is recorded qualified or not:

- mapping;
- filtering;
- lifetime;
- port allocation;
- hairpin;
- TCP state behavior, separate from UDP classification.

Rules:

- Apply a finite fixture, verify, reset. A fixed-port fixture is never applied to
  arbitrary dynamic product ports.
- Double NAT qualifies each stage separately and captures both translations.
- A profile change is a new run.
- A successful path does not qualify symmetric or full-cone behavior.

## 15. Evidence

Every run writes the OKF evidence schema. Required fields include:

`run_id`, scenario, seed, target ids, rust/pjsip triples, emulation label,
host/guest OS, image ids, source SHAs, lock hash, topology, `nat_profile_id`,
`qualification_hash`, link profile, resources, expected/observed path,
setup/media start, RTT percentiles, loss/jitter definitions, decoded hash,
correlation, lag, drift, gaps, clipping, bytes direct/relay, reconnect,
resource deltas, assertions, status, exit code.

Artifacts:

- application events;
- per-target agent results;
- pcap per node, router, and observer;
- nftables, conntrack, and route state;
- RTP/RTCP statistics;
- WAV/PCM originals and hashes;
- build and install records.

Rules:

- Every artifact path is per service; a capture ring suffix is read, not assumed.
- Missing evidence is `NOT_RUN`, never a silent pass.
- Assertions carry expected, observed, threshold, and evidence.
- The evidence index hashes every file.
- Secrets, private keys, and production credentials are excluded before upload.
- The gaia adapter additionally writes the five §10.20 files into the gaia run
  directory: `source-tuples.json`, `pcap0.pcap`, `nat-state.json`,
  `conntrack.txt`, `nft-counters.txt`.

## 16. Cleanup

Exact order:

1. Stop products gracefully; after the deadline, terminate the process tree.
2. Stop and flush captures; collect guest and infrastructure state.
3. Hash and archive the complete run; verify the copied artifacts.
4. Disable native tunnels; uninstall Windows tunnel services.
5. Bring the lab down with the actual overlay sequence.
6. Stop run VMs; keep immutable templates; delete clones only by explicit
   identity.
7. Remove exact created firewall and route rules; stop the host outer relay.
8. Confirm no residual processes, listeners, interfaces, or routes.

Prohibitions:

- no global prune;
- no host-wide firewall flush;
- no blanket firewall disable;
- no deletion of arbitrary host routes, VM disks, or user files;
- no silent destruction of templates;
- no deletion of failed-run evidence.

`down` stops only and preserves state. `cleanup --run <id>` is bound to one run
identity and reports residue truthfully.

## 17. Security

- Credentials are per target and never shared. They live in a secret store,
  never in the repository, chat, or logs.
- Root is used only for network construction. Product binaries run unprivileged.
- No privileged product containers, host-network containers, or Docker-socket
  mounts into a system under test.
- The retained single-PC Docker mode is opt-in for infrastructure only. Its
  containers are not product SUTs and never substitute for a native target.
  Docker bridge NAT is never used for experimental packets.
- No public listener, public fallback, or production credentials.
- Evidence may contain SIP identities, private addresses, and plaintext media;
  access is restricted and redaction is explicit before upload.
- Private keys are never collected in ordinary artifacts.
- Trust assumptions are explicit: a cooperative SUT with configurable bind,
  bootstrap, relay, and candidate policy. Hostile arbitrary-binary containment
  is a separate hardening scope.
- A denial is a blocker, never a pending state.

## 18. Status and diagnostics

`status` is read-only. It names, in fixed order:

1. the five FiveOS targets;
2. the WAN VM;
3. lab networks;
4. client routes;
5. services;
6. capture;
7. the last run.

A `false` state is reported as stopped; it is never dropped from the report.

The default text report includes the exact compatibility lines the gaia gate
greps:

```text
WAN VM: running
admin SSH: answered
```

A not-ready facility prints `WAN VM: stopped` or `admin SSH: unreachable` and
`status` still exits 0 when the report itself succeeded; readiness is a field,
not the exit code. An unreadable state root exits 4.

`diagnose` follows the OKF decision tree:

1. target identity and emulation label;
2. OOB and target reachability;
3. client route to the WAN VM;
4. namespace router and NAT profile;
5. product protocol;
6. media quality.

It captures facts before mutation and recommends the narrowest next action. It
never reinstalls automatically.


---

Knowledge-plane integration, assets and installation, output schemas, test
strategy, Definition of Done, deliberate limits, the `SKILL.md` contract, and
normative sources are in `CONTRACTS.md`.
