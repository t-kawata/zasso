# seaorm-okf Design

## Source

One English Markdown source: the SeaORM 2.x cross-database, entity-first
guide. The build is deterministic: the lock, the bundle, and the distribution
are functions of the source bytes and this procedure. The build input is a
byte-identical repository staging of the external document; the path-alias map
records the repository-relative location.

## Bundle

- One concept per level-2 section plus one preamble concept.
- Concept identity is the bundle-relative path without `.md`.
- Body Markdown is the graph. Cross-references are external URLs and inline
  footnote references; navigation is carried by directory indexes,
  `x-requires`, and the frontier. No synthetic edges are added.
- Every non-preamble concept declares its predecessor in `x-requires`, so the
  required closure is transitive rather than a flat node.
- Every concept carries a source object, a line span, and a body hash.
- The source set carries no execution assets. The asset ledgers record zero
  roots, zero files, and zero asset concepts.

## Engine

The generated `okf-core/` is the canonical engine copied with ticket
annotations stripped. The distribution bundles one ESM entry with esbuild; the
installed skill needs no `node_modules`. The engine reads the bundle through
`@okforest/okf` and exposes navigation, reachability, trust, freshness,
sources, validation, and budgeted context.

## Traversal

A page read returns one Traversal Envelope with Page, Coverage, Frontier, and
Decision blocks. `coverage.missing` is the only definition of insufficiency.
A required closure is complete or `BUDGET_EXCEEDED`; the CLI never truncates.

## Verification

The canonical verifier runs in dev and installed modes. Dev re-reads the
source, checks the manifest hash, the pre-OKF original, the lock, coverage,
provenance, citation, graph, freshness, conformance, lint, profile, trust,
sources, context, navigation, determinism, distribution, performance, and the
traversal envelope. Installed mode re-runs the runtime and installer checks on
the copied tree and compares it with staging.
