---
type: "Page"
title: "25. Fault injection, timeouts, recovery"
description: "Distributed fault injection cuts one namespace router, blocks UDP selectively, and preserves OOB control."
sources: 
  - resource: "sources/pre-okf-original.md"
    id: "pre-okf-original-27"
    title: "25. Fault injection, timeouts, recovery"
  - resource: "sources/evolve-natenv-with-5os.md"
    id: "revision-25-fault-injection-timeouts-recovery"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "adfc0931f8536a55d10bdca3829de643a36db692226c209acbc5e118bb2887a0"
x-requires: [pages/pre-okf-original/24-nat-qualification-and-finite-fixtures]
x-source-alias: "sources/pre-okf-original.md"
x-source-span: "680-699"
x-topic: "pre-okf-original"
---
## 25. Fault injection, timeouts, recovery

### Distributed FiveOS mode (primary)

Distributed fault injection cuts one namespace router, blocks UDP selectively, and preserves OOB control.

- Cut one WAN VM namespace router and verify only that client fails.
- Block UDP selectively and verify TCP control remains.
- Keep OOB 192.168.83.0/24 reachable throughout.
- Recover each client independently; Windows aliases .10 and .12 recover separately.
- Assets: EXEC_ASSETS/tests/fault.sh.

### Single-PC mode (secondary, retained)

The material below is retained only for the single-PC laboratory and is not used in distributed FiveOS mode.

```sh
./lab exec ra /lab/link.sh wan delay 100ms 20ms loss 2% rate 5mbit limit 1000
./lab exec ra /lab/link.sh lan delay 60ms 10ms loss 1%
./lab exec ra /lab/link.sh wan clear
./lab exec ra /lab/link.sh lan clear
```
wan egress=outbound; lan egress=inbound toward endpoints. Multi-stage delays add. netem seed optional only when actual kernel/tc supports it; unsupported seed reported, not silently removed. CPU/offload/timer/queue behavior affects distributions. Receiver-ingress/IFB may be required for rigorous TCP benchmarking; router-egress fixture is functional impairment, not universal throughput fidelity.

UDP expiration overlay:
```sh
docker compose -f compose.json -f compose.timeout.json up -d --force-recreate ra
```
Stop SUT/capture as needed, verify kernel values, clear old flows; preserve same project/base. Recreated network owner/attached namespace requires dependent namespace consumers restart. Current WireGuard ingress separate from ra but check routes/listeners after recreation.

`conntrack -F` changes state, not necessarily mapped port. To test actual rebinding change explicit SNAT allocation or endpoint source port, verify tuple changed, then measure product recovery. Keepalive and timeout case expectations fixed before run.

Fault cleanup serial and exception-safe. After interrupted mutation: preserve state, restore policy/qdisc, clear only intended fixtures/state or recreate deployment; rerun baseline. No assumption that panic left normal profile.

[^pre-okf-original-27]

[^pre-okf-original-27]: 25. Fault injection, timeouts, recovery — sources/pre-okf-original.md, lines 680-699.
