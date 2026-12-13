---
description: "Commit uncommitted changes and push unpushed commits for the current branch (-u creates remote branch)"
---

# CRITICAL — NON-INTERACTIVE, END-TO-END

> **Argument rule:** Arguments = space-separated tokens on this command's own line only; a newline ends them.
> Free-form text after the first newline is input to incorporate — never a reason to reject.

MUST run uninterrupted, non-interactively through the final Step. DO NOT ask, confirm, wait, or end the turn early.
Decide from code, types, tests, docs, and local conventions; choose minimal, backward-compatible, reversible changes.
STOP only on final-Step completion or an unresolvable external blocker.
OUT: final report only — outcome, artifacts, validation, assumptions, external blockers, risks.

**Never run tests, builds, linters, or formatters. This command commits and pushes only.**

# EPush Branch — English Commit & Push

Current branch → remote. Spec evidence → English message → commit → push.

## Step 1 — Evidence (one command)

Run once. It prints Markdown; every later Step reads it. Do not re-derive.

```bash
CLAUDE_DIR="$(git rev-parse --show-toplevel)/.claude"
node "$CLAUDE_DIR/scripts/tickets/collect-push-evidence.js"
```

## Step 2 — Dispatch (lookup only)

| State | Action |
|---|---|
| `conflicts` > 0 | Report "Conflicts are not resolved"; exit. |
| `uncommitted` = 0 and `unpushed` > 0 | Step 4. |
| `uncommitted` = 0 and `unpushed` = 0 | Report "Nothing to push"; exit. |
| `uncommitted` > 0 | Step 3. |

## Step 3 — Message (prose only)

- `Mode=exact` or `date-inferred` → subject `<Prefix>(<KEY>[,<KEY2>]): <Goal summary>`
- `Mode=diff` → subject `<Prefix>: <summary from Changed surfaces>`
- Body: `- **What**`, `- **Why**`, `- **Impact**` from `Spec evidence`, else `Changed surfaces`.
- `KEY` ← `Selected specs` basenames; multi-key file → split on `, `.
- Claim only what `Spec evidence` or `Changed surfaces` shows.
- Do not run tests, builds, linters, or formatters.

## Step 4 — Commit

```bash
git add .
git commit -m "<message>"
```

## Step 5 — Push

```bash
git push -u origin "$(git branch --show-current)"
```

Non-fast-forward → `git fetch --quiet origin`, report. No rebase, no force.

## Step 6 — Report

commit sha, branch, push result, `Mode`. Failure → error text.
