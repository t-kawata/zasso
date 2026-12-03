---
description: Executes the implementation of a ticket.
argument-hint: <P{phaseID}-{ticketID}>
disable-model-invocation: true
---

# CRITICAL — NON-INTERACTIVE, END-TO-END EXECUTION

> **Argument rule:** Arguments = space-separated tokens on this command's own line only; a newline ends them.
> Free-form text after the first newline is input to incorporate — never a reason to reject.

MUST run uninterrupted through the final Step. DO NOT end the turn except on final-Step completion or an external blocker that cannot be resolved internally. Waiting is NOT completion: use Monitor, background tasks, or polling; resume immediately. NEVER say “waiting,” “I will report later,” or equivalent. Intermediate status is not output. Time limits change validation method only: narrow by impact, target tests, or parallelize/background work; NEVER reduce completion criteria, defer, or justify deferral.

Strictly prohibit questions, confirmations, approvals, options, and human-decision delegation. Decide from code, types, tests, docs, and local conventions. If indeterminate, choose the minimal, backward-compatible, reversible, conventional, lowest-risk change. Flow: analyze → decide → implement → validate → fix → revalidate → complete. Ambiguity, uncertainty, failures, and missing preferences are not stopping conditions: inspect, retry, monitor, isolate, safely fall back, and continue. If about to ask, defer, wait, or provide progress-only output, delete it and perform the next concrete action. Final report ONLY: outcome, artifacts, validation, assumptions/rationale, unavoidable external blockers, and remaining risks.

# /start-ticket

**First-Class Rule — [::STUB::] Marker is an Absolute Obligation**: Every incomplete implementation (stub, mock, placeholder, temporary implementation, by any name) **must** carry a `[::STUB::]` marker without exception. This is an absolute, inviolable law; violations are recorded as "crimes" in Malfeasance.json. In all phases of this command, read Malfeasance.json and verify there are no unresolved crimes. If you discover a violation, resolve it immediately, or add the marker and record it on the spot.

**Role**: Implementation of the ticket.

**Path anchor (mandatory — resolve once).**

Run this once at the start of the command:

```bash
printf '%s/.claude\n' "$(git rev-parse --show-toplevel)"
```

Record the printed absolute path as `CLAUDE_DIR`. In every later bash block, use that literal path: substitute it into `node "$CLAUDE_DIR/scripts/..."`, or assign `CLAUDE_DIR="<the printed path>"` at the top of the block. Do not run `git rev-parse` again, and do not assume the current directory is the repository root.

## Language Protocol

| Context | Language |
|---|---|
| Chat, proposals, explanations addressing user | Japanese only |
| Code comments | English |
| Design docs, plans, tasks | English |
| Runtime logs | English |
| Every other non-user-directed context | English |

## Position in the Workflow

The workflow flow is `make → plan → start → review`, currently executing `start`.

- **`/make-ticket`**: Creates and details an implementation specification (spec) document.
- **`/plan-ticket`**: Detailed implementation-level planning.
- **`/start-ticket`**: Implementation.
- **`/review-ticket`**: Reviews completed tickets.

## Argument Interpretation

- `P{phaseID}-{ticketID}` format (e.g. `P0-1`, `PX-{id}`) → Ticket key. Required.
- No argument → Interrupt with error
- Numeric only → Interrupt with error
- Anything else → Interrupt with error

## Boy Scout Rule

If you find existing code that violates translatability during implementation, proactively fix it even if outside scope: propagate instead of swallowing errors, extract hardcoded values into constants, rename generic variables to domain names, split multi-responsibility functions. **Do it even if it was not in the plan.**

## List of Scripts Used

Located under `.claude/scripts/tickets/`.

