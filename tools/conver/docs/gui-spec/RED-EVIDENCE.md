# Red Evidence

The validators were run against a mutated copy of this specification with an
external ticket ID appended (Part 14.2 work-package steps govern; no ticket
reference is normative). The failure is semantic, not a crash: the copy otherwise
satisfies coverage, consistency, decisions and links.

## Command

```bash
node scripts/gui-spec/run-all.mjs \
  --doc=/tmp/spec-mutated.md \
  --decisions=docs/gui-spec/DECISION-MATRIX.json \
  --rules=docs/gui-spec/RULE-REGISTRY.json \
  --banned=docs/gui-spec/BANNED-PATTERNS.json \
  --report=/tmp/red-report.md
```

Exit code: `1`.

| Gate | Exit | Findings |
|---|---:|---:|
| coverage | 0 | 0 |
| consistency | 0 | 0 |
| closure | 1 | 1 |
| decisions | 0 | 0 |
| links | 0 | 0 |

## Representative finding

```text
SPEC_CLOSURE_TICKET_FOUND PX-999 (mutated copy, appended line): expected="no external ticket reference" actual="PX-999"
```

Every finding carries a code, an asset, the expected condition, the actual
condition, a line where available, and a remediation. The mutated-copy run is the
proof that the closure gate is red for a semantic reason.

## Green command

```bash
node scripts/gui-spec/run-all.mjs --doc docs/ai_gui_en_exact.md
node --test tests/gui-spec/spec-verification.test.mjs
```

The current document exits zero on all five gates, and the negative-fixture suite
proves that each dangerous mutation produces its named finding.
