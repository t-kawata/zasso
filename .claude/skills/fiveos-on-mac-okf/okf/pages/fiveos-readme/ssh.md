---
type: "Page"
title: "SSH"
description: "All four aliases are real SSH destinations defined in one managed file."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-14"
    title: "SSH"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "27855d77a17496ab213f71cd355d8718248bc457cf727a8b37b0e36e7b094d96"
x-requires: [pages/fiveos-readme/logs-and-diagnostics]
x-source-span: "283-335"
x-topic: "fiveos-readme"
---
## SSH

All four aliases are real SSH destinations defined in one managed file.

```sh
ssh fiveos-win-arm64       # PowerShell 7 ARM64
ssh fiveos-win-amd64       # PowerShell 7 AMD64 under x64 translation
ssh fiveos-ubuntu-arm64    # Bash ARM64
ssh fiveos-ubuntu-amd64    # Bash AMD64 in persistent container (ProxyJump)
```

Config: `~/.fiveos/ssh/config`, included by one line in `~/.ssh/config`.
Strict host keys. IdentitiesOnly. No global bypass. Aliases are real SSH
destinations, not shell functions. On this Mac the private path is Fusion NAT
(`bridge101`), not vmnet1; Windows is 192.168.83.10 and Ubuntu is
192.168.83.11 after their one-time bootstrap. `scp`/`sftp` are implemented
through each alias and were exercised during provisioning; all four aliases
execute commands on the real guests.

Examples:

```sh
ssh fiveos-win-arm64 'node -p process.arch'
ssh fiveos-win-amd64 'node -p process.arch'
ssh fiveos-ubuntu-arm64 'dpkg --print-architecture'
ssh fiveos-ubuntu-amd64 'dpkg --print-architecture'
ssh fiveos-ubuntu-amd64 'exit 7'; echo $?
scp file fiveos-ubuntu-arm64:/home/fiveos/
```

### Fusion library

Both guests are real Fusion VMs. The Ubuntu VM is created headlessly by
`vmcli` under `~/FiveOS-VMs`, so Fusion's library does not list it until it is
registered. VMware offers no CLI registration. Once, in Fusion: **File → Open**
→ `~/FiveOS-VMs/FiveOS-Ubuntu-2604-ARM64.vmx` (or drag it onto the library).
This affects the library display only, never SSH or the running VM.

Windows administrative work:

```powershell
fiveos-admin -- whoami /user
fiveos-admin -- winget install --id <Package.Id> -e
```

Windows audio work runs in the interactive session:

```powershell
fiveos-audio -- C:\fiveos\bin\fiveos-audio-probe-arm64.exe capture --seconds 2 --json
```

SSH processes are session 0 and have no audio endpoint. The launcher is
mandatory and its semantics are documented, not hidden.
