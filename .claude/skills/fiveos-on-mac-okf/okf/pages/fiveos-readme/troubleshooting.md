---
type: "Page"
title: "Troubleshooting"
description: "Start with the gate result and the log, then change one thing at a time."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-24"
    title: "Troubleshooting"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "5067e9700dcf04976e78531827e8748485e71eff3a3891976edec562f3e36434"
x-requires: [pages/fiveos-readme/native-build-prerequisites-optional]
x-source-span: "603-619"
x-topic: "fiveos-readme"
---
## Troubleshooting

Start with the gate result and the log, then change one thing at a time.

| Symptom | Action |
|---|---|
| A Keychain dialog appears when a VM powers on | Choose “Always Allow”; Fusion stores the VM encryption password in the login Keychain. |
| Fusion's library does not list the Ubuntu VM | Use File → Open on the `.vmx` once; this affects display only. |
| `5os-up.sh` exits 3 with an M-ID | Perform that manual step. Denial is blocked, not pending. |
| Exit 7 | Another lifecycle operation holds `~/.fiveos/run/lifecycle.lock`; wait for it. A stale lock is reclaimed automatically. |
| Exit 6, or `--check` says NOT READY | Run `--check --json`, read the failing gate in `~/.fiveos/state/readiness.json`, then inspect `~/.fiveos/logs/`. |
| SSH to a guest fails | Confirm the VM is running and the address is correct. Grant macOS Local Network permission (M17) if prompted. Test port 22; Windows blocks ping. |
| Ubuntu or container `sudo` fails | Confirm the alias and that `fiveos` exists. The bootstrap installs passwordless sudo. |
| A Windows command is not elevated | Use `fiveos-admin -- <command>`, not a bare command. SSH sessions carry a filtered token. |
| Audio captures silence | Confirm `wav/sample.wav` exists, run `./5os-audio-test.sh`, confirm each VM's Sound Card input is BlackHole (M15), and check the TCC/privacy grants (M06, M07, M12). |
| Provisioning was interrupted | Rerun the same command; it resumes at the first incomplete stage or manual step. |
| You need a clean state | Do not delete blindly; follow “Removal and reset” and keep a backup. |
