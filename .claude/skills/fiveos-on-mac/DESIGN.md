# fiveos-on-mac — design

## Three planes

| Plane | Owner | Purpose |
|---|---|---|
| Knowledge | `fiveos-on-mac-okf` | Every fact: stages, gates, flags, ports, aliases, troubleshooting |
| Execution | `fiveos/` snapshot | Scripts, payload, probes, WAV, local key pair |
| Control | `SKILL.md` + `scripts/` | Mode routing, host gate, Human Gate Protocol, verification |

The planes are deliberately separate. Duplicating guide facts in `SKILL.md`
would create a second, stale knowledge base. Reading `fiveos/*.md` for answers
would bypass the OKF graph and its citations.

## Human Gate Protocol

A gate is the only legal interruption. The session state is
`AUTO -> GATE_CARD -> VERIFY -> RESUME | REINSTRUCT`. A human `done` message
enters `VERIFY`; only a zero exit from `5os-up.sh --gate-check` enters `RESUME`.
A failed check enters `REINSTRUCT` with evidence and a corrected action.

Gate classes:

- `auto`: a safe, idempotent CLI action; the skill may run it.
- `consent`: sudo, UAC, TCC, or a license; the human approves.
- `gui`: a settings pane or a click; the skill opens the pane and explains.
- `portal`: an external account or download.
- `oobe`: an installer that requires a person.
- `reboot`: a host restart; the session is checkpointed and resumed later.
- `hardware`: a physical device or action.
- `external`: a dependency outside the local machine.

Only `auto` is executed by `--auto-step`. Every other class returns a card.

## Snapshot policy

`docs/fiveos` is copied recursively, including scripts, payload, probes, WAV,
and the local key pair. `probes/audio/target/` is marked mutable because the
audio stage may rebuild the probe there. `null` and `null.pub` are marked
sensitive and are never logged. The snapshot is gitignored; the manifest and
the sync script are tracked.

## Safety boundary

No UAC, TCC, SIP, kext, Gatekeeper, or firewall bypass. No adopted-VM deletion.
No automatic host reboot. No public SSH listener. No secret in chat or logs.
A denial is a blocker, never a pending state.
