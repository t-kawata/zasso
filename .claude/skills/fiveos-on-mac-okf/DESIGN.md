# fiveos-on-mac-okf Design

## Source

One English Markdown source: the FiveOS operating guide for a single Apple
Silicon Mac Studio that hosts five development targets. The build is
deterministic: the lock, the bundle, and the distribution are functions of the
source bytes, the canonical engine, and the explicit build date. The build input
is copied byte for byte into `PRE-OKF-ORIGINAL.md`; the path-alias map records
the repository-relative location.

## Bundle

- One concept per level-2 section plus one preamble concept.
- Concept identity is the bundle-relative path without `.md`.
- Body Markdown is the graph. The source has no cross-section Markdown links,
  so navigation is carried by directory indexes, sibling frontier,
  `x-requires`, and the search index. No synthetic edges are added to source
  pages.
- Every non-preamble source concept declares its predecessor in `x-requires`,
  so the required closure of the final concept is transitive rather than flat.
- Every concept carries a source object, a line span, and a body hash.
- The build selected four execution assets by specification reference:
  two operator scripts, the traceability document, and the test runner. Each
  asset is one concept under `pages/assets/` with the exact text, the asset
  hash, the line span, and a Markdown link plus `x-requires` to its governing
  section. The asset roots are shipped by `install.js` from the inventory.
- Assets that the classifier refused are recorded with a stable code. The
  records explain why the English-only bundle does not ship them.

## Engine

The generated `okf-core/` is the canonical engine copied with ticket
annotations stripped. `@okforest/okf` is vendored as
`okf-core/vendor/okforest.mjs`; the distribution bundles one ESM entry with
esbuild. The installed skill needs no `node_modules`. The engine exposes
navigation, reachability, trust, freshness, sources, validation, and budgeted
context.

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
the copied tree and compares it with staging. The generated tests add asset
coverage, source re-derivation, and installed asset parity.
