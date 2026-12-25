---
description: Inspect reviewed tickets for contract-to-test gaps and record omissions.
disable-model-invocation: true
---

# CRITICAL — NON-INTERACTIVE, END-TO-END EXECUTION

> **Argument rule:** Arguments = space-separated tokens on this command's own line only; a newline ends them.
> Free-form text after the first newline is input to incorporate — never a reason to reject.

MUST run uninterrupted, non-interactively through the final Step. DO NOT ask, confirm, wait, or end the turn early.
Decide from code, types, tests, docs, and local conventions; choose minimal, backward-compatible, reversible changes.
STOP only on final-Step completion or an unresolvable external blocker.
OUT: final report only — outcome, artifacts, validation, assumptions, external blockers, risks.

# /find-omissions

Role: inspect every reviewed ticket — verify its contracts are fully and accurately translated into test code. gaps → record as structured omission tickets for the next implementation loop.

**Path anchor.** `CMD: printf '%s/.claude\n' "$(git rev-parse --show-toplevel)"` → `CLAUDE_DIR`. MUST use that literal path in later blocks; do not re-run `git rev-parse`.

## Language Protocol

MUST: chat Japanese · code comments English · design docs/plans/tasks English · runtime logs English.

## Pre-flight — graph artifact + unfinished-run + consolidation validation (mandatory)

Graph argument: none.
- The GRAPH is a package artifact: `RFC-GRAPH.json` in the current directory, or the unique `*-GRAPH.json` when the canonical name is absent. `validate-graph-arg.js` resolves it; no argument selects or overrides it.
- An optional fixed operator directive may accompany the invocation. It is an instruction, not a path. An invocation carrying one means a previous run is being resumed; the detector decides the mode. Never ask the human about it.

Gate — one invocation; the script owns the order, the reset and the verdict:
```bash
bash "$CLAUDE_DIR/scripts/tickets/find-omissions-preflight.sh" || exit 2
```
Read the printed `MODE:` line and act on it:
- `MODE: CLEAN` — continue from Step 1.
- `MODE: RESUME` — continue from Step 2. The wrapper has already removed the transient `_tmp-*` files it named; omissions that existed only in a removed scratch file are re-recorded by re-inspection. Do not ask the human; decide everything and complete.
- exit2 — stop. The wrapper has printed which gate failed and why. Fix it and re-run.

What the wrapper checks, in this order (all read-only until the reset):
1. `validate-graph-arg.js` — the package GRAPH artifact resolves to exactly one file. `MISSING` (no artifact) and `AMBIGUOUS` (two candidates) are distinct stops.
2. `require-consolidated-manifest.js` — a `./manifests/CONSOLIDATED-MANIFEST-*.json` exists, **or** the stub scan finds 0 stubs. The 0-stub pass prints **SKIP Step 1** and the wrapper carries that into its summary.
3. `detect-unfinished-find.js` — mechanical proof that a previous run stopped before Step 9:
   - CLEAN: no remanded ticket outside PX, no boundary `find.status` of `IN_PROGRESS`, no `_tmp-check-target-tickets-cmds-*.json`, no `_tmp-omissions-*.json`.
   - UNFINISHED: the wrapper runs the detector once more with `--reset` to remove only the transient `_tmp-*` files it named; nothing else is edited.
   - A malformed or missing input is reported as a stop, never as incompleteness.

Safety property: the reset runs only after every read-only gate has passed, so a run blocked by an invalid graph or an unconsolidated stub tree keeps the omissions its interrupted run recorded.

## Overview

flow: Step 1 re-ticketize (auto; never ask) → inspection loop: `get-next-check-target-ticket.js` → inspect → on gap: `add-omission-ticket.js` appends to `_tmp-omissions-*.json` → repeat. A RESUME run uses the same flow; the detector has already cleared the stale queue so Step 2 rebuilds it from the current Tickets.json.

## How the Script Works

Each `get-next-check-target-ticket.js` run:
1. auto-creates `_tmp-omissions-<ts>.json` (holds recorded omissions) and `_tmp-check-target-tickets-cmds-<ts>.json` (queue of reviewed/remanded tickets) if missing.
2. pops next unchecked ticket: marks `done:true` (persisted), sets ticket `status:"remanded"` in Tickets.json (`[!]` symbol shows in `list-phases-and-tickets.js`).
3. displays: `Total N tickets to inspect. Inspecting ticket M/N.` + full `show-ticket-context.js --for-spec --no-implementation-order` output.
4. exits; waits for AI to analyze and act.

