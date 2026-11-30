---
description: Safely extend SYSTEM-DESIGN.md from an authored request, derive packages, and prove the downstream chain.
disable-model-invocation: true
---

# /workspacify-expand

Role: safe design extension. Authored REQUEST -> anchored SYSTEM-DESIGN.md edit -> derived packages -> downstream readiness proof -> atomic commit.

Not an interface-only package adder. Nine-role completion is one caller of this command, not its definition.

## Inputs

- Subject root: nearest ancestor holding `WORKSPACIFY-TREE-MANIFEST.json`. Not selectable.
- Request: `workspacify/expand/REQUEST.json`. Fixed name.
- Specification: `SYSTEM-DESIGN.md`. Fixed name.
- Manifest: `WORKSPACIFY-TREE-MANIFEST.json`.
- Decisions: `workspacify/allocate/DECISIONS.json`.

No path argument. A non-empty positional argument is refused.

## Scripts

Base: `.claude/scripts/workspacify-expand/`.

| Subcommand | Contract |
|---|---|
| `run.mjs status` | Read-only subject, drift, package count and last readiness receipt. |
| `run.mjs plan` | Validate, edit, derive, prove readiness. No write. |
| `run.mjs apply` | Same, then one transaction: spec, manifest, decisions, extension plan, readiness receipt. |
| `run.mjs preflight` | Readiness only. Exit 0 iff no BLOCKED row. |

## REQUEST

```json
{
  "schema_version": 1,
  "request_id": "stable-id",
  "design_changes": [
    { "anchor": "2.1 Threat model", "mode": "append", "content": "..." },
    { "anchor": "3.4 Trust boundaries", "mode": "replace_section", "content": "...", "expected_section_sha256": "64-hex" }
  ],
  "packages": [
    { "name": "demo-observer", "path": "crates/demo-observer", "kind": "adapter", "layer": "adapters",
      "consumes": [{ "to": "demo-operation", "connection_kind": "typed_protocol_input", "reason_code": "operation-envelope" }] }
  ],
  "boundaries": [],
  "provenance": { "ticket": "PX-463" }
}
```

Modes: `append` inserts at section body end; `insert_after` inserts after the heading line; `replace_section` replaces only the body and requires the current `expected_section_sha256`. Heading lines never change.

Anchor = exact ATX heading path (text after `## `). Zero match -> `ANCHOR_NOT_FOUND`. More than one -> `ANCHOR_AMBIGUOUS` with every `{line, headingPath}`.

Unknown top-level field, dangling package reference, duplicate name/path -> `REQUEST_INVALID` or `PACKAGE_REFERENCE_INVALID` with field and fix.

## Invariants

- Anchored edits only. Append/insert preserve bytes outside the insertion. Replace keeps the heading and every byte outside the replaced body.
- Manifest ids append-only: next-free `pkg-NNNN`, `boundary-NNN`. Never renumber.
- Source hash authoritative: `input.source_hash = SHA-256(LF-normalized edited spec)`. Manifest self hash recomputed through its owner.
- Attestation never rewritten. `semantic_review` becomes `REVIEW_REQUIRED`; allocate decisions carry `APPROVED`.
- Existing package ids, paths, edges, boundaries, approvals and seed sections 4-13 untouched.
- Transaction snapshots spec, manifest, decisions and receipt. Any failure restores every byte and journals `rolledback`.
- Repeated identical `request_id` + content = `PASS_NOOP`: zero ids, zero bytes.

## Readiness

Ordered chain, every row `READY` with `waitingOn` naming a predecessor when the artifact is produced later:

`allocate` -> `educe-sequences` -> `explain-seed` -> `grill-me-for-rfc` -> `smooth-sequences` -> `graphify-rfc` -> `boundify-graph` -> `split-to-tickets`.

- `allocate`: manifest + spec locked; seed decisions present for every package.
- `educe-sequences`: `SYSTEM-DESIGN.md` parse reconstructs byte-for-byte.
- `explain-seed`: every package has a seed decision; rendered seeds carry headings 1-14.
- `grill-me-for-rfc`: seed `source_spec.sha256` matches the manifest source hash.
- `smooth-sequences` waits on grill; `graphify-rfc` waits on smooth; `boundify-graph` waits on graphify; `split-to-tickets` waits on boundify.
- `BLOCKED` row names command, code, file, cause, fix and rerun.
- Allocate finalize is fresh-workspace only (`G2.4`). On a populated live workspace the gate is READY and publish names `G2.4` with its fix; the readiness sandbox proves finalize and seed rendering.

## Failure

| Code | Fix |
|---|---|
| `REQUEST_MISSING` | author `workspacify/expand/REQUEST.json` |
| `REQUEST_INVALID` | remove the field or extend the schema |
| `REQUEST_ID_REUSED` | use a new `request_id` for different content |
| `ANCHOR_NOT_FOUND` | use an existing heading path |
| `ANCHOR_AMBIGUOUS` | rename to a unique heading path |
| `SECTION_HASH_MISMATCH` | set `expected_section_sha256` to the current body hash |
| `PACKAGE_REFERENCE_INVALID` | rename or add the missing package |
| `NON_ADDITIVE_CHANGE` | declare a create-only addition |
| `DRIFT_REFUSED` | repair the manifest self-hash or chain first |
| `WORKSPACE_LOCKED` | inspect the holder; never delete the lock blindly |
| `ID_CAPACITY_EXCEEDED` | schema update required |
| `READINESS_BLOCKED` | follow the row's file, cause, fix, rerun |

## Law

Invoke `rust-interface-law` when added or edited paths are `crates/**` interface units. Run `applies`; exit 0 -> `resolve`/`context`; exit 3 -> skip. Record the result; never write attestation.

## Non-goals

- Rewriting live package directories. Allocate owns materialization.
- Impersonating `/grill-me-for-rfc` or `/smooth-sequences` decisions.
- Renaming, moving or deleting an existing package, boundary, edge or seed section.
- Editing a heading line.