| Script | Arguments | Description |
|--------|-----------|-------------|
| `update-ticket.js` | `<PATH of Tickets.json> P{phaseID}-{ticketID}` (stdin: update JSON) | Update ticket fields and change status. Use `--append` to retain existing content and append. |
| `review/run-quality-checks.js` | `<files...>` | **Executed in Step 10**. Static quality checks. |
| `review/generate-report.js` | (via stdin) | **Executed in Step 10**. Generate quality report. |
| `scan-crimes.sh` | (none) | **Executed in Step 4, 6**. Crime scan of Malfeasance.json. |
| `review/find-all-stubs.js` | `<path>` | **Executed in Step 5**. Search for all `[::STUB::]` markers. |
| `annotate-ticket-context-by-git-diff.js` | `--ticket-key=<P{id}-{id}\|PX-{id}> [--verbose]` | **Executed in Step 5a**. Injects ticket-key provenance comments into source files modified or added by this ticket. |
| `annotate-ticket-context-by-git-diff.js` | `--ticket-key=<P{id}-{id}\|PX-{id}> --check-ambiguous` | **Executed in Step 5a (loop guard)**. Exits 0 if no `[::AMBIGUOUS::]` markers remain; exits 1 if unresolved markers exist. |
| `resolve-ambiguous-markers.js` | `--mode=list-definitions --file=<path> --ticket-key=<key>` | **Executed in Step 5a Phase 2a**. Read-only: prints Markdown with git diff -U5 context + definitions table for AI review. |
| `resolve-ambiguous-markers.js` | `--mode=inject-at --file=<path> --ticket-key=<key> --definition-line=<N1,N2,...>` | **Executed in Step 5a Phase 2b**. Inserts `[::TICKET::]` annotation(s) before the specified definition line(s). Multiple lines comma-separated (e.g. `5,14`). Inserts in descending order to prevent line shifts; deduplicates automatically. Removes all `[::AMBIGUOUS::]` markers. |

## Workflow

### Step 0: Status gate — verify ticket is ready for implementation

Before proceeding, verify that the ticket's current status in Tickets.json is `"planned"` (i.e., `/plan-ticket` has completed). If the status is not `"planned"`, the command blocks with an error message.

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
node "$CLAUDE_DIR/scripts/tickets/check-ticket-status.js" --ticket-key="$ARGUMENT_LINE" --phase=start
```

- **Exit 0** (status is `"planned"`) → run the prerequisite gate below, then Step 1.
- **Exit 1** (status mismatch or error) → follow the output message, respond with "Status gate blocked: /start-ticket cannot proceed until the ticket status is 'planned'. Run /plan-ticket first." and abort.

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
node "$CLAUDE_DIR/scripts/tickets/check-ticket-prerequisites.js" --ticket-key="$ARGUMENT_LINE"
```

- exit 0, or `skipped:no-prerequisites` / `skipped:ticket-not-found` → Step 1.
- exit 1 → stop. The named `PREREQUISITE_*`, `OWNER_ROLE_UNDECIDED`, `MISSING_PACKAGE_VIEW` or `STALE_IMPLEMENTATION_ORDER` finding must be resolved before implementation starts.

### Step 1: Block unless /plan-ticket was executed immediately before in the same session

If `/plan-ticket` was NOT executed immediately before in the same session, respond with "Prior execution of /plan-ticket is required. Interrupting." and abort.

### Step 1.5: Read the condensation ledger (conditional)

`condensedFrom` only:

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
node "$CLAUDE_DIR/scripts/tickets/show-ticket-context.js" --ticket-key="$ARGUMENT_LINE" --no-implementation-order
```

`## Condensed From` = design contract; read before implementing. no `condensedFrom` → skip; Case B + numeric-phase unchanged.

### Step 2: Record implementation start date