## ABC Inspection Criteria

invariant: evaluate all 3 for EVERY ticket via actual source code — never rely solely on `show-ticket-context.js` output (may be stale).

### Criterion A — Contract Translation

Question: are all contracts (Precondition/Postcondition/Invariant) accurately translated into test code?
check per `Contracts` entry — Precondition: test sets up exact input condition? Postcondition: test asserts exact output/state? Invariant: test/assertion verifies it holds?

Pass example: Contract says "Precondition: input is a valid email" → test has `let input = "user@example.com";`
Fail example: Contract says "Postcondition: returns Ok with user object" → test only checks `result.is_ok()`, never the user object fields.

### Criterion B — Violation Detection

Question: would every contract violation be caught by an existing test assertion?
check: precondition-check removed → caught? postcondition violated → assertion fails? invariant broken → detected?

Pass example: removing input validation → invalid-input test would fail.
Fail example: contract says "must not overflow" but the only test uses values far below the boundary.

### Criterion C — Test Precision

Question: are tests precise/unambiguous, or loose/sloppy?
check for: too-broad assertions (`assert!(result.is_ok())` when field checks are needed) / missing negative tests (happy-path only) / stale or commented-out tests / circular reasoning (test uses the logic being tested) / low-coverage masking (`unwrap()` without error context, unjustified `#[allow(...)]`).

## Step-by-Step Inspection Procedure

### Step 0 — Deterministic detection and judgment ledger (mandatory, additive)

```bash
node "$CLAUDE_DIR/scripts/tickets/omission-gap-scan.js" --cwd=. --tickets=Tickets.json --out=OMISSION-GAP-SCAN.json
```

must-fix findings → `apply-omission-findings.js`: one ticket per stable key; unsourced → improvement backlog; design surface → `DESIGN-AMENDMENT-QUEUE.json`.
judgment obligations → AI adjudicates; record PASS/FAIL/NOT_APPLICABLE/NOT_VERIFIABLE + evidence + normative source through the ledger CLI:
```bash
echo '{"surface":"contract","assetId":"C001","criterion":"A","status":"PASS","evidence":[{"file":"src/a.rs","line":1}],"normativeSource":"contract:C001"}' | node "$CLAUDE_DIR/scripts/tickets/lib/judgment-ledger.js" --cwd=.
```
then:
```bash
node "$CLAUDE_DIR/scripts/tickets/apply-omission-findings.js" --cwd=. --report=OMISSION-GAP-SCAN.json
node "$CLAUDE_DIR/scripts/tickets/omission-detection-gate.js" --cwd=. --tickets=Tickets.json --require-converged
```

gate exit≠0 → uncovered / notMeasured / blocked / calibration failed / convergence not reached: repair and re-run; do not proceed. The open-tickets blocker after this run created omission or repair tickets is the normal exit-10 handoff: stop and return instead of repairing.
report-only target (any package): pass `--report-only` to the scripts named below; no file is written.
then Step 1 unchanged.

### Step 0.1–0.5 — v3 measured coverage full flow (non-interactive)

The v3 flow is one non-interactive script. The operator never invokes these steps separately.

```bash
node "$CLAUDE_DIR/scripts/tickets/find-omissions-run.js" --cwd=.
```

