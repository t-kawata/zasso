---
description: Safely extend SYSTEM-DESIGN.md from supplied material and free instruction, derive packages, and prove the downstream chain.
argument-hint: [<material file|directory>...]
disable-model-invocation: true
---

# CRITICAL — NON-INTERACTIVE, END-TO-END EXECUTION

> **Argument rule:** Arguments = space-separated tokens on this command's own line only; a newline ends them.
> Free-form text after the first newline is input to incorporate — never a reason to reject.

MUST run uninterrupted through the final Step. DO NOT end the turn except on final-Step completion or an external blocker that cannot be resolved internally. Waiting is NOT completion: use Monitor, background tasks, or polling; resume immediately. NEVER say “waiting,” “I will report later,” or equivalent. Intermediate status is not output. Time limits change validation method only: narrow by impact, target tests, or parallelize/background work; NEVER reduce completion criteria, defer, or justify deferral.

Strictly prohibit questions, confirmations, approvals, options, and human-decision delegation. Decide from code, types, tests, docs, and local conventions. If indeterminate, choose the minimal, backward-compatible, reversible, conventional, lowest-risk change. Flow: analyze → decide → implement → validate → fix → revalidate → complete. Ambiguity, uncertainty, failures, and missing preferences are not stopping conditions: inspect, retry, monitor, isolate, safely fall back, and continue. If about to ask, defer, wait, or provide progress-only output, delete it and perform the next concrete action. Final report ONLY: outcome, artifacts, validation, assumptions/rationale, unavoidable external blockers, and remaining risks.

# /workspacify-expand

## Role

Any material + free instruction → REQUEST → anchored `SYSTEM-DESIGN.md` edit → derived packages → downstream readiness proof → one atomic commit.

Not interface-only. Nine-role completion = one caller, not definition. Intake never role-suffix-specific.

## Guarantee

`apply` exit 0 ⇔ all eight readiness rows `READY` + transaction committed. Blocked row → zero bytes written. `APPLIED` → spec, manifest, allocate decisions, every `RFC-SEED.md`, allocate manifest, tree decisions (when present), extension plan, readiness receipt derived from one request and committed together. Readiness sandbox proves real allocate `extend`, byte-exact spec reconstruction, seed rendering, seed source-hash binding.

## Path anchor

Once:

```bash
printf '%s/.claude\n' "$(git rev-parse --show-toplevel)"
```

→ `CLAUDE_DIR`. Reuse literal in every later block. No second `git rev-parse`; never assume cwd = repo root.

## Language Protocol

| Context | Language |
|---|---|
| Chat, proposals, explanations addressing user | Japanese only |
| Code comments | English |
| Design docs, plans, tasks | English |
| Runtime logs | English |
| Every other non-user-directed context | English |

## Arguments

In: `[<material file|directory>...]` + optional free instruction. Material primary; instruction extends.

Split before resolve: existing file/directory token = material path; remaining prose = free instruction.

- Material base order: invocation dir → subject root → repo root. `~`, absolute accepted. Directory walk: sorted; regular files only. Symlink → `MATERIAL_SYMLINK_REFUSED` with target-path fix.
- Free instruction never relocates subject, REQUEST or any fixed artifact.
- No material + no instruction → `MATERIAL_REQUIRED`. Missing path → `MATERIAL_NOT_FOUND` + every base tried. Empty dir → `MATERIAL_EMPTY_DIRECTORY`.
- Material = read-only evidence. Never copied into workspace; never executed. Hashes recorded in `provenance.materials`; replayable.
- `plan`/`apply` machine input = fixed REQUEST. Material paths never passed to them. Only `material` accepts arguments.

## Fixed inputs

| Artifact | Fixed path |
|---|---|
| Subject root | nearest ancestor holding `WORKSPACIFY-TREE-MANIFEST.json` |
| Request | `workspacify/expand/REQUEST.json` |
| Specification | `SYSTEM-DESIGN.md` |
| Manifest | `WORKSPACIFY-TREE-MANIFEST.json` |
| Allocate decisions | `workspacify/allocate/DECISIONS.json` |
| Tree decisions (optional) | `workspacify/tree/DECISIONS.json` |
| Extension plan (output) | `workspacify/expand/EXTENSION-PLAN.json` |
| Readiness receipt (output) | `workspacify/expand/READINESS.json` |

## Scripts

Base: `.claude/scripts/workspacify-expand/`.

