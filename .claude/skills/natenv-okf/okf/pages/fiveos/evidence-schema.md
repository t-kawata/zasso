---
type: "Page"
title: "Evidence schema"
description: "Every run records target, NAT profile, artifacts, hashes, and status in one evidence schema."
sources: 
  - resource: "sources/fiveos.md"
    id: "fiveos-evidence-schema"
    title: "Evidence schema"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "2aa643e4c39a990253878bda0da6b631f13012f83a7da14d5cab086a3e30d4b9"
x-requires: [pages/fiveos/cross-os-acceptance]
x-source-alias: "sources/fiveos.md"
x-source-span: "1136-1147"
x-topic: "fiveos"
---
## Evidence schema

Every run records target, NAT profile, artifacts, hashes, and status in one evidence schema.

### 12.4 Evidence schema

- Run fields: `run_id`, scenario, seed, target ids, rust triple, pjsip triple, emulation label, host/guest OS, image ids, source SHAs, lock hash, topology, `nat_profile_id`, qualification hash, link profile, resources, expected/observed path, setup/media start, RTT percentiles, loss/jitter definitions, decoded hash, correlation, lag, drift, gaps, clipping, bytes direct/relay, reconnect, resource deltas, assertions, status, exit code.
- Artifacts: app events, agent results, pcap per node/router/observer, nftables/conntrack/route state, RTP/RTCP statistics, WAV/PCM originals and hashes, build records, install logs.
- Every artifact path is per-service; capture ring suffix is read, not assumed.
- Missing evidence is `NOT_RUN`; it is never a silent pass.
- Thresholds are version-controlled before the run; nominal values are engineering policy, not external standards.