- Step 0.1 inventory: `build-contract-inventory.js --cwd=.` — canonical clauses from normative artifacts only.
- Step 0.15 inventory detail: every clause has a canonical key; the run writes `CONTRACT-INVENTORY.json` and `TEST-INDEX.json` beside `CONTRACT-COVERAGE.json` when it is not report-only.
- Step 0.2 test index: `build-test-index.js --cwd=.` — every configured test-root file indexed or reported.
- Step 0.25 disposition worklist: `OMISSION-CLASSIFICATION-WORKLIST.json` lists every UNCLASSIFIED clause with key, contractId, element, text, source and owners. No applicability is guessed by the harness.
- Step 0.3 coverage and AI disposition: write `OMISSION-DISPOSITIONS.json` with a `rules[]` declaration and one `dispositions[]` record per clause. A record is structured, never free prose: `TESTABLE` needs a mapped non-ignored test and a fresh proof; `DESIGN_PREDICATE`, `PROCESS`, `EXTERNAL` and `NOT_APPLICABLE` need a resolving `ruleId`, `normativeSource`, `evidence` and `evidenceDigest` (plus predicate/command/owner/reason where the status requires them); `DEFERRED` needs owner, reason, normativeSource, createdAt and a future expiresAt. A `TESTABLE` record may carry an optional proof plan `proof: {mutation: {file, find, replace}, command}`; it supplies the first proof when no earlier proof exists. Absent or malformed plan → `PROOF_PLAN_MISSING` repair; never guessed. `scan-clause-coverage.js --cwd=.` computes mapped, proved and remainder from the validated dispositions.
- Step 0.4 proofs: `find-omissions-run.js` executes stale or missing proofs itself; `run-detection-proofs.js --cwd=. --proofs=changed` remains the standalone audit form. Reuse requires exact `inputsDigest` match over clause key, mutation target bytes, mutation instruction, mapped test, runner command, dependency closure, engine, adapter and toolchain. `proofCache` reports reused/rerun/missing/invalidatedBy; `--report-only` executes zero proofs and writes nothing. A proof whose source, test, command, closure, engine, adapter or toolchain changed is never reused.
- Step 0.5 gate: `omission-detection-gate.js --cwd=. --v3` — ordered inventory, test-index, dispositions, coverage, proof, repair, remainder, debt, convergence, open-ticket and anti-gaming gates. The proof gate accepts only a proof whose `inputsDigest` matches the current inputs. The v3 gate is the only terminal verdict; the legacy Step 0 gate is not completion even when it exits 0.
- False positives: `OMISSION-CLASSIFICATION.json` suppresses only findings classified `falsePositive` with a written reason. A directory name is never an exclusion rule, and a real incomplete implementation under any directory still blocks.

Exit contract:
- exit 0 — complete: remainder = 0, no expired deferral, no unclassified clause, no stale/missing/failed proof, no open ticket, no pending repair.
- exit 10 — measured and incomplete, or a repair remains. When createdTickets > 0 or openTickets > 0 (the open-tickets blocker), exit 10 is a normal successful handoff to the implementation loop: stop and return without re-running or implementing. The created omission and repair tickets stay status todo for /make-ticket.
- Handoff prohibition: do not change the status of any ticket added by this find (reviewed is forbidden), and do not implement or review inside /find-omissions. Repair-and-rerun applies only to repairable disposition, proof, or classification blockers; the open-tickets gate and the no-open-ticket exit-0 predicate stay unchanged.
- A preflight or internal script error is converted to a repair item or a diagnostic repair ticket and reported as 10; it never stops the loop.
- Completed tickets are never reopened; their status is not changed. A live open owner is reused.
- No project-condition stop: a missing adapter, runner, inventory or proof environment follows the repair ladder and becomes an automatic repair or a deduplicated repair ticket.
- No operator approval request: a pre-existing test failure, design mismatch or unresolved finding becomes a ticket or repair item with evidence. The run never stops for a decision.
- Write precondition: the run promotes `Tickets.json` only through `runMutationGate` after `verifyOmissionPlan` proves every added ticket is measured implementation work, the changed phase is at its contiguous partition minimum, and every detected clause has one sink. A refused plan writes nothing and reports `refused` findings with exit 10.
- Budget: `ticket-work-budget.json` v4 measures `contractCount` (distinct RFC contracts per ticket) in addition to the test plan, so an omission ticket cannot grow past the calibrated contract ceiling. `calibrate-work-budget.js` computes the nearest-rank P75 over completed measured tickets; run it after each review round. An uncalibrated ceiling is prohibited.
- Ticket provenance: every generated omission ticket carries `created_at`, a generic `notes` block (affected contract ids, source ticket, resolve/prove/re-run procedure), and `splitReason: budget` when the omission phase holds more than one ticket. A package may append its own mandatory clause with `OMISSION-TICKET-NOTES.json` (`{ "version": 1, "notes": "<clause>" }`) at the package root; the text is appended verbatim and conver never interprets it. A present-but-malformed file is `OMISSION_TICKET_NOTES_INVALID` and writes no ticket.
- Terminal condition: remainder = 0, no open ticket, no pending repair.

This block is additive. The preflight, Steps 1–11 and the reverse section below are unchanged.

Legacy write paths are for pre-v3 packages only. Step 0's `apply-omission-findings.js`, Steps 1–8's `add-omission-ticket.js`, and Step 9's `phasify-omissions.js` each create one ticket per omission and are not the v3 condensation mechanism. When `OMISSION-CONVERGENCE-V3.json` exists, `phasify-omissions.js` refuses the merge and `find-omissions-run.js` is the only writer of `Tickets.json`.