| Subcommand | Contract |
|---|---|
| `run.mjs material <paths...>` | Read-only. Resolve/walk/hash material; print `materials`, `digest`, `findings`. |
| `run.mjs status` | Read-only. Workspace root, manifest hash, package count, applied request digests, last receipt. No drift/readiness run. |
| `run.mjs plan` | Validate REQUEST, plan edits, derive packages, prove 8-row chain. Zero writes. |
| `run.mjs apply` | Same proof + one transaction: spec, manifest, allocate decisions, tree decisions, extension plan, receipt. |
| `run.mjs preflight` | Readiness for current REQUEST only. Exit 0 ⇔ no `BLOCKED` row. |

`plan`/`apply` print JSON. `preflight` prints Markdown table; refusal also JSON on stderr + exit 1. `status|plan|apply|preflight` reject any argument, exit 2; only `material` takes paths. Identical `request_id` + canonical content → `PASS_NOOP` before validation; later `preflight` then has zero rows.

## Step 0 — subject + baseline

```bash
node "$CLAUDE_DIR/scripts/workspacify-expand/run.mjs" status
```

Read `workspaceRoot`, `manifestHash`, `packageCount`, `appliedRequests`, `readiness`. Missing root = fatal → `/workspacify-tree` first. Modified manifest/broken chain → `DRIFT_REFUSED` at `plan`/`apply`: restore published manifest from VCS or owning stage; never hand-edit `integrity.manifest_hash`.

## Step 1 — material → REQUEST

Run from invocation dir.

```bash
node "$CLAUDE_DIR/scripts/workspacify-expand/run.mjs" material <material paths...>
```

- `ok:true` → read every `materials[].path`; record `materials` + `digest` under `provenance.materials` / `provenance.material_digest`.
- `ok:false` → no REQUEST. Apply finding `fix`; `MATERIAL_NOT_FOUND` lists tried bases; `MATERIAL_EMPTY_DIRECTORY` names dir; `MATERIAL_SYMLINK_REFUSED` names link + target.
- No material → free instruction only; `provenance.materials = []`.

Read every supplied statement/file/paste/excerpt fully before writing. Material primary; instruction clarifies/adds. One statement → one intent.

| Input | REQUEST field |
|---|---|
| Design fact/constraint/behavior/interface obligation/threat model/invariant | one `design_changes` entry |
| New component needing own directory | one `packages` entry |
| Interaction new component consumes | `packages[].consumes` or `boundaries[]` |
| Stable expansion identity | `request_id` + `provenance` |

Rules:

- `anchor` = exact ATX heading title in current `SYSTEM-DESIGN.md`; smallest owning section. Never rename/duplicate existing heading. New heading only via `create_section`.
- `content` = body Markdown; NEVER ATX heading line. New heading only via `create_section` (`heading` + `level`). Any other heading change → `HEADING_SET_CHANGED`. Substructure = bold labels/lists.
- Modes: `append` additive fact; `insert_after` before existing body; `replace_section` correction only + current `expected_section_sha256`; `create_section` new heading+body at anchor body end, existing heading refused.
- `packages[].name`/`.path` absent from request+manifest. Every requested package named by ≥1 `design_changes[].packages`; else `PACKAGE_NOT_JUSTIFIED`. Supply `responsibilities`; else generic role default. `kind` follows mandatory suffix, else `production-library`.
- Every `consumes[].to`, `boundaries[].consumer`/`.provider` names existing/requested package. Dangling ref refused, never dropped.
- Request = additions only. Existing ids/paths/edges/boundaries/approvals/seed sections never renamed/moved/removed.
- Fixed REQUEST = UTF-8 JSON, no comments, `workspacify/expand/REQUEST.json` under subject root.

### Anchor inventory

Run at subject root. Output line, level, exact anchor, body hash → choose anchor, fill `expected_section_sha256`.

