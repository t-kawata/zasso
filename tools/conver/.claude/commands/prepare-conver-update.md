---
description: Prepare conver updates from workspace candidate ledgers and dated .claude commits.
disable-model-invocation: true
---

# CRITICAL — NON-INTERACTIVE, END-TO-END EXECUTION

> **Argument rule:** Arguments = space-separated tokens on this command's own line only; a newline ends them.
> Free-form text after the first newline is input to incorporate — never a reason to reject.

MUST run uninterrupted through the final Step. DO NOT end the turn except on final-Step completion or an external blocker that cannot be resolved internally. Strictly prohibit questions, confirmations, approvals, options, and human-decision delegation. Decide from code, tests, and local conventions. Final report ONLY: outcome, artifacts, validation, assumptions/rationale, blockers, risks.

# /prepare-conver-update

Role: consume candidate ledgers from N directories, re-verify dated `.claude` commits, report only generic conver absorption targets, mark every read candidate `operated`, re-render candidate-only Markdown.

## Language Protocol

| Context | Language |
|---|---|
| Chat, proposals, explanations addressing user | Japanese only |
| Code comments | English |
| Design docs, plans, tasks | English |
| Runtime logs | English |
| Every other non-user-directed context | English |

## Arguments

Tokens: `<dir>... [from=YYYY-MM-DD] [to=YYYY-MM-DD]`.

- Each non-`from=`/`to=` token is one workspace directory `D`. Resolve absolute. Deduplicate. At least one required.
- `from` and `to` are optional and independent: one alone is honored; neither from nor to present means skip git scanning.
- Date is strict `YYYY-MM-DD`. `to` includes the whole day. `from > to` is a named per-D error.
- Reject an absent directory, a non-directory, or a malformed date before any ledger read.

## Path anchors (per D, resolve once)

```bash
D_ABS="$(cd "<dir>" && pwd)"
CLAUDE_DIR="$D_ABS/.claude"
CLI="$CLAUDE_DIR/scripts/pickup-conver-update-candidates/cli.js"
LEDGER="$D_ABS/CONVER-UPDATE-CANDIDATES.json"
MARKDOWN="$D_ABS/CONVER-UPDATE-CANDIDATES.md"
```

Reference the taxonomy once per D:

```bash
node "$CLI" schema
```

## Inputs

A. Ledger: read `MARKDOWN` narrative; snapshot machine truth:

```bash
node "$CLI" list --workspace="$D_ABS" --status=candidate --json
```

B. Optional git: when `from` or `to` is present, inspect commits in the window, `.claude` only. Omit the absent bound:

```bash
git -C "$D_ABS" log --since="<from>T00:00:00" --until="<to>T23:59:59" --format='%H %aI' --patch -- .claude   # both
git -C "$D_ABS" log --since="<from>T00:00:00" --format='%H %aI' --patch -- .claude                          # from only
git -C "$D_ABS" log --until="<to>T23:59:59" --format='%H %aI' --patch -- .claude                            # to only
```

No date = skip B. Git scanning verifies current reality; it never writes the ledger. Per-directory failure: report the named error and continue with the other directories.

## Judgment

Apply `criteria.js` to every read candidate and every commit hunk.

- Gates: G1 scope, G2 non-destructive, G3 no project residue, G4 real evidence, G5 testable, G6 no gate weakening.
- Absorb only generic, safe, testable, non-destructive changes.
- Forbid project-specific name, path, stack branch, ticket id, business rule, or credential (G3, X1).
- `generalization: adapt` requires a concrete adaptation plan removing project residue.
- Report: candidate or commit, verdict, value category, exclusion code, evidence.
- Excluded changes: report only; never persist.

Value categories: correctness, safety, efficiency, generality, density, clarity, consistency, testability, observability, evolvability.

Statuses: candidate, accepted, absorbed, operated.

Exclusions: X1 project-specific, X2 one-off, X3 environment, X4 duplicate, X5 cosmetic, X6 low confidence, X7 secret, X8 gate weakening.

## Steps

1. Parse and validate arguments. A per-D error is reported; other directories continue.
2. For each D: load JSON; a missing or unparseable ledger or a missing Markdown is a named per-D error. Read the Markdown. Snapshot candidate ids.
3. Optional: run the git log; parse commits and hunks under `.claude`. A non-git D is a named per-D error.
4. Judge. Build the generic-absorption report.
5. Mark every read candidate `operated`:

```bash
printf '%s' '{"status":"operated"}' | node "$CLI" update --workspace="$D_ABS" --id=<CUC-ID> --patch=-
```

6. Re-render:

```bash
node "$CLI" render --workspace="$D_ABS"
```

7. Final report: per-D counts (read, operated, generic, excluded by X code, commits inspected); generic targets grouped by file; blockers; risks.

## Invariants

- JSON truth; Markdown generated.
- Markdown renders `status=candidate` only; accepted, absorbed, operated stay in JSON.
- Every read candidate becomes `operated`.
- Git findings never write the ledger.
- Per-directory failure is isolated; other directories continue.
- No conver implementation in this command.
- No project-specific absorption.