Every legacy omission ticket still carries a measured plan: the clone replaces the source `testUnit` with one planned test per failed evaluation and records `omissionUnits`; a Step 0 finding keeps its own plan and copies the source contracts. `phasify-omissions.js` then runs the shared `condense-tickets.js --apply` and `--gate`, so a pre-v3 package is condensed to the same partition minimum and receives the same derived-state preflight and excluded-phase policy as every other condense caller. A legacy omission with neither a failed evaluation nor a test plan cannot pass the gate; the merge restores the pre-merge `Tickets.json` and stops.

### Step 0.45 — Legacy artifact migration (automatic)

`find-omissions-run.js` migrates v1/v2 artifacts before proofs. Report-only predicts; it writes nothing and executes no proof.

- Proof adoption: `PROVEN` + `restored` + parseable `verifiedAt` + matching `clauseKey` + stable mutation target + source/test/command digests equal current inputs + first lockfile mtime <= `verifiedAt`. Writes `inputsVersion`, `inputsDigest`, `inputs`, `closureScope`, `engineVersion`, `adapterVersion`, `toolchainDigest`, `legacyAdoptedAt`. One mismatch → re-proof; never adopt.
- Mutation stability: `Tickets.json`, `OMISSION-*`, `CONVER-*`, `_tmp-*` → `UNSTABLE_PROOF_TARGET`. Drop the proof, keep the clause unresolved, create/reuse one omission ticket. `CONVER-utils.js` is a source file, not a harness artifact.
- Judgment binding: a v1 judgment without `evidenceDigest` binds only when every cited evidence file mtime <= `enumeration.at`. Writes `evidence[].fileDigest`, `evidenceDigest`, `legacyBoundAt`. Newer or unreadable → unbound, re-judge.
- Repair closure: `unrepairable` is closed. A terminal or absent diagnostic ticket closes the record (`closedAt`, `resolution`); an open one still blocks through `open-tickets`.
- Workspace isolation: proofs run in a temp tree mirroring the project root. The package stays at its project-relative path; every required `include_str!`/`include_bytes!` target is copied to the same relative path. Configure extra roots with `proofWorkspaceRoots` in `CONTRACT-INVENTORY-CONFIG.json`; discovery falls back to the nearest `.git` ancestor. Missing or escaping target → `PROOF_WORKSPACE_INCOMPLETE` + `REPAIR_REQUIRED`; never a package-only fallback.
- Command compatibility: an existing proof keeps `proof.inputs.commandTemplate` / `proof.command`; only a new proof uses the adapter runner. Rust default runner is `cargo test {test}` (no `--exact`).
- Blocker mapping: conflict, unstable-target, unclassified, unmapped, test-missing, disposition-unverified, deferred-expired, proof-missing → one deduplicated ticket group per contract. A conflict stays a blocker even when every conflicting clause is `PROVEN`.
- Report: `migration { adopted, reproved, dropped, workspaceRoots, workspaceFindings, judgmentsBound, judgmentsUnbound, repairsClosed, repairsOpenDiagnostic, ticketsCreated, ticketsReused, unsupported }`. A second run reports zero changes.
- CLI: `node "$CLAUDE_DIR/scripts/tickets/migrate-omission-artifacts.js" --cwd=. [--report-only]`. Missing coverage → `skipped: coverage-missing`, exit 0.
- Idempotence: a dropped proof carries `proofDropped: UNSTABLE_PROOF_TARGET` and is never re-proven; a disposition proof plan for the same clause is refused until the mutation target changes.

### Step 1 — Re-ticketize the consolidated units (mandatory)

invariant: the consolidation Step 5 gate (`consolidate-stubs-gate.sh`) already guarantees a clean marker tree (no orphan keys, no terminal excuses, every marker re-pointed, a complete grouped-unit manifest emitted). Step 1 consumes that manifest via `batch-create-resolving-tickets.js` — one resolving ticket per (sourceKey, unit) group, atomic on-disk marker-key rewrite. auto; never ask the human — this is the AI's work item per the no-external-excuse rule.

