# Implementation leftovers

These are deliberate limits, not unfinished work.

- GUI-only gates (macOS TCC, system-extension approval, Gatekeeper, Local
  Network, Windows OOBE) cannot be completed by a non-interactive process. The
  skill prepares the pane, explains the action in English, and verifies the
  result. It never edits the TCC database, disables SIP, or bypasses UAC.
- A host reboot gate ends the current turn. The session is persisted under
  `~/.fiveos/agent/`; a later invocation verifies the pending gate before any
  mutation and resumes.
- Broadcom portal download and Windows licensing remain external account work.
- The 223 MB snapshot is derived and gitignored. `scripts/sync-assets.mjs`
  regenerates it; `fiveos.manifest.json` is the tracked integrity record.
- A thin slash-command wrapper is not added. The skill is addressable as
  `/fiveos-on-mac` and auto-invocable by its description. A wrapper would add a
  second routing source without adding behavior.
- P2 items are separate tickets: unattended Windows installation, a `vmrun`
  guest-operation evaluation for the Windows bootstrap, and MDM/PPPC TCC
  guidance.
