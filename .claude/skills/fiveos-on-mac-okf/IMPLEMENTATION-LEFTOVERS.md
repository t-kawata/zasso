# Implementation Leftovers

## Incomplete implementations

None. The shipped tree contains no placeholder body, no empty function, no
commented-out implementation, no mock object, and no suppression attribute.

## Deliberate scope limits

These are design boundaries, not unfinished work.

1. Retrieval, not proof. The skill reports what the guide says, with hashes,
   spans, and trust metadata. It does not certify that a live environment
   passes its gates.
2. Description shape. A section that does not open with a paragraph uses its
   heading as the description. Inventing prose would break the no-synthesized
   claims rule.
3. Source-body graph edges. The guide has no cross-section Markdown links, so
   source-page navigation uses directory indexes, sibling frontier,
   `x-requires`, and search. Asset pages do link to their governing section.
4. Asset exclusions. The classifier refuses non-English and secret-bearing
   candidates; each refusal is recorded in `source/asset-discovery.json` and
   the input ledger. The bundle ships only the accepted asset set.
5. Host-relative paths. The installed skill carries no absolute build path;
   the path-alias map stays beside the skill, never inside it.
6. Build tooling is not shipped. Regenerating the bundle requires the build
   procedure and the canonical verifier on the host; the installed skill only
   reads, validates, and rebuilds its indexes.