cwd = Tickets.json root (source root).
```bash
MANIFEST=$(ls -t manifests/CONSOLIDATED-MANIFEST-*.json | head -1)
cat "$MANIFEST" | node "$CLAUDE_DIR/scripts/tickets/batch-create-resolving-tickets.js" --no-write   # review (zero side effects)
cat "$MANIFEST" | node "$CLAUDE_DIR/scripts/tickets/batch-create-resolving-tickets.js"               # commit
```
out: review (`--no-write`) prints `{ createdTickets, skipped, rewrittenMarkers, dryRun: true }`; commit prints the same with `dryRun: false` — Tickets.json gains one `todo` ticket per non-skipped entry, on-disk marker lines re-point to the new key (C007-skipped markers, already referencing an active ticket, untouched).
mutation gate: commit = `ticket-mutation-gate.js` transaction (snapshot→verify→promote/rollback). Refusal leaves Tickets.json + marker lines untouched; named finding = repair route.
invariant: re-run-safe (already-active-referencing markers skipped, never duplicates). on failure: nothing written; stderr lists each failure (file:line + Action-directive) — fix and re-run.

**Manifest handoff**: consolidation Step 5 wrote `./manifests/CONSOLIDATED-MANIFEST-<ts>.json` — one `{ sourceKey, stubs: [{ file, line, content }] }` entry per unit, `file` cwd-relative.

```json
[{ "sourceKey": "P4-2", "stubs": [{ "file": "src/a.rs", "line": 4, "content": "// [::STUB::] P4-2: reason -- Implement" }] }]
```
pipe: `MANIFEST=$(ls -t manifests/CONSOLIDATED-MANIFEST-*.json | head -1) && cat "$MANIFEST" | node "$CLAUDE_DIR/scripts/tickets/batch-create-resolving-tickets.js" --no-write` — one ticket per (sourceKey, unit) group.

Post-creation content rewrite (mandatory): each new resolving ticket is a deep-clone carrying the SOURCE's OLD content.
```
Batch-write ticket (post-creation rewrite):
  order: title → background → scope → acceptanceCriteria → invariants → testUnit → testIntegration → testExceptions → contracts → investigation → boyScoutPlan → instrumentation → notes
  max-per-call: 3
  preserve (append-only, never overwrite): nodeIds, relatedTicketIds, referenceSection, referenceUrls, sourcePaths, rfcDiscrepancies
```

Residual safety net (after commit) — sweep markers the consolidation didn't cover (added after consolidate, or left UNASSIGNED):
```bash
node "$CLAUDE_DIR/scripts/tickets/preflight-stub-cleanup.js"
node "$CLAUDE_DIR/scripts/tickets/validate-no-external-excuses.js" --fail-on-excuse
```
- exit0 → Step 2.
- exit1 → judge: parse each `[validate-no-external-excuses] FAIL <file>:<line> -- <check> -- Action:` line; fix marker (remove/rewrite plan/rewrite key); re-run. loop until exit0. round with no progress = hard-stop diagnostic.

judge: why a completed-key marker can fail here — this validator runs in normal mode (`--fail-on-excuse`), where Check C rejects a marker referencing a **completed** ticket, unlike the consolidation gate (which accepts completed keys via `--for-consolidate`). this safety net catches completed-key leftovers (`UNASSIGNED`, or added post-apply); `preflight-stub-cleanup.js` classifies and prints the `remove-stub.js`/`create-resolving-ticket.js` fix commands.

invariant: every stdout/stderr line from these scripts is English, self-contained, Action-directive — a fresh session must be able to act on the message alone.

### Step 2 — Run the script

```bash
node "$CLAUDE_DIR/scripts/tickets/get-next-check-target-ticket.js"
```
out:
```
Total 133 tickets to inspect. Inspecting ticket 4/133.

# Target ticket is P0-4: Error Design — ...
...
```

### Step 3 — Understand the ticket

Read carefully; extract:

| Section | What to look for |
|---------|-----------------|
| `## Contracts` | exact Precondition/Postcondition/Invariant to verify |
| `## Acceptance Criteria` | behavior supposed to be implemented |
| `## Test Plan` | planned tests (testUnit/testIntegration/testExceptions) |
| `## Scope` | modules/files in scope |
| `### Implementation Target File Paths` | concrete file paths (under Scope, `default_files`) — start here, never be bound by them |
| `## Investigation` | evidence from original investigation |
| `## Invariants` | conditions the system must always satisfy |
| `## Notes` | known risks, caveats, open items |

### Step 4 — Analyze source code (core of the pipeline)

invariant: this is the most critical step — pipeline quality depends on its rigor. superficial analysis → sloppy omissions → implementation loop diverges.