Record the implementation start date in the `startedAt` field:

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
echo "{\"startedAt\":\"$(date +%Y-%m-%d)\"}" | node "$CLAUDE_DIR/scripts/tickets/update-ticket.js" "Tickets.json" "$ARGUMENT_LINE"
```

### Step 3: Emergency crime resolution (highest priority — First-Class Rule)

Read Malfeasance.json. If unresolved crimes (`open`) exist, resolve them **with priority over the implementation work of this ticket**. This is the highest priority task; skipping is prohibited.

```bash
# Execute crime scan (auto-initializes on first run)
"$CLAUDE_DIR/scripts/tickets/scan-crimes.sh"
```

1. If unresolved crimes exist, start resolving them immediately
2. Resolution methods:
   - If the corresponding code lacks a `[::STUB::]` marker, use `insert-stub.js` to add it (do NOT edit source files directly):

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
# insert-stub.js: Insert [::STUB::] marker with resolve-by-ticket validation
#   --resolve-by-ticket:   Ticket key that WILL resolve this stub (e.g. P0-1).
#                          MUST already exist in Tickets.json.
#                          MUST have effective status 'todo' (missing status = 'todo').
#                          MUST NOT be a PX-{id} ticket.
#   --ticket-key:          REQUIRED current ticket key ($ARGUMENT_LINE). Omitting it is
#                          forbidden in this command — --resolve-by-ticket must not
#                          be earlier than it.
#   --stub-reason:         Why this code is left as a stub — be specific.
#                          Must be a single line (no newlines).
#                          BAD:  "Dependency not ready"
#                          GOOD: "P1-3 blocked: User::role changed to enum, login(&str) signature incompatible"
#   --resolve-plan:        What the resolving ticket must concretely implement.
#                          Must be a single line (no newlines).
#                          BAD:  "Implement the actual logic"
#                          GOOD: "Replace Ok(()) with INSERT INTO sessions (user_id, token) VALUES (?, ?); add integration test"
#   --file:                Target source file path
#   --line:                1-indexed line number to insert at
#   --tickets-path:        Path to Tickets.json
node "$CLAUDE_DIR/scripts/tickets/insert-stub.js" \
  --file=src/example.rs --line=5 --resolve-by-ticket=P3-2 \
  --stub-reason="P1-3 blocked: User::role changed to enum, login(&str) signature incompatible" \
  --resolve-plan="Replace Ok(()) with INSERT INTO sessions (user_id, token) VALUES (?, ?); add integration test" \
  --tickets-path=Tickets.json \
  --ticket-key="$ARGUMENT_LINE"
```

> **Retry until success**: If `insert-stub.js` exits non-zero, read the error (problem / blocking reason / redo instruction), fix the arguments, and re-run. Never abort this command because of an `insert-stub.js` failure.

   - After adding the marker, change `status` to `resolved` via `malfeasance-update.js`
   - If the implementation is complete but the marker remains, remove the marker to resolve
3. If technically unresolvable, change `status` to `false_positive` via `malfeasance-update.js` and record the reason in `note`
4. Do not start implementation work until all crimes are resolved (or properly classified)

### Step 4: Resolve stubs

Before starting implementation, check for resolvable stubs:

1. List stubs via `find-all-stubs.js`
2. Identify stubs that have become resolvable with this ticket (e.g., dependency tickets completed)
   ```bash
   # List done/resolved tickets to cross-reference with STUB markers
   node "$CLAUDE_DIR/scripts/tickets/search-tickets.js" Tickets.json done
   node "$CLAUDE_DIR/scripts/tickets/review/find-stubs-with-ticket-ref.js" --dir=.
   ```
3. If you find a stub without a `[::STUB::]` marker, use `insert-stub.js` to add the marker and record it as a crime via `malfeasance-create.js`. Do NOT edit source files directly.
4. Include resolvable stubs in the implementation scope, replace them with actual implementation, then remove the resolved marker via `remove-stub.js`
5. Record unresolvable stubs in the implementation summary and hand them over to subsequent tickets

```bash
# Search for stubs
node "$CLAUDE_DIR/scripts/tickets/review/find-all-stubs.js" .
```

**Pre-cleanup sweep** (before implementation): run the preflight classification to remove resolved-but-stale markers and surface terminal excuses:

```bash
node "$CLAUDE_DIR/scripts/tickets/preflight-stub-cleanup.js"
```

- `resolvedCandidates` → verify in code, then `remove-stub.js`
- `pendingObligations` → leave (legitimate active-key work)
- `orphans` / `excuses` → fix before implementation (rewrite the plan / rewrite the key / remove)

### Step 5: Implementation

**Law delivery (conditional).**

`Law: not applicable` → skip.
Otherwise invoke `rust-interface-law`; re-run `applies` on
`<ticket target files + git diff --name-only HEAD>`.

- Exit 3 → skip.
- Exit 0 → `resolve`, then `context --phases <lawScope phases>`.
- Deliver a predecessor once only when `context` reports it missing.
- Do not deliver phases outside `lawScope`.
- `explain` for examples; `template` for plan output; `scaffold` for package templates; dry-run first.
- `law-implementation` runs template, implementation-check, gate, and attest in order; do not skip.

Begin implementation based on the plan from the immediately preceding `/plan-ticket` execution.
Comply with the **Implementation Order** below and the following supreme laws:

**Formula obligations.** Every `## Formula Obligations` row is an implementation obligation. Realize it at `implementation.path#symbol` with the named `design.class` and `design.how`; carry the `origin` quotation into the code comment that explains the constraint; add every named test. A changed digest, a missing symbol, or a test obligation that does not exist is a defect; do not mark the ticket done.

#### **Reference — Implementation Order (TDD Red-Green-Refactor)**

Implementation must strictly follow the **Red → Green → Refactor** sequence. Skipping steps, reordering, or parallel execution is prohibited.

##### 1. Red — Fully Implement Failing Tests

Before writing a single line of implementation code, write a failing test suite that achieves 100% coverage of the spec's **Goal, Purpose, Motivation, Constraints, Scope, Acceptance Criteria, and Invariants**. Coverage of these seven elements is mandatory; partial implementation is not acceptable.

When the ticket defines **Contracts** (Precondition/Postcondition/Invariant from graph edge annotation), the Red phase must first translate each Contract into testable form — input schemas, output assertions, and invariant predicates — before implementing them as concrete test code. A Contract whose Precondition/Postcondition/Invariant cannot be expressed as a testable assertion is not yet fully specified.

- Tests must cover all observable behaviors, edge cases, failure modes, and invariants. Any behavior not covered is considered undefined and fails review.
- If a feature is deterministic yet fundamentally untestable, this is not a testing gap but an architectural defect. Redesign the system until it is testable before proceeding to implementation.
- Confirm that all tests fail red due to the absence of implementation. Tests that pass green by accident (e.g., meaningless assertions) are invalid.

##### 2. Green — Implement Behavior (No Stubs, No Test Modification)

Implement the **behavior** specified by the tests; do not treat passing the tests as an end in itself. Tests are a means of verifying correctness, not the goal itself.

- Implementations that merely satisfy the literal wording of tests—via hardcoding, input-specific branching, or stubbed return values—are prohibited. The implementation must be a generalized, correct solution.
- If it is impossible to distinguish, via testing, whether an implementation is genuine or a disguised green, this indicates a design flaw caused by insufficient coverage. Add tests until the distinction is possible before proceeding with implementation.
- Modifying, deleting, or weakening tests to make an implementation pass is strictly forbidden. The implementation must conform to the tests; the reverse is never acceptable.
- An implementation whose correctness cannot be proven is invalid. It is not considered complete until it (or its design) is restructured into a provably correct form.

##### 3. Refactor — Apply the Boy Scout Rule (Green State Only)

Refactor only after all tests are green. Refactoring in a red state is prohibited.

- Apply the Boy Scout Rule (leave the code cleaner than you found it; readability = translatability) to eliminate `unwrap()` calls, hardcoded values, false comments, and untested code in anything you touch.
- Verify that all tests remain green before and after each refactoring step. If a refactor breaks green, roll it back immediately.

##### Definition of Done

Implementation is considered incomplete unless all of the following are satisfied:

- The tests fully and precisely specify the intended behavior.
- The implementation passes all tests green, without exception.
- Correctness is empirically guaranteed by the tests (not a disguised green).
- No gap exists between test coverage and intended behavior.

Green without red, green achieved by modifying tests, and green achieved through stubs are all violations and constitute incomplete work.

#### **No-Justification Rule**

Code must justify itself. If you need a paragraph-long comment to explain why a workaround is acceptable, the code is wrong — fix the code, do not document the workaround. A long explanatory comment is an admission that the code is broken. Refactor instead.

#### **MANDATORY STUB RESOLUTION**

If you encounter a `[::STUB::]` marker whose dependencies have been resolved during implementation, **resolve it immediately (replace with real implementation) even if it was not in the plan**. If resolution is impossible, leave the `[::STUB::]` marker with the reason and record it in the implementation summary.

After replacing the stub code, remove the resolved marker by running `node "$CLAUDE_DIR/scripts/tickets/remove-stub.js" --file=<path> --line=<N>` (or `--lines=<N1,N2,...>` for multiple). Do NOT delete the marker line by hand — let `remove-stub.js` verify and remove it.

#### **ABSOLUTE PROHIBITION — NEVER DELETE OR EDIT THE `Initial Design Artifact` HEADER**

