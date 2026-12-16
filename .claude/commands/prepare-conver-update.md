---
description: Prepare conver updates from workspace candidate ledgers and dated .claude commits.
argument-hint: "<workspace-dir>... [from=YYYY-MM-DD] [to=YYYY-MM-DD]"
disable-model-invocation: true
---

# CRITICAL — NON-INTERACTIVE, END-TO-END EXECUTION

> **Argument rule:** Arguments = space-separated tokens on this command's own line only; a newline ends them.
> Free-form text after the first newline is input to incorporate — never a reason to reject.

MUST run uninterrupted, non-interactively through the final Step. DO NOT ask, confirm, wait, or end the turn early.
Decide from code, types, tests, docs, and local conventions; choose minimal, backward-compatible, reversible changes.
STOP only on final-Step completion or an unresolvable external blocker.
OUT: final report only — outcome, artifacts, validation, assumptions, external blockers, risks.

# /prepare-conver-update

Role: consume candidate ledgers from N directories, re-verify dated `.claude` commits, report only generic conver absorption targets, mark every read candidate `operated`, re-render candidate-only Markdown. **This command prepares absorption, it does not implement it.** After the report, per human instruction, `/make-ticket <P{phaseID}-{ticketID}>` ticketizes each generic target; the report is the prior-conversation input.

## Language Protocol

MUST: chat Japanese · code comments English · design docs/plans/tasks English · runtime logs English.

## Arguments

Tokens: `<dir>... [from=YYYY-MM-DD] [to=YYYY-MM-DD]`.

- Each non-`from=`/`to=` token is one workspace directory `D`. Resolve absolute. Deduplicate. At least one required.
- `from` and `to` are optional and independent: one alone is honored; neither from nor to present means skip git scanning.
- Date is strict `YYYY-MM-DD`. `to` includes the whole day. `from > to` is a named per-D error.
- Reject an absent directory, a non-directory, or a malformed date before any ledger read.

## Path anchors (per D, resolve once)

```bash
D_ABS="$(cd "<dir>" && pwd)"
TARGET_CLAUDE_DIR="$D_ABS/.claude"
CLI="$TARGET_CLAUDE_DIR/scripts/pickup-conver-update-candidates/cli.js"
LEDGER="$D_ABS/CONVER-UPDATE-CANDIDATES.json"
MARKDOWN="$D_ABS/CONVER-UPDATE-CANDIDATES.md"
```

Taxonomy: `node "$CLI" schema`.

## Inputs

A. Ledger (date-independent): read `MARKDOWN` narrative; snapshot machine truth. `from`/`to` never filter this input:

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

- **A1 absorption is the default:** unless a change is clearly harmful (including X7, X8, G2) or workspace-only with no possible general form, actively consider a beneficial absorption method; for X1/X2/X3 record the adaptation attempted and why it fails.
- Gates: G1 scope, G2 non-destructive, G3 no project residue, G4 real evidence, G5 testable, G6 no gate weakening.
- Absorb only changes whose absorbed form is generic, safe, testable and non-destructive; forbid project-specific name, path, stack branch, ticket id, business rule, or credential (G3, X1).
- **Strictly forbidden: any absorption implementation optimized for an individual workspace or otherwise non-generic.**
- `generalization: adapt` requires a concrete adaptation plan removing project residue.
- Report: candidate or commit, verdict, value category, exclusion code, evidence. Excluded changes: report only; never persist.

Categories: correctness, safety, efficiency, generality, density, clarity, consistency, testability, observability, evolvability.
Statuses: candidate, accepted, absorbed, operated. Exclusions: X1 project-specific, X2 one-off, X3 environment, X4 duplicate, X5 cosmetic, X6 low confidence, X7 secret, X8 gate weakening.

## Steps

1. Parse and validate arguments. A per-D error is reported; other directories continue.
2. For each D (date-independent): load JSON; a missing or unparseable ledger or a missing Markdown is a named per-D error. Read the Markdown. Snapshot candidate ids.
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

7. **Report in Japanese.** Final report per D: counts (read, operated, generic, excluded by X code, commits inspected). For each X1/X2/X3 exclusion state the adaptation attempted and why no general form exists. Emit one **ticketization brief** per generic target, ready for `/make-ticket`: title; background (Goal / Purpose / Motivation / Constraints); scope and target files; testUnit / testIntegration / testExceptions; acceptance criteria (happy / error / edge); contracts (precondition / postcondition / invariant); evidence (candidate IDs, commit SHAs, file:hunk); verification command. Brief field labels stay English for `/make-ticket`.

## Ticketization handoff

- Absorption into conver is ticketized by `/make-ticket <P{phaseID}-{ticketID}>` after the report, per human instruction; this command never creates the ticket or implements the change.
- The human supplies the ticket key; the report is the prior-conversation input.
- A generic target without a complete brief is not ready for ticketization.

## Invariants

- JSON truth; Markdown generated.
- Markdown renders `status=candidate` only; accepted, absorbed, operated stay in JSON.
- Every read candidate becomes `operated`.
- `from`/`to` bound the git scan only; every status=candidate candidate is read and operated regardless of dates.
- Git findings never write the ledger.
- Per-directory failure is isolated; other directories continue.
- No conver implementation in this command; workspace-specific optimization and non-generic absorption are strictly forbidden.
- The report is `/make-ticket`-ready.