Start from `Implementation Target File Paths` as entry points only — never be bound by them; follow the trail:
1. read every listed implementation file
2. for each Contracts-referenced function, trace its full call chain
3. find the **actual** test files on disk — do not limit to the ticket's test plan; search test modules, integration tests, helper/fixture files
4. read every unread type/trait/module encountered
5. read every helper/fixture a test imports
6. continue until every contract element is traced to its actual code

Rules:
- no speculation — every claim cites a specific file + surrounding code; "I think"/"probably" forbidden
- no assumptions from names — `validate_email` may not validate anything; read its body
- no trust in comments — comments lie; code is the only truth
- follow the trail — contract check not in the listed files → search the whole crate (parent caller, validation trait, type constraint)
- check test boundaries — a passing test ≠ contract covered; verify inputs exercise the precondition boundary, assertions verify the postcondition, invariant is asserted outside the implementation
- no shortcuts — "looks correct" is not an evaluation; confirm a violation WOULD be caught (Criterion B)

deliverable = verification that each contract is enforced by test code, with source evidence (file + code) — not a summary.

### Step 5 — Evaluate and record (per-contract, per-criterion, immediately)

#### Evaluation procedure (per criterion, not per contract)

For EACH contract, evaluate all 3 criteria (A/B/C).
rule: record only when `passed=false` for any criterion. record the moment confirmed — no batching, no memory-reliance. never record vague unease/style preferences/off-criteria observations.
ledger: record every evaluation, including PASS, with evidence and normative source in `OMISSION-JUDGMENT-LEDGER.json`.

judge: evaluate one criterion at a time (never bundle criteria into one block).

Step 5a — evaluate one criterion:
```
Example thought process for Criterion B on Contract C001:

  Contract says "input must be non-empty."
  Code at src/validation.rs:25 has: if input.is_empty() { return Err(...) }
  Test at tests/validation.rs:44 tests with input = "John Doe" (valid, 8 chars)
  No test anywhere passes input = "".
  If line 25 were removed, no test would fail.
  → PASSED = false
```

Step 5b — if `passed=false`, record immediately:
```bash
echo '[{"evaluations":[{
  "criterion": "B",
  "passed": false,
  "reason": "Contract C001 precondition: input must be non-empty. Code check exists at src/validation.rs:25 but no test exercises empty input. If the check were removed, no test would fail.",
  "evidence": [
    {"file": "src/validation.rs", "line": 25},
    {"file": "tests/validation.rs", "line": 44}
  ]
}]}]' | node "$CLAUDE_DIR/scripts/tickets/add-omission-ticket.js" \
  --ticket-key=P0-4
```

Step 5c — continue with the next criterion:
```
Criterion C on same contract:
  Same test at tests/validation.rs:52 uses assert_eq!(result, Err(ValidationError::EmptyInput)).
  This is precise — checks the exact error variant, not just is_err().
  → PASSED = true  (no recording needed)
```

Rules per criterion:
- `passed` must be boolean. `true`=no issue, `false`=omission.
- `reason` cites specific file+code evidence — "the code looks correct" forbidden.
- `evidence` = array of `{file: string, line: number}` — no free text, no snippets.
- `passed=false` → `reason` explains what is missing and what should exist, self-contained.
- do NOT construct one JSON with multiple evaluations unless discovered simultaneously and sharing `severity`/`recommendation`. when in doubt, separate calls.

### Step 6 — Record an omission (execute the moment a gap is found)

The moment a `passed=false` is confirmed, construct the `foundOmissions` entry and pipe it.

#### Example: first omission found for contract C001, criterion B
```bash
echo '[{
  "evaluations": [{
    "criterion": "B",
    "passed": false,
    "reason": "No test passes an empty string to verify the non-empty precondition. The check exists at src/validation.rs:25 but no test would catch its removal. A test with input=\"\" should assert Err(ValidationError::EmptyInput).",
    "evidence": [
      {"file": "src/validation.rs", "line": 25},
      {"file": "tests/validation.rs", "line": 44},
      {"file": "tests/validation.rs", "line": 60}
    ]
  }]
}]' | node "$CLAUDE_DIR/scripts/tickets/add-omission-ticket.js" \
  --ticket-key=P0-4
```

