---
type: "Page"
title: "Media oracle"
description: "Deterministic WAV/PCM injection, decoded WAV/PCM capture, correlation, and RTP/RTCP analysis replace human listening as the media quality oracle."
sources: 
  - resource: "sources/fiveos.md"
    id: "fiveos-media-oracle"
    title: "Media oracle"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "5d15228e85ac20df59966fad50faf8618e68898b39ba348e207897b62c1e0c9a"
x-requires: [pages/fiveos/client-routes-and-aliases]
x-source-alias: "sources/fiveos.md"
x-source-span: "1000-1020"
x-topic: "fiveos"
---
## Media oracle

Deterministic WAV/PCM injection, decoded WAV/PCM capture, correlation, and RTP/RTCP analysis replace human listening as the media quality oracle.

### 12.2 VoIP acceptance

| Id | Scenario | Expected |
|---|---|---|
| SIP-01 | register | 200/registration state; expiry; source tuple. |
| SIP-02 | call/answer/hangup | correct dialog; SDP; codec; ptime. |
| SIP-03 | bidirectional RTP | >=20 s each direction; zero corruption. |
| SIP-04 | WAV identity | reference TX vs decoded RX; correlation >=0.9 after codec/lag alignment. |
| SIP-05 | loss/jitter | nominal RTP loss <=0.1%; impairment budget from profile. |
| SIP-06 | one-way detection | direction-specific RTP/PCM evidence. |
| SIP-07 | TURN | relay allocation and media through coturn. |
| SIP-08 | PBX interop | Asterisk registration/call. |
| SIP-09 | DTMF/hold/transfer | supported features; unsupported declared out. |
| SIP-10 | TLS/SRTP | per declared feature; encrypted capture labeled. |
| SIP-11 | cut/restore | call failure and recovery classified. |
| SIP-12 | emulated targets | Windows AMD64/Ubuntu AMD64 labeled; no native-performance claim. |

