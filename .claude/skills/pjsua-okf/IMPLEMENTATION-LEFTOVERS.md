# Implementation Leftovers

## Incomplete implementations

None. The shipped tree contains no placeholder body, no empty function, no
commented-out implementation, no mock object, and no suppression attribute.

## Deliberate scope limits

These are design boundaries, not unfinished work.

1. Retrieval, not proof. The skill reports what the guide says, with hashes,
   spans, and trust metadata. It does not certify that sample code compiles.
2. Description fallback. Sections that open with a table, a fenced block, or a
   list and have no paragraph use the heading as their description. Inventing
   prose would break the "no synthesized claims" rule.
3. Source-body graph edges. The guide has no cross-section Markdown links
   outside fenced code, so navigation uses directory indexes, sibling
   frontier, `x-requires`, and search.
4. Footnote references. The guide cites numbered external references inline;
   those labels are not definitions and are not reproduced. Each concept
   carries one resolved source footnote with its line span.
5. No execution assets. The build input is a single guide; code samples live
   inside concept bodies. The asset ledgers are zero-count by design.
6. Build tooling is not shipped. Regenerating the bundle requires the build
   procedure and the canonical verifier on the host; the installed skill only
   reads, validates, and rebuilds its indexes.