#### Multiple evaluations in one call (for multiple criteria on the same contract)
```bash
echo '[{
  "severity": "critical",
  "recommendation": "Add boundary tests for empty input, max-length input, and verify exact error assertions",
  "evaluations": [
    {
      "criterion": "A",
      "passed": false,
      "reason": "Precondition 'input must be non-empty' is checked in code (src/validation.rs:25) but no test exercises an empty string. The precondition boundary is not tested at all.",
      "evidence": [
        {"file": "src/validation.rs", "line": 25},
        {"file": "tests/validation.rs", "line": 44}
      ]
    },
    {
      "criterion": "B",
      "passed": false,
      "reason": "If the empty-string check at src/validation.rs:25 were removed, no existing test would fail. All tests pass valid inputs only.",
      "evidence": [
        {"file": "src/validation.rs", "line": 25},
        {"file": "tests/validation.rs", "line": 44},
        {"file": "tests/validation.rs", "line": 60}
      ]
    }
  ]
}]' | node "$CLAUDE_DIR/scripts/tickets/add-omission-ticket.js" \
  --ticket-key=P0-4
```

Key principles:

| Principle | Why |
|-----------|-----|
| record the moment you find it | analysis context is fresh; delay risks losing detail. script dedups via `originalTicketKey` |
| one finding = one `evaluations[]` entry | each evaluation = one criterion on one contract |
| `passed=false` is an omission | merge pipeline uses this to pick tickets needing re-implementation |
| `evidence[]` must be exhaustive | list every file:line inspected — the next implementer retraces your steps |
| `reason` must be self-contained | must make sense without reading the original ticket |
| `severity` optional but helpful | `"critical"`=missing entire contract coverage, `"major"`=partial, `"minor"`=imprecise assertions |

### Step 7 — Repeat

re-run Step 2 until: `All tickets inspected.`

### Step 8 — Clean up

```bash
node "$CLAUDE_DIR/scripts/tickets/get-next-check-target-ticket.js" --with-clean-trash
```
removes both `_tmp-omissions-*.json` and `_tmp-check-target-tickets-cmds-*.json`. before deleting, copies `_tmp-omissions-*.json` to `OMISSIONS-<ts>.json` — the deliverable of this command.

# Step 9 — Merge into Tickets.json

```bash
node "$CLAUDE_DIR/scripts/rfc-graph/phasify-omissions.js"
```
computes optimal phase/ticket boundaries from Steps 2–7's omissions, merges mechanically into Tickets.json. mechanical merge → generic phase names (P6, P7, ...); stdout lists each phase's node titles/ticket info + the exact `rename-phases.js` commands (follow in Step 10).
mutation gate: merge = `ticket-mutation-gate.js` transaction; refusal leaves Tickets.json + backup + snapshot untouched, exits non-zero with the named finding.
invariant: built-in STUB key rewrite — cloned ticket's `stubs[]` referencing an OLD key gets every marker key rewritten to the clone's new key (`P{newPhase}-{newId}`), relative to the current directory (the Tickets.json root).
gate: merge REJECTED (exit≠0) if any stub still carries a terminal excuse → back to Step 1, clear all excuses, re-run.

prohibition: never run Step 9 after a v3 run. `OMISSION-CONVERGENCE-V3.json` makes `phasify-omissions.js` refuse; the v3 script already wrote the contiguous partition minimum through the mutation gate.

# Step 9.5 — Verify the condensed merge (all paths)

```bash
node "$CLAUDE_DIR/scripts/tickets/condense-tickets.js" --gate --tickets=Tickets.json --merge-status=todo
```
read-only gate over the committed set; nonzero → stop with the named finding. `--apply --merge-status=todo` merges only contiguous all-todo groups; every non-todo status is a barrier; phase floor applies only to all-todo phases; archive → write → gates; failure restores the archive.

`phasify-omissions.js` runs the same `--apply` and `--gate` immediately after the legacy merge, and restores the pre-merge `Tickets.json` if either fails. The v3 script already writes the contiguous partition minimum, so the apply is NO_CHANGE on a v3 result. This step is the final postcondition, not the only condensation mechanism.

# Step 9.6 — Rebase omission convergence and rewrite markers