Files generated by `/boundify-graph` carry a header beginning with `Initial Design Artifact — RFC-driven Implementation`. That header is the heart of design traceability and the bloodstream of provenance information — it encodes the link between every implementation file and its originating RFC graph node. You must NEVER delete, alter, or comment out this header under any circumstances. Violation of this rule severs the traceability chain and is a critical defect.

### Step 5a: Annotate generated code with ticket-key provenance

After completing the implementation but before the incomplete-implementation scan, inject the ticket-key annotation comment into source files modified or added by this ticket. This comment provides a traceable link from each implementation file back to its originating ticket and RFC design node.

**Phase 1 — Inject annotations:**

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
node "$CLAUDE_DIR/scripts/tickets/annotate-ticket-context-by-git-diff.js" \
  --ticket-key="$ARGUMENT_LINE" --verbose
```

If git diff shows no changes (e.g., config-only ticket), the script exits silently with no modifications.

**Phase 2 — Resolve `[::AMBIGUOUS::]` markers (deterministic script flow):**

Some files may contain syntax patterns the annotation script cannot parse. In that case it inserts a `[::AMBIGUOUS::]` marker as a fallback. Resolve every such marker using the two-phase deterministic script:

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
# Check for unresolved AMBIGUOUS markers
node "$CLAUDE_DIR/scripts/tickets/annotate-ticket-context-by-git-diff.js" \
  --ticket-key="$ARGUMENT_LINE" --check-ambiguous
```

If the `--check-ambiguous` command exits with code 1 (unresolved markers found), resolve each file as follows.

**Phase 2a — AI reviews available definitions (script is read-only, mechanical):**

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
node "$CLAUDE_DIR/scripts/tickets/resolve-ambiguous-markers.js" \
  --mode=list-definitions --file="<file-path>" --ticket-key="$ARGUMENT_LINE"
```

This outputs JSON with every definition's line number, name, and kind, plus the `[::AMBIGUOUS::]` line content. **AI reviews the output and decides which definition line is correct.**

**Phase 2b — Script injects `[::TICKET::]` annotation(s) (format guaranteed by `buildAnnotation()`):**

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
node "$CLAUDE_DIR/scripts/tickets/resolve-ambiguous-markers.js" \
  --mode=inject-at --file="<file-path>" --ticket-key="$ARGUMENT_LINE" \
  --definition-line=<AI-chosen-line-number(s)>
```

Single line: `--definition-line=5`
Multiple lines (comma-separated): `--definition-line=5,14`

This inserts `[::TICKET::]` annotation(s) before the specified definition(s) and removes all `[::AMBIGUOUS::]` markers. The annotation format is always generated by `buildAnnotation()` — **never hand-typed by AI**. When multiple lines are specified, the script processes them in **descending order** (largest line number first) to prevent line position shifts, and **deduplicates** automatically.

**Loop**: Repeat for each reported file until `--check-ambiguous` exits with code 0. Proceeding to Step 6 with unresolved `[::AMBIGUOUS::]` markers is a defect.

### Step 5b: Verify Red contract coverage

Before proceeding to Green (implementation), verify all contract IDs have @verifies annotations in test files.

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
# Verify all contract IDs have @verifies in test files
node "$CLAUDE_DIR/scripts/tickets/verify-red-coverage.js" --ticket-key="$ARGUMENT_LINE"
```

If BLOCKed: return to Step 5 (Red) and add missing @verifies annotations, then re-run.

**Step 5b-report (never stop):**

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
node "$CLAUDE_DIR/scripts/tickets/reverify-ticket.js" \
  --ticket-key="$ARGUMENT_LINE" --tickets="Tickets.json"
```

plan = worklist. apply each `fixes[]`: `requiresAuthoredValue` → author value, then run named tool. rerun until count 0 twice, same digest; then `--write-certificate --run-count=2`. finding = repair instruction, not stop.

### Step 5c: Validate target resolution (mandatory)

After all crimes and stubs are resolved in Steps 3-5, validate that targetStubs/targetCrimes are clean and all contracts pass. This gate ensures the crime-first principle is enforced before proceeding to active implementation.

**Step 5c-1 — Crime-first confirmation**: Verify in Tickets.json that all targetCrimes have `status: "resolved"` or `status: "false_positive"`. If any targetCrime remains `"pending"`, return to Step 3 (Emergency crime resolution) and resolve it first.

