# PX-492 Red Evidence

The validators were run against the byte-preserved baseline before the normative
revision. The failure is semantic, not a crash: the baseline has no Parts 0-10,
no decision register, no rule registry references, no preservation targets and no
operation or event matrices.

## Command

```bash
node scripts/gui-spec/run-all.mjs \
  --doc=docs/gui-spec/BASELINE-ai_gui_en_exact.md \
  --baseline=docs/gui-spec/BASELINE-ai_gui_en_exact.md \
  --inventory=docs/gui-spec/ORIGINAL-INVENTORY.json \
  --manifest=docs/gui-spec/PRESERVATION-MANIFEST.json \
  --decisions=docs/gui-spec/DECISION-MATRIX.json \
  --rules=docs/gui-spec/RULE-REGISTRY.json \
  --banned=docs/gui-spec/BANNED-PATTERNS.json \
  --report=/tmp/px492-red-report.md
```

Exit code: `1`.

| Gate | Exit | Findings |
|---|---:|---:|
| coverage | 1 | 161 |
| consistency | 1 | 19 |
| preservation | 1 | 150 |
| decisions | 1 | 172 |
| links | 1 | 104 |

## Representative findings

```text
SPEC_SECTION_MISSING Part 0 — Scope, Business Strategy, and Normative Language
SPEC_SECTION_MISSING Part 1 — Deployment Topology and In-Process Composition
SPEC_SECTION_MISSING Part 2 — Single RDB and LadyBugDB Database Set
SPEC_REQUIRED_PATTERN_MISSING in-process
SPEC_REQUIRED_PATTERN_MISSING single RDB
SPEC_REQUIRED_PATTERN_MISSING LadyBugDB
SPEC_DECISION_MISSING D1
SPEC_RULE_MISSING SRV-001
SPEC_PRESERVATION_ASSET_MISSING H-001
SPEC_MATRIX_ROW_MISSING operation:loom
```

Every finding carries a code, an asset, the expected condition, the actual
condition, a line where available, and a remediation. The baseline run is the
proof that the gates are red before the revision.

## Green command

```bash
node scripts/gui-spec/run-all.mjs --doc docs/ai_gui_en_exact.md
node --test tests/gui-spec/spec-verification.test.mjs
```

The revised document exits zero on all five gates, and the negative-fixture suite
proves that each dangerous mutation produces its named finding.
