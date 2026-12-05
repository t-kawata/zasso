---
type: "Reference"
title: "EXEC_ASSETS/evidence/schema.json"
description: "Run/assertion/artifact schema."
sources: 
  - resource: "EXEC_ASSETS/evidence/schema.json"
    id: "exec-asset-evidence-schema-json"
    title: "EXEC_ASSETS/evidence/schema.json"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/evidence/schema.json"
x-asset-sha256: "5fe5081a505806f3131c9acf2e9141cd9e8f6ffdf52fe1946ec7ec8a636f1e4d"
x-content-sha256: "8ff65ed9c3091dfb82e30f10b7b8f22d4b55b687f9e22cbea87885e95851f215"
x-requires: [pages/fiveos/evidence-schema]
x-source-span: "1-49"
x-topic: "exec-assets"
---
## EXEC_ASSETS/evidence/schema.json

Run/assertion/artifact schema.

- role: Reference
- governing concept: pages/fiveos/evidence-schema
- asset hash: `5fe5081a505806f3131c9acf2e9141cd9e8f6ffdf52fe1946ec7ec8a636f1e4d`
- source span: lines 1-49

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "natenv five-target evidence",
  "type": "object",
  "required": ["run_id", "scenario", "targets", "status", "assertions"],
  "properties": {
    "run_id": {"type": "string"},
    "scenario": {"type": "string"},
    "seed": {"type": ["integer", "null"]},
    "targets": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "rust_triple", "pjsip_triple", "emulation"],
        "properties": {
          "id": {"type": "string"},
          "rust_triple": {"type": "string"},
          "pjsip_triple": {"type": "string"},
          "emulation": {"type": "string"},
          "source_address": {"type": ["string", "null"]}
        }
      }
    },
    "topology": {"type": "string"},
    "nat_profile_id": {"type": "string"},
    "qualification_hash": {"type": ["string", "null"]},
    "link_profile": {"type": ["string", "null"]},
    "expected_path": {"type": ["string", "null"]},
    "observed_path": {"type": ["string", "null"]},
    "assertions": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["name", "status", "expected", "observed"],
        "properties": {
          "name": {"type": "string"},
          "status": {"enum": ["PASS", "FAIL", "NOT_RUN"]},
          "expected": {},
          "observed": {},
          "threshold": {},
          "evidence": {"type": ["string", "null"]}
        }
      }
    },
    "artifacts": {"type": "array", "items": {"type": "string"}},
    "status": {"enum": ["PASS", "FAIL", "NOT_RUN"]},
    "exit_code": {"type": "integer"}
  }
}
```

[^exec-asset-evidence-schema-json]

[^exec-asset-evidence-schema-json]: EXEC_ASSETS/evidence/schema.json — lines 1-49.
