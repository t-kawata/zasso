---
type: "Page"
title: "5. Control plane and agent execution"
description: "Distributed control uses fiveos operation, administrator SSH, and target-native OOB command paths."
sources: 
  - resource: "sources/pre-okf-original.md"
    id: "pre-okf-original-7"
    title: "5. Control plane and agent execution"
  - resource: "sources/evolve-natenv-with-5os.md"
    id: "revision-5-control-plane-and-agent-execution"
    title: "EVOLVE-NATENV-WITH-5OS"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "9f16d06d3f5bf7c902dcd57e41cc4907acd878bed39cdcbcadbae4c77e824c7c"
x-requires: [pages/pre-okf-original/4-workspaces-inputs-phase-model]
x-source-alias: "sources/pre-okf-original.md"
x-source-span: "96-123"
x-topic: "pre-okf-original"
---
## 5. Control plane and agent execution

### Distributed FiveOS mode (primary)

Distributed control uses fiveos operation, administrator SSH, and target-native OOB command paths.

- fiveos operation drives the five targets and the WAN VM.
- Administrator SSH reaches the WAN VM and every target on 192.168.83.0/24.
- The Windows target accepts PowerShell Direct or WinRM for OOB commands.
- macOS guests use the Tart guest agent; the macOS host uses local execution.
- natenv orchestrates modes, state, gates, and build and test runs; natenv-okf supplies the knowledge pages.
- OOB control is independent of experimental WAN availability.

### Single-PC mode (secondary, retained)

The material below is retained only for the single-PC laboratory and is not used in distributed FiveOS mode.

Windows OOB: PowerShell Direct, host-to-guest, no guest IP network requirement. Mac OOB: Tart Guest Agent `exec`, command I/O and exit status over VM communication, not experimental IP. Ubuntu management: host SSH over underlay or hypervisor console; Docker CLI inside infrastructure. Linux namespace management: host `ip netns exec` plus ordinary process control.

Management invariants: experimental cut cannot remove execution/log retrieval; guest OS must remain responsive; final recovery may stop/start VM from host. OOB transport outage and application dataplane failure are distinct. Never rely solely on SSH through a NAT-under-test.

Common runner:
```sh
cp inventory.example.json inventory.json
# Resolve actual VM names, SSH target and credential path.
python3 agent-run.py --node infra --script jobs/infra-state.sh --timeout 180
python3 agent-run.py --node mac-b --script jobs/mac-state.sh --timeout 120
```
Windows host:
```powershell
python agent-run.py --node win-b --script jobs/windows-state.ps1 --timeout 120
```
Runner writes artifacts/agent/<run-id>/{script.txt,stdout.bin,stderr.bin,result.json}; secrets must not appear in job source. Command execution may succeed while a nested native executable fails: PowerShell jobs must check `$LASTEXITCODE` and throw/exit explicitly.

Runner timeout kills local transport, not guaranteed remote children. Long-lived SUTs: guest-managed process/service with PID, start time, executable identity, ready event, stop command. On timeout collect OOB, terminate guest process tree, preserve output, then reset only affected fixture.

Windows credential enrollment once:
```powershell
New-Item -ItemType Directory -Force C:\WanSecrets | Out-Null
Get-Credential | Export-Clixml C:\WanSecrets\guest.xml
```
DPAPI CLIXML bound to creating host/user; restrict ACL; do not commit or transfer as portable credentials. Unattended controller uses same authorized principal. Mac guest `sudo -n` requires prepared limited privileges; interactive password prompts inside jobs are failures, not acceptable waiting states.

[^pre-okf-original-7]

[^pre-okf-original-7]: 5. Control plane and agent execution — sources/pre-okf-original.md, lines 96-123.
