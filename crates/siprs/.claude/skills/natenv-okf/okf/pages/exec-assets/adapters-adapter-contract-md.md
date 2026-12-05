---
type: "Reference"
title: "EXEC_ASSETS/adapters/adapter-contract.md"
description: "Generic product adapter fields and lifecycle."
sources: 
  - resource: "EXEC_ASSETS/adapters/adapter-contract.md"
    id: "exec-asset-adapters-adapter-contract-md"
    title: "EXEC_ASSETS/adapters/adapter-contract.md"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-path: "EXEC_ASSETS/adapters/adapter-contract.md"
x-asset-sha256: "5e1dc7c1026df803fc3423a27929a816e2bc8acdd7cdab929f85a4e5972febf6"
x-content-sha256: "280032027d4050b8051d59f55556ad9b01b5b246ae66674c5e9c6c4f9e702137"
x-requires: [pages/fiveos/cross-os-acceptance]
x-source-span: "1-45"
x-topic: "exec-assets"
---
## EXEC_ASSETS/adapters/adapter-contract.md

Generic product adapter fields and lifecycle.

- role: Reference
- governing concept: pages/fiveos/cross-os-acceptance
- asset hash: `5e1dc7c1026df803fc3423a27929a816e2bc8acdd7cdab929f85a4e5972febf6`
- source span: lines 1-45

```markdown
# Product adapter contract

A product adapter exposes one native client or P2P node to the laboratory.
The adapter is a control surface, not a substitute for the product.

## Required configuration

- Node identity and state directory.
- Bind address or interface for the experimental underlay.
- Server, bootstrap, and relay endpoints.
- No-public-fallback policy switch.
- Deterministic stimulus source and event sink.
- Finite shutdown and restart commands.

## Required commands

| Command | Meaning |
|---|---|
| `prepare` | Validate configuration and create the state directory. |
| `start` | Start the node; print a readiness line within the deadline. |
| `stop` | Graceful stop; report exit status. |
| `kill` | Forced termination after the graceful deadline. |
| `device-id` | Print the stable logical identity. |
| `send` | Drive one request to a peer; report status and body hash. |
| `event` | Flush structured events. |
| `collect` | Write logs, captures, and product state to the evidence directory. |

## Events

Each event carries `schema_version`, `run_id`, `node`, `monotonic_ns`,
`wall_time`, `event`, `operation_id`, peer/session/call id, local and remote
tuples, outcome, and error category. An unknown required schema is a parser
failure, never an empty success.

## Lifecycle

Record PID, start time, executable identity, stdout/stderr, readiness deadline,
operation deadline, graceful stop deadline, forced termination, and cleanup
evidence. Terminate guest children; do not stop only the local transport.

## Media

The adapter MUST expose a deterministic PCM/WAV source and a decoded PCM/WAV
sink when media is in scope. The media oracle compares reference and received
waveforms; it does not infer quality from RTT or jitter.
```

[^exec-asset-adapters-adapter-contract-md]

[^exec-asset-adapters-adapter-contract-md]: EXEC_ASSETS/adapters/adapter-contract.md — lines 1-45.