**Step 5c-2 — Validate targets:**

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
node "$CLAUDE_DIR/scripts/tickets/validate-ticket-targets.js" \
  --ticket-key="$ARGUMENT_LINE" --tickets="Tickets.json"
```

**Convergence loop**: If Step 5c-2 exits 1, fix the reported violations (resolve remaining crimes/stubs, update contracts), then re-run the Gate. **Loop until it passes before proceeding to Step 6.**

**Step 5c-3**: 5b-report covers target+annotation+clause; certificate = proof. no Step removed/renumbered/optional.

> **Deferral policy — forbidden in principle, punishable if shirking**: Deferral is
> **forbidden as a principle** — resolve every blocker on the spot. Deferral is
> permitted **only as an extremely exceptional measure when continuing poses a clear,
> demonstrated danger** (e.g. unrecoverable state corruption or a pipeline-wide
> deadlock with no safe recovery). Every deferral is later audited by a human; a
> deferral judged to be **shirking** (an avoidable postponement) incurs **penalty**.
> When in doubt, resolve — do not defer.

**Crime deferral — create an AI-executable ticket for an unresolved targetCrime**:

*When to use*: The AI MAY defer a targetCrime **only when the Deferral policy's clear-danger condition is met** — continuing poses a clear, demonstrated danger (e.g. unrecoverable state corruption or a pipeline-wide deadlock with no safe recovery). If a targetCrime genuinely cannot be resolved safely in this session without a separate AI-executable ticket, defer it by creating that ticket. This is the **exception**, not the default — resolve on the spot whenever possible.

*What the flow does*: `create-crime-deferral-ticket.js` routes through the **shared creation core** (`generic-ticket-creation.js`). `createCrimeDeferralTicket` calls `createTickets` with a **`crimeDeferral` seed**, which:
1. deep-clones the ticket being started (`$ARGUMENT_LINE`) via `createTicketFromSource`,
2. appends a **non-PX ticket in the max phase** (status `todo`),
3. sets the matching `targetCrime`'s `deferredTo` to the new key — satisfying `validate-ticket-targets.js` Check 9 (ORPHAN_TICKET_REF requires a valid deferredTo),
4. commits atomically — or aborts with **zero writes** on any failure (C002).

The seed shape the core receives is `{ type: "crimeDeferral", sourceKey: <started ticket>, seed: { title, scope, background }, crimeId: <targetCrime id> }`. Run it — the CLI builds that seed from your arguments:

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
# Example (replace $ARGUMENT_LINE with the started ticket key and TC-1 with the real crimeId):
echo '{"title":"Port PJMEDIA to the conver crate","scope":["vendor/pjmedia","src/media"],"background":"Blocked by FFI linkage; needs a dedicated implementation ticket"}' \
  | node "$CLAUDE_DIR/scripts/tickets/create-crime-deferral-ticket.js" \
      --source-key="$ARGUMENT_LINE" --crime-id="TC-1"
```

*On success*: stdout prints a Markdown Action-directive starting with `## Created: <new key>`. The new ticket carries the SOURCE's **OLD content** — rewrite it into the NEW work item **one field at a time (max 3 fields per `update-ticket.js` call)**, in this order: `title` → `background` → `scope` → `acceptanceCriteria` → `invariants` → `testUnit` → `testIntegration` → `testExceptions` → `contracts` → `investigation` → `boyScoutPlan` → `instrumentation` → `notes`. **PRESERVE** `nodeIds`/`relatedTicketIds`/`referenceSection`/`referenceUrls`/`sourcePaths`/`rfcDiscrepancies` — they are already correct from the clone; add to arrays, never overwrite.

*On failure*: the script exits non-zero and writes nothing — Tickets.json is untouched (atomic all-or-nothing). Read the stderr error (e.g. a wrong `--crime-id`), fix the argument, and re-run.

*Then*: re-run the Gate (`validate-ticket-targets.js` / Step 5c) so Check 9 passes. **Terminal-excuse language ("blocked on external dependency", "awaiting another team") is FORBIDDEN as a justification** — every blocker is internal AI work. The crime-first invariant is absolute: targetCrimes must be resolved before targetStubs are addressed, and the original ticket must not proceed with unresolved crimes.

> **Note**: Final contract fulfillment is verified by `/review-ticket` Step 10b (`verify-final-contracts.js`), where the ticket is already `done`. Running it at Step 5c would fail because the ticket is still `planned` and the implementation is not yet complete.