```bash
node --input-type=module -e '
import { readFileSync } from "node:fs";
const { buildHeadingIndex } = await import(`file://${process.env.CLAUDE_DIR}/scripts/workspacify-expand/lib/spec-editor.mjs`);
const text = readFileSync("SYSTEM-DESIGN.md", "utf8");
for (const h of buildHeadingIndex(text).headings) console.log(`${h.line}\t${h.level}\t${h.path}\t${h.bodySha256}`);
'
```

Duplicate paths listed; editor refuses with every candidate line.

## Package addition checks

Ordered. Refusal at any layer → zero writes.

1. REQUEST: unknown field, empty content, unsafe path, unknown `layer`/`kind`/`connection_kind`, self boundary, dangling ref, package without design change.
2. Derivation: next-free `pkg-NNNN`/`boundary-NNN`, existing tree root, duplicate name/path, no renumber.
3. Live path: containment, no symlink ancestor, leaf absent/empty dir. Existing file/non-empty dir never adopted.
4. Sandbox: real allocate `extend`, byte-exact spec reconstruction, seed rendering, seed source-hash binding, allocate manifest; tree `gate` when tree decisions exist.

Post-transaction-start failure → every byte restored; journal `rolledback`.

## Step 2 — prove + repair

```bash
node "$CLAUDE_DIR/scripts/workspacify-expand/run.mjs" plan
```

`READY` = every downstream precondition establishable by this command satisfied. `REFUSED`/`READINESS_BLOCKED` → code, file, cause, fix, rerun. Fix REQUEST; rerun `plan` same turn. Never bypass check, weaken request, hand-edit `SYSTEM-DESIGN.md`.

Loop bounded by convergence: each iteration changes named field. Same code after correct fix → row `file`/`cause` = defect; repair artifact.

## Step 3 — atomic apply

```bash
node "$CLAUDE_DIR/scripts/workspacify-expand/run.mjs" apply
```

- `APPLIED` → spec, manifest, decisions, seeds, allocate manifest, extension plan, receipt published together. Capture `newPackageIds`, `requestDigest`, `readiness.rows`, journal.
- `PASS_NOOP` → exact request already applied; zero ids/bytes. Verify via `status.appliedRequests`.
- Refusal → zero writes; return Step 2 with fix.

Transaction snapshots every target; failure restores every byte, journal `rolledback`. Lock holder → `WORKSPACE_LOCKED`; inspect, never delete blindly.

## Step 4 — report + handoff

Report: request id/digest; material paths/digest; spec edits (`anchor`, `mode`, inserted chars, added headings); new package ids/boundaries; seed write count; 8-row readiness + `waitingOn`; applied files. Never claim later command executed. `smooth-sequences`→`split-to-tickets` = order rows: input produced by named predecessor; `READY` proves order + fixed-name handoff, not execution.

## REQUEST schema

```json
{
  "schema_version": 1,
  "request_id": "stable-id",
  "design_changes": [
    { "anchor": "2.1 Threat model", "mode": "append", "content": "...", "packages": ["demo-observer"] },
    { "anchor": "3.4 Trust boundaries", "mode": "replace_section", "content": "...", "expected_section_sha256": "64-hex" },
    { "anchor": "3. Trust boundaries", "mode": "create_section", "heading": "3.5 Audit trail", "level": 2, "content": "..." }
  ],
  "packages": [
    { "name": "demo-observer", "path": "crates/demo-observer", "kind": "adapter", "layer": "adapters",
      "responsibilities": ["observe the canonical object stream"],
      "consumes": [{ "to": "demo-operation", "connection_kind": "typed_protocol_input", "reason_code": "operation-envelope" }] }
  ],
  "boundaries": [],
  "provenance": {
    "ticket": "<ticket-key>",
    "materials": [{ "path": "/abs/brief.md", "sha256": "64-hex", "bytes": 1024, "kind": "file" }],
    "material_digest": "64-hex"
  }
}
```

Refused with exact `field`: unknown top-level field, bad shape, dangling package ref, duplicate name/path, unsafe/occupied package path, unknown `layer`/`kind`/`connection_kind`, self boundary, empty design change, packages without design change, `create_section` missing unique `heading` or `level` outside 1–6, `replace_section` without 64-hex hash.

## Edit invariants

- Anchored edits only. `append`/`insert_after` preserve every byte outside insertion. `replace_section` keeps heading line + every byte outside replaced body. `create_section` inserts one declared heading+body; every other byte preserved.
- Existing heading paths/levels/order never change; only declared `create_section` headings added; every added heading unique.
- Manifest ids append-only: next-free `pkg-NNNN`, `boundary-NNN`; existing ids never renumber.
- Implementation order: every added package recomputes the full provider-first order from the real edges. A new provider is never appended after an existing consumer; `order_policy: append-only` is not emitted and no baseline edge is fabricated to make a terminal wave look consistent.
- `input.source_hash` = `SHA-256` of LF-normalized edited spec; source metrics + manifest self-hash recomputed through owner.
- Attestation never rewritten. `semantic_review` → `REVIEW_REQUIRED`; allocate decisions → `APPROVED`.
- Existing package ids/paths/edges/boundaries/approvals/seed sections 4–13 untouched.
- Identical request → `PASS_NOOP`: zero ids/bytes.

## Readiness contract

Ordered chain; row = `READY`|`BLOCKED`. Later artifact names producer in `waitingOn`:

`allocate` → `educe-sequences` → `explain-seed` → `grill-me-for-rfc` → `smooth-sequences` → `graphify-rfc` → `boundify-graph` → `split-to-tickets`.

| Command | Probe |
|---|---|
| `allocate` | Sandbox mirrors existing package dirs; runs real `extend`. Live: `validate` → `gate` → `extend` (populated) or `finalize` (fresh). |
| `educe-sequences` | `SYSTEM-DESIGN.md` parses + reconstructs byte-exact. |
| `explain-seed` | Every package has seed decision; every sandbox seed builds `explain-seed info` fact record. |
| `grill-me-for-rfc` | Every seed `source_spec.sha256` = manifest `input.source_hash`. |
| `smooth-sequences` | READY, `waitingOn: grill-me-for-rfc`. |
| `graphify-rfc` | READY, `waitingOn: smooth-sequences`. |
| `boundify-graph` | READY, `waitingOn: graphify-rfc`. |
| `split-to-tickets` | READY, `waitingOn: boundify-graph`. |

`BLOCKED` → command, code, file, cause, fix, rerun. Allocate finalize = fresh only (`G2.4`); populated → `extend` (missing package dirs only, every seed re-rendered, allocate manifest written); sandbox proves that exact path. Row codes: `SANDBOX_ALLOCATE_FAILED`, `ALLOCATE_GATE_FAILED`, `SPEC_PARSE_FAILED`, `EXPLAIN_SEED_FAILED`, `SEED_DECISIONS_MISSING`, `SEED_DECISION_MISSING`, `SEED_SOURCE_HASH_MISMATCH`, `NO_PACKAGES`, `PROBE_FAILED`.

## Failure and fix

| Code | Fix |
|---|---|
| `MATERIAL_REQUIRED` | pass material file/dir or free instruction |
| `MATERIAL_NOT_FOUND` | existing path; finding lists every base tried |
| `MATERIAL_EMPTY_DIRECTORY` | dir with ≥1 regular file |
| `MATERIAL_SYMLINK_REFUSED` | target path explicitly, not symlink |
| `MATERIAL_UNREADABLE` | make readable or remove from args |
| `MATERIAL_UNSUPPORTED` | regular file or dir of regular files |
| `REQUEST_MISSING` | author `workspacify/expand/REQUEST.json` |
| `REQUEST_INVALID` | fix named field; unknown fields refused, never ignored |
| `REQUEST_ID_REUSED` | new `request_id` for different content |
| `ANCHOR_NOT_FOUND` | exact path from anchor inventory |
| `ANCHOR_AMBIGUOUS` | duplicate title; pick another section or repair duplicate outside this command |
| `SECTION_HASH_MISMATCH` | set `expected_section_sha256` to current body hash |
| `HEADING_SET_CHANGED` | declare new heading via `create_section`; remove undeclared ATX lines from `content` |
| `HEADING_EXISTS` | heading title absent from document + request |
| `EDIT_RECONSTRUCTION_MISMATCH` | never hand-edit spec; recompute plan |
| `PACKAGE_REFERENCE_INVALID` | rename or add missing package |
| `PACKAGE_NOT_JUSTIFIED` | design change that requires the package |
| `PACKAGE_PATH_UNSAFE` | workspace-relative; no `..`, absolute prefix, backslash, empty segment |
| `PACKAGE_PATH_OCCUPIED` | path without existing files |
| `PACKAGE_PATH_SYMLINK` | real directory ancestor or another path |
| `PACKAGE_PATH_INVALID` | path under existing tree root |
| `DERIVATION_FAILED` / `SPEC_EDIT_FAILED` | first finding's `field`, `cause`, `fix` |
| `DRIFT_REFUSED` | restore published manifest/hash chain first |
| `LINEAGE_MISSING` | restore `integrity.manifest_hash` before expanding |
| `WORKSPACE_LOCKED` | inspect holder; never delete blindly |
| `ID_CAPACITY_EXCEEDED` | schema update required |
| `READINESS_BLOCKED` | blocked row's file, cause, fix, rerun |
| `SANDBOX_SELF_HEAL_DIVERGED` | complete mandatory roles via `/workspacify-tree` + `/workspacify-allocate`; rerun expand |

## Law

No law gate here: `apply` writes design artifacts, not implementation. Interface roles = one caller, never fixed authority. Law scope = implementing ticket's obligation. No `skills/*-law` gate, no attestation write.

## Non-goals

- Rewrite live package dirs. Expand adds missing dirs via seed write; never renames/removes existing. Allocate `extend` = idempotent counterpart.
- Impersonate `/grill-me-for-rfc` or `/smooth-sequences` decisions.
- Rename/move/delete existing package, boundary, edge, seed section.
- Edit/rename/remove existing heading line. Only declared `create_section` adds heading.
- Select/relocate subject by argument. Material = evidence only; subject = nearest ancestor holding `WORKSPACIFY-TREE-MANIFEST.json`.
