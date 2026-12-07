# FiveOS Operation Revision 001

This revision records the operational contract for a five-target Apple Silicon development environment. It defines prerequisites, consent boundaries, recovery procedures, and verification predicates. It replaces earlier statements that conflict with these claims.

## Human Language Contract

Human-facing gate cards, manual intervention prompts, reinstrutions, and final readiness reports render in Japanese. Machine logs, structured JSON keys, exit codes, and error identifiers remain English. The runtime selects Japanese by default and allows an English fixture mode only for automated tests. A missing Japanese entry is a localization defect, not a fallback to English.

## Fusion License and First Launch

Fusion requires a vendor account, a first launch, and license acceptance before any virtual machine operation. The skill cannot accept a license on the human's behalf. The readiness predicate requires the application bundle, a readable version, and a successful `vmrun` query. A blocked first launch is resolved by the human through the system privacy and security settings; Gatekeeper is never disabled globally.

## Encryption Keychain Consent

Fusion stores an encrypted virtual machine password in the login Keychain. The service attribute is the canonical virtual machine path; the label is the vendor's generic encryption label. The skill resolves the item by service first and falls back to label plus account. Reading the item may trigger a system consent dialog. The first read must present a human gate that instructs the human to choose Always Allow. The read is bounded by a configurable timeout, never prints the value, uses a mode-0600 temporary file, and removes the file on every exit path. A denied or timed-out read is a consent gate, not an unclassified blocker.

## Headless Virtual Machine and GUI Console

A virtual machine started without a graphical console cannot be attached to the graphical application after the fact. The library may show the machine with zero processor and zero memory, and double-click may do nothing. A console-required step must start the machine with a graphical console. When the machine is already running headless, the recovery is a state-preserving suspend followed by opening the machine path in the graphical application and polling until the machine is running again. A hard power-off is never the recovery. When a graphical console cannot be obtained, the documented image fallback is offered instead.

## Installer Remaster Prerequisite

An unattended Linux installation requires an installer image whose boot catalog is preserved and whose answer seed is embedded. The remaster tool is a hard prerequisite, not an optional warning. When the tool is absent, the stage installs it through the host package manager or presents a Japanese consent gate; it never continues with an unmodified image and waits for an interactive confirmation. A failed remaster blocks the stage. If the installer still prompts, a console gate presents the exact confirmation step and the SSH reachability predicate decides completion. A silent multi-minute wait for an installer window is a defect.

## Bootstrap Short URL

The one-time guest bootstrap is delivered through a short URL served by a temporary private listener. The address is derived from the recorded private interface address and the recorded listener port, never from a hardcoded default or a stale console transcript. The short document contains the payload base, the expected payload hash, the host subnet, the public key, the static guest address, the prefix length, the gateway, and the payload base URL. A missing address or port is an explicit repair condition. The listener binds only to the private interface and never to a public address.

## SSH Host Key Trust

The guest bootstrap installs an SSH server and two managed accounts. The first managed connection may occur before any host key is recorded. The marker predicate performs a bounded trust-on-first-use step for the guest address when the failure indicates an unknown host key, then retries once. Strict host key checking remains enabled. A host key failure is an infrastructure repair condition and does not consume a human retry.

## Private Network Address Model

The environment records one canonical network model: interface name, private subnet, host address, gateway, Windows guest address, and Ubuntu guest address. The model is validated before any listener, route, or static address is used. Interface names are discovered, not assumed; the platform may present a bridge interface rather than a named virtual network interface. Hardcoded subnets are forbidden. A missing or invalid model is a repair condition with a Japanese gate.

## Long-Running Stages

A provisioning stage may exceed a single agent step. The stage runner accepts a step budget and writes an atomic progress record containing stage, step, elapsed seconds, last line, and update time. Budget exhaustion returns a wait action with the progress record. The agent resumes the same stage on the next step. A silent multi-minute block is a defect.

## Mutable Build Output

The probe build directory is derived output. Its object files carry content-hash names and change on every rebuild. The asset manifest records the build root as mutable. Verification ignores files under mutable roots, ignores missing mutable files, and still enforces size, hash, and mode for every immutable entry. A rebuild must not fail the boot gate.

## Evidence and Diagnostics

Download commands suppress progress output and preserve error text. The temporary payload listener writes an access log with request lines and mode 0600. A blocker records the full log path and a bounded, filtered evidence excerpt; progress bars never occupy the excerpt. Diagnostics report host key presence, keychain readability as a boolean, listener state, console attachment, network validity, pending gate, and progress. Diagnostics never print secret values.

## Recovery Matrix

| Condition | Recovery |
|---|---|
| Unknown SSH host key | Bounded trust-on-first-use, retry once, strict checking stays enabled |
| Keychain consent missing | Japanese consent gate, bounded read, resume after Always Allow |
| Headless console required | Suspend, open machine in graphical application, poll running state |
| Graphical console unavailable | Documented image fallback |
| Stale bootstrap address | Recompute from recorded network and listener state |
| Mutable build output extra | Ignore under mutable root |
| Long stage budget exhausted | Wait action with progress record, resume next step |
| Infrastructure predicate failure | Repair action, human attempt counter unchanged |

## Verification Predicates

The asset verifier passes after a probe rebuild. Every gate identifier has Japanese copy and renders without English headings. The bootstrap card contains a live private short URL and no placeholder. The host key predicate passes with an initially empty known-hosts file. The keychain predicate returns readable, denied, or pending without printing the value. The stage runner returns a wait action with progress when the budget expires. The human language predicate rejects English card headings. The graph requires every claim in this revision to remain reachable from the index.