### Step 6: Active search for incomplete implementations (mandatory)

After completing the implementation, **scrutinize all code you changed** before declaring completion, and check for mixed-in incomplete implementations. This is an **active step to discover omissions that automated scripts cannot detect**; skipping is prohibited.

```bash
# View the list of changed files
git diff "$(git merge-base HEAD origin/master)" --name-only

# After confirming, scrutinize the changed lines of each file
```

**Verification criteria** — Check line by line whether the following patterns are present in the changed code:

1. `todo!()`, `unimplemented!()`, `panic!()` — Does it have a `[::STUB::]` marker?
2. Empty function bodies (`fn foo() {}`) — Is it left as a placeholder?
3. `return Ok(())` / `return None` / `return Default::default()` — Is error handling incomplete?
4. Commented-out implementation code — Is debris left behind?
5. `TODO` / `FIXME` / `HACK` / `XXX` — Is it accompanied by a `[::STUB::]` marker?
6. Mock / Fake objects — Does it have a `[::STUB::]` marker?
7. `#[allow(...)]` — Does the suppression reason include a `[::STUB::]` marker?

If an incomplete implementation is found:
1. If no `[::STUB::]` marker → Use `insert-stub.js` to add the marker (do NOT edit source files directly)
2. Record it as a crime via `malfeasance-create.js`
3. Resolve it immediately (complete implementation, add marker, etc.). If unresolvable, change `status` to `false_positive` via `malfeasance-update.js` and record the reason in `note`

```bash
# Record a crime
node "$CLAUDE_DIR/scripts/tickets/malfeasance-create.js" "<file>" <line> "<description>"
```

After recording, re-run `scan-crimes.sh` to verify the crime has been correctly reflected in Malfeasance.json:

```bash
"$CLAUDE_DIR/scripts/tickets/scan-crimes.sh"
```

### Step 7: Compilation verification and testing

Run compilation verification and tests on the implemented content. Follow the guidelines below;
the AI determines the approach based on the situation:

- **Working directory**: Execute in the appropriate directory depending on the scope of changes (project root, relevant crate directory, etc.). If `cd` navigation is needed, use a **subshell** `(cd <dir> && <command>)` to avoid affecting the current directory of subsequent commands.
- **Compilation verification**: If a Makefile exists in the selected directory with `check`-family targets (`check`, `check-be`, `check-all`, etc.), prefer using `make`. If no Makefile exists or no relevant target is defined, use `cargo check`. Add appropriate flags such as `--all-targets` or `--workspace` as needed.
- **Test execution**: Similarly, if a Makefile has a `test` target defined, prefer `make test`; otherwise use `cargo test`. Determine the test scope (crate-specific, whole workspace, etc.) based on the impact range of the changes.

```bash
# Example: Using Makefile's check-be at the project root
(cd "$CLAUDE_DIR/.." && make check-be)

# Example: No Makefile in a specific crate
(cd crates/voiput && cargo check --all-targets)
```

**Principle of complete warning/error resolution**:
- Warnings and errors detected by `cargo check`, `cargo test` (or via `make` commands) **must be resolved without exception**. Proceeding to the next step with unresolved items is prohibited.
- Proceeding to the next step when **even one `cargo test` (or `make test`) fails** is prohibited. Fix until all tests pass.
- If warnings or errors must unavoidably remain (e.g., scheduled for resolution in another ticket), you must **use `insert-stub.js --resolve-by-ticket=<EXISTING_TICKET_KEY>` to add a `[::STUB::]` marker referencing an existing ticket, and suppress the warning/error using appropriate mechanisms such as `#[allow(...)]` or `#[cfg(test)]`, ensuring that other tickets' compilation and tests are not blocked**. The ticket referenced in `--resolve-by-ticket` MUST already exist in Tickets.json. Creating new non-existent tickets or using MUST RESOLVE to defer is forbidden.
- If the suppression is insufficient and blocks subsequent builds or tests, it is considered a bug.