```bash
node "$CLAUDE_DIR/scripts/tickets/condense-rebase.js" --cwd=. --tickets=Tickets.json
node "$CLAUDE_DIR/scripts/tickets/rewrite-stub-aliases.js" --cwd=.
node "$CLAUDE_DIR/scripts/tickets/validate-no-external-excuses.js" --fail-on-excuse
```
rebase rewrites OMISSION-GAP-SCAN, OMISSION-JUDGMENT-LEDGER, OMISSION-TICKET-INDEX, OMISSION-CONVERGENCE and OMISSIONS-* to post-condense keys and acceptance criterion hashes; rewrite resolves absorbed marker keys through identity.aliases transactionally. gate exit≠0 → repair and re-run. Step 9.5 and 9.6 complete before return; conver records the post-condense digest.

The condense gate follows the same 32..64, excluded-phase and derived-state policy as every other caller; a stale formula sidecar refreshes only through `spec-formula/refresh-ledger-digests.js` when its rows match current spec+ledger, and smooth status/receipts regenerate through the owner smooth commands. No gate is relaxed; failure restores the archive.

# Step 10 — Rename phases

Run the `rename-phases.js` commands from Step 9's stdout. each re-implementation phase name **must** start with `"Omissions: "`.
```bash
node "$CLAUDE_DIR/scripts/tickets/rename-phases.js" --phase=6 --name="Omissions: Storage & Connection Layer"
node "$CLAUDE_DIR/scripts/tickets/rename-phases.js" --phase=7 --name="Omissions: Migration Runner"
```

# Step 11 — Clean up transient consolidation artifacts (full success only)

After ALL prior steps pass (tickets created, markers rewritten, omissions merged and renamed):
```bash
node "$CLAUDE_DIR/scripts/tickets/clean-consolidation-artifacts.js"
```
removes `manifests/CONSOLIDATED-MANIFEST-*.json` and `manifests/ROLLBACK-*.json`, and `manifests/` itself iff empty. idempotent (exit0 when nothing to remove).
rationale: the rollback backup exists only to undo a *wrong* consolidation; once the manifest is consumed and tickets created, restoring it would desync markers from created tickets — remove both together. re-running requires a fresh consolidation.

## Reverse rotation only — the return path from an omission to its uncertainty
**Rotation gate** — this section runs only when `return-refs-reverse-mode` holds. `return-refs.js` is invoked with `--mode=reverse`; without the flag the artefact is returned itself and no return reference is written, so this section cannot fire in a forward run.

Mode: forward | reverse
  detect: `return-refs-reverse-mode` holds / `--mode=reverse` passed. without it, this section cannot fire — the artefact returns itself, no return reference written.

forward: an omission recorded during forward rotation carries exactly the fields it carried before this section existed (no change).

reverse: an omission names the uncertainty it descends from — the claims it affects, the residuals that produced it (not "not enough tests").
1. judge: resolve `affected_claim_ids` against `CLAIM-LEDGER.json` and `origin_residual_ids` against `RESIDUAL-REGISTRY.json`. prohibition: an unresolvable reference is reported, never written — a pointer to nothing reads as a chain that exists, which is worse than no pointer.
```bash
node "$CLAUDE_DIR/scripts/tickets/lib/return-refs.js" \
  --kind=omission \
  --claim-ledger="<path to CLAIM-LEDGER.json>" \
  --residual-registry="<path to RESIDUAL-REGISTRY.json>" \
  < "<the omission as the analysis recorded it>.json"
```
2. out: the omission returns carrying only the references that resolved, plus a finding for each that did not.
3. pass only the resolved omission to Step 6's `add-omission-ticket.js`. prohibition: unresolved findings are reported to the human in plain English, in the order found — never silently dropped, never turned into an invented field value.
4. an omission with no originating uncertainty carries no new fields and remains valid — an empty `affected_claim_ids` would be a *different, false* claim (a chain followed and found empty), not the same as omitting the field.

exit: `return-refs.js` exits 0 regardless of resolution — the report is the output, the judgment is the human's (out, not ask;stop — processing continues without waiting). pass the printed artefact, not the input, to Step 6.

Invariants:
- forward output byte-identical to its pre-change form — no required field added; a consumer unaware of `affected_claim_ids`/`origin_residual_ids` continues to work unchanged
- P22-1 regression gate's command-file digest runs before and after every edit to this file

**Amendment route (gate only):** amend through `design-amendment.js`; run `verify-amendment.js --report`; findings feed the repair loop.
absent artifact = skip, exit 0, never a block.

- range policy: version 5 budget applies inclusive 32-64 distinct contracts per mergeable ticket (maxContracts 64); only a trailing remainder may be below 32; locked non-todo, record and excluded tickets stay untouched and lossless split preserves all ticket information and references.