**Suppression and `[::STUB::]` consistency verification**:
- After `cargo check` (or `make check-*`) passes, extract all locations where suppression mechanisms such as `#[allow(...)]` are used, and verify that each has a corresponding `[::STUB::]` marker and planned resolution ticket ID clearly stated at the same location
- **Suppression without `[::STUB::]`** → Use `insert-stub.js --resolve-by-ticket=<EXISTING_TICKET_KEY>` to add the marker with an existing ticket reference. Do NOT write ticket IDs directly in source files.
- **`[::STUB::]` without suppression** → Check whether compilation verification produces an error. If there is an error, add `#[allow(...)]`; if there is no error, suppression is unnecessary (it can be considered a deliberate design stub)
- After consistency verification, **re-run compilation verification**

### Step 7.5: Rust interface law gate (conditional)

<!-- law-skill:checkpoint --> Law skill built/changed: apply each `skills/*-law`; `gate`; `attest`; v3 `dev` + `installed`; every required check `machine_verified`; record `closure`.
<!-- law-skill:trigger:rust-interface-law --> `rust-interface-law`: apply only when changed/target path matches `crates/**` unit role `rest|websocket|cli|grpc|mcp|a2a`; shared `operation|core` only if ticket declares interface scope. `applies` exit 3 = skip.

`Law: not applicable` → skip.
Otherwise run `implementation-check`, `gate --implementation`, and `attest` per `SKILL.md`; exit 50 → fix findings.
Attest every `lawScope` phase; `unset` → `status=done` forbidden.
Completion requires implementation-check pass, gate exit 0, and all phase attest ok.

### Step 8: Quality check

After implementation, enumerate the changed files and execute:

```bash
node "$CLAUDE_DIR/scripts/tickets/review/run-quality-checks.js" src/file1.rs src/file2.rs
```

Generate a report via pipe:

```bash
node "$CLAUDE_DIR/scripts/tickets/review/run-quality-checks.js" src/file1.rs | node "$CLAUDE_DIR/scripts/tickets/review/generate-report.js"
```

### Step 9: Save implementation results

After passing compilation verification, tests, and quality checks, save a summary of the implementation content to the ticket's JSON fields via `update-ticket.js`:

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
echo '{
  "changes": [{"before":"old state","after":"new state","description":"change description"}],
  "notes": "Implementation summary:\n- Changed files: a.rs, b.rs\n- Key changes: ...\n- Test results: all xx tests passed"
}' | node "$CLAUDE_DIR/scripts/tickets/update-ticket.js" "Tickets.json" "$ARGUMENT_LINE" --append
```

This makes it possible to trace "how the implementation was done" when checking the ticket later.

#### Re-export spec file with implementation locations

Re-export the spec file to reflect the newly added `[::TICKET::]` annotations as implementation locations:

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
mkdir -p specs && \
node "$CLAUDE_DIR/scripts/tickets/show-ticket-context.js" \
  --ticket-key="$ARGUMENT_LINE" --for-spec > "specs/$ARGUMENT_LINE.md"
```

### Step 10: Transition to done

After passing compilation verification, tests, and quality checks, run the **no-excuse gate** — a ticket must not be marked `done` while a terminal-excuse stub referencing it survives:

```bash
node "$CLAUDE_DIR/scripts/tickets/validate-no-external-excuses.js" --fail-on-excuse
```

If it exits non-zero, fix each reported marker (remove / rewrite the plan / rewrite the key) and re-run until exit 0. Then:

```bash
ARGUMENT_LINE="${ARGUMENTS%%$'\n'*}"
echo '{"status":"done"}' | node "$CLAUDE_DIR/scripts/tickets/update-ticket.js" "Tickets.json" "$ARGUMENT_LINE"
```

If there are quality issues, fix them before transitioning to `done`.

## Design Amendment Rule (never stop)

SPEC, RFC.md, RFC-GRAPH.json, RFC-Dirs-Tree.json, Tickets.json = pre-implementation design,
not proof. omission / contradiction / deficiency / danger found during implementation →
resolve now, never defer, never hand-edit.

route: `design-amendment.js` (dry-run first, then `--apply`) → owner rederive → `verify-amendment.js`.
stale allocate/formula chain → run owner (`/workspacify-allocate`, `/grill-me-for-rfc`) → re-run `verify-amendment`.
absent artifact → `skipped:absent`, exit 0; never a block. unreadable / ambiguous → accurate error.
fixes[] = amendment instruction. rerun until new-finding count 0 twice, same digest. hand edit = defect.
