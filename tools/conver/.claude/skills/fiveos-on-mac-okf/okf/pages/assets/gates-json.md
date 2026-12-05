---
type: "Reference"
title: "gates.json"
description: "Execution asset shipped with the FiveOS bundle: gates.json."
sources: 
  - resource: "gates.json"
    id: "exec-asset-gates-json"
    title: "gates.json"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-kind: "text"
x-asset-path: "gates.json"
x-asset-sha256: "ba5fc4a776d4f1747f93c0191c4828e9cf422fb49b329a47e4f30540a65beba2"
x-content-sha256: "8121feebd6153812bf49c7b493ed66ed1a6501b717ec4ebf011721a921cda5ab"
x-requires: [pages/fiveos-readme/files]
x-source-span: "1-378"
x-topic: "assets"
---
## gates.json

Execution asset shipped with the FiveOS bundle: gates.json.

- role: Reference
- governing concept: [Files](../fiveos-readme/files.md) (pages/fiveos-readme/files)
- asset hash: `ba5fc4a776d4f1747f93c0191c4828e9cf422fb49b329a47e4f30540a65beba2`
- source span: lines 1-378

```json
{
  "schema": "fiveos-gates/v1",
  "steps": [
    {
      "id": "M01",
      "stage": "S01",
      "class": "portal",
      "title": { "en": "Download VMware Fusion" },
      "why": { "en": "Fusion is distributed through the Broadcom portal and requires an account." },
      "actions": [
        {
          "en": "Sign in to the Broadcom portal, download VMware Fusion Pro, and save the DMG under the managed downloads directory.",
          "command": "open https://support.broadcom.com/group/ecx/downloads",
          "expected": "A VMware Fusion DMG exists in the managed downloads directory."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M01" },
      "timeout_seconds": 7200,
      "fallbacks": [],
      "safety": ["Do not use an unverified third-party mirror."]
    },
    {
      "id": "M02",
      "stage": "S01",
      "class": "consent",
      "title": { "en": "Launch Fusion and accept the license" },
      "why": { "en": "The first launch requires a human to accept the VMware license." },
      "actions": [
        {
          "en": "Open VMware Fusion, accept the license, and leave the app running once.",
          "command": "open -a 'VMware Fusion'",
          "expected": "vmrun can query the Fusion installation."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M02" },
      "timeout_seconds": 1800,
      "fallbacks": [],
      "safety": ["Do not disable Gatekeeper or SIP."]
    },
    {
      "id": "M03",
      "stage": "S01",
      "class": "auto",
      "title": { "en": "Clear the download quarantine when possible" },
      "why": { "en": "Gatekeeper may block the first launch of a downloaded application." },
      "actions": [
        {
          "en": "Remove the quarantine attribute from the installed Fusion application and open it once.",
          "command": "xattr -dr com.apple.quarantine '/Applications/VMware Fusion.app'",
          "expected": "The Fusion application launches and vmrun works."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M03" },
      "timeout_seconds": 600,
      "fallbacks": ["M02"],
      "safety": ["Do not disable Gatekeeper globally."]
    },
    {
      "id": "M04",
      "stage": "S01",
      "class": "gui",
      "title": { "en": "Allow VMware system software" },
      "why": { "en": "Fusion needs the host network extension before it can create the private NAT network." },
      "actions": [
        {
          "en": "Open System Settings and allow the VMware system software or extension when macOS asks.",
          "expected": "The private Fusion network interface is present."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M04" },
      "timeout_seconds": 900,
      "fallbacks": [],
      "safety": ["Do not lower SIP unless VMware explicitly requires a kext."]
    },
    {
      "id": "M05",
      "stage": "S01",
      "class": "reboot",
      "title": { "en": "Reduce security only if a kernel extension is required" },
      "why": { "en": "Some Fusion versions require a kext and a recovery-mode security change." },
      "actions": [
        {
          "en": "If and only if VMware documents a kext requirement, follow its recovery-mode procedure and restart.",
          "expected": "vmrun and the private network work after the restart."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M05" },
      "timeout_seconds": 1800,
      "fallbacks": [],
      "safety": ["Never change SIP or kext policy without a documented requirement.", "Never bypass TCC."]
    },
    {
      "id": "M06",
      "stage": "S13",
      "class": "gui",
      "title": { "en": "Allow Fusion to use the microphone" },
      "why": { "en": "macOS TCC must allow Fusion to read the virtual audio input." },
      "actions": [
        {
          "en": "Open Privacy and Security, Microphone, and enable VMware Fusion.",
          "expected": "A short host capture returns audio frames."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M06" },
      "timeout_seconds": 600,
      "fallbacks": ["M16"],
      "safety": ["Do not edit the TCC database."]
    },
    {
      "id": "M07",
      "stage": "S13",
      "class": "gui",
      "title": { "en": "Allow the audio probe to use the microphone" },
      "why": { "en": "The probe process also needs microphone consent on first use." },
      "actions": [
        {
          "en": "Enable the application that runs the probe in Privacy and Security, Microphone.",
          "expected": "The probe captures audio frames."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M07" },
      "timeout_seconds": 600,
      "fallbacks": ["M16"],
      "safety": ["Do not edit the TCC database."]
    },
    {
      "id": "M08",
      "stage": "S13",
      "class": "consent",
      "title": { "en": "Install the virtual audio loopback" },
      "why": { "en": "This host has no physical microphone; BlackHole provides a loopback input." },
      "actions": [
        {
          "en": "Install the BlackHole 2ch package when the host has no physical input.",
          "command": "sudo installer -pkg /path/to/BlackHole2ch.pkg -target /",
          "expected": "The CoreAudio device is present."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M08" },
      "timeout_seconds": 1200,
      "fallbacks": ["M16"],
      "safety": ["Use the vendor package and verify its origin."]
    },
    {
      "id": "M09",
      "stage": "S13",
      "class": "reboot",
      "title": { "en": "Restart macOS for the audio driver" },
      "why": { "en": "A newly installed audio driver may need one host restart." },
      "actions": [
        {
          "en": "Restart the Mac, then run the same resume command.",
          "expected": "The audio device is available after the restart."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M09" },
      "timeout_seconds": 1800,
      "fallbacks": [],
      "safety": ["Do not force a restart while provisioning is writing state."]
    },
    {
      "id": "M10",
      "stage": "S07",
      "class": "oobe",
      "title": { "en": "Install Windows 11 ARM64" },
      "why": { "en": "Windows OOBE and licensing require a human unless an existing VM is adopted." },
      "actions": [
        {
          "en": "Complete Windows setup in the VM, or adopt an existing managed Windows VM.",
          "expected": "The Windows VM is running and reachable over SSH."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M10" },
      "timeout_seconds": 7200,
      "fallbacks": [],
      "safety": ["Never delete an adopted VM.", "Do not disable UAC."]
    },
    {
      "id": "M11",
      "stage": "S09",
      "class": "consent",
      "title": { "en": "Run the one-time Windows bootstrap" },
      "why": { "en": "Windows has no SSH yet; one elevated PowerShell run installs OpenSSH, the broker, and the managed key." },
      "actions": [
        {
          "en": "Open Terminal (Admin) in the Windows VM and run the printed short URL line.",
          "command": "iwr -UseBasicParsing http://192.168.83.1:<port>/b | iex",
          "expected": "C:\\fiveos\\state\\bootstrap.json exists and both SSH users authenticate."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M11" },
      "timeout_seconds": 1800,
      "fallbacks": ["M11-ISO"],
      "safety": ["Do not disable UAC.", "Do not disable the firewall globally."]
    },
    {
      "id": "M12",
      "stage": "S09",
      "class": "auto",
      "title": { "en": "Windows microphone privacy" },
      "why": { "en": "The bootstrap applies the per-app microphone privacy setting." },
      "actions": [
        {
          "en": "The bootstrap writes the ConsentStore value for the audio agent.",
          "expected": "The Windows audio probe captures frames."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M12" },
      "timeout_seconds": 300,
      "fallbacks": [],
      "safety": ["Do not disable Windows privacy controls globally."]
    },
    {
      "id": "M13",
      "stage": "S09",
      "class": "auto",
      "title": { "en": "Windows auto-logon for the audio session" },
      "why": { "en": "The interactive audio agent needs a desktop session." },
      "actions": [
        {
          "en": "The bootstrap configures auto-logon only when the operator opted in.",
          "expected": "The audio agent runs in the interactive session."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M13" },
      "timeout_seconds": 300,
      "fallbacks": [],
      "safety": ["Do not write plaintext passwords outside the documented auto-logon value."]
    },
    {
      "id": "M14",
      "stage": "S08",
      "class": "auto",
      "title": { "en": "Ubuntu unattended install" },
      "why": { "en": "The provisioner creates the Ubuntu VM and runs the autoinstall seed." },
      "actions": [
        {
          "en": "Let vmcli create the VM and the autoinstall seed complete.",
          "expected": "The Ubuntu VM is reachable over SSH."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M14" },
      "timeout_seconds": 7200,
      "fallbacks": [],
      "safety": ["Do not reuse an unmanaged VM without explicit adoption."]
    },
    {
      "id": "M15",
      "stage": "S13",
      "class": "auto",
      "title": { "en": "Select the guest audio input" },
      "why": { "en": "Each VM must forward the host input device." },
      "actions": [
        {
          "en": "Set the VM sound card input to BlackHole 2ch, or select the physical device.",
          "expected": "A bounded capture in the guest returns frames."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M15" },
      "timeout_seconds": 900,
      "fallbacks": ["M06"],
      "safety": ["Change the per-VM device only, not the host default."]
    },
    {
      "id": "M16",
      "stage": "S13",
      "class": "hardware",
      "title": { "en": "Use a physical microphone when one exists" },
      "why": { "en": "A physical input is optional; this host has none." },
      "actions": [
        {
          "en": "Connect a physical input or continue with the virtual loopback.",
          "expected": "A host input device captures frames."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M16" },
      "timeout_seconds": 600,
      "fallbacks": ["M08"],
      "safety": ["Do not change global audio defaults."]
    },
    {
      "id": "M17",
      "stage": "S04",
      "class": "gui",
      "title": { "en": "Allow macOS Local Network access" },
      "why": { "en": "The host must reach the private VM addresses." },
      "actions": [
        {
          "en": "Allow Local Network access for the terminal or agent process when macOS asks.",
          "expected": "SSH to the private VM address works."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M17" },
      "timeout_seconds": 600,
      "fallbacks": [],
      "safety": ["Do not open a public SSH listener."]
    },
    {
      "id": "M18",
      "stage": "S09",
      "class": "auto",
      "title": { "en": "Allow the one-time payload listener" },
      "why": { "en": "The Windows bootstrap fetches its payload from the host." },
      "actions": [
        {
          "en": "Allow the payload listener in the host firewall, or use the payload ISO fallback.",
          "expected": "The guest fetches the payload and the SHA-256 matches."
        }
      ],
      "verify": { "kind": "internal", "name": "manual_check_M18" },
      "timeout_seconds": 600,
      "fallbacks": ["M11-ISO"],
      "safety": ["Never disable the firewall globally."]
    }
  ],
  "buildGate": {
    "id": "B01",
    "optional": true,
    "blocksReadiness": false,
    "title": { "en": "Native build prerequisites" },
    "command": "./5os-up.sh --build-check",
    "checks": [
      {
        "target": "windows-arm64",
        "requires": ["cl.exe", "libclang.dll", "Rust target aarch64-pc-windows-msvc", "LIBCLANG_PATH in env-arm64.env"]
      },
      {
        "target": "windows-amd64",
        "requires": ["cl.exe", "libclang.dll", "Rust target x86_64-pc-windows-msvc", "LIBCLANG_PATH in env-amd64.env"]
      },
      {
        "target": "ubuntu-arm64",
        "requires": ["libssl-dev", "uuid-dev", "libclang-dev", "libasound2-dev", "build-essential", "cmake", "ninja-build", "pkg-config"]
      },
      {
        "target": "ubuntu-amd64",
        "requires": ["libssl-dev", "uuid-dev", "libclang-dev", "libasound2-dev", "build-essential", "cmake", "ninja-build", "pkg-config"]
      },
      {
        "target": "macos-arm64",
        "requires": ["host RAM", "free disk"]
      }
    ],
    "note": { "en": "Optional. A missing item is reported by --build-check and does not block G01-G14 readiness." }
  },
  "prerequisites": [
    {
      "id": "P-HOST-TOOLS",
      "class": "auto",
      "title": { "en": "Required host commands" },
      "verify": { "kind": "internal", "name": "manual_check_host_tools" }
    },
    {
      "id": "P-SUDO",
      "class": "consent",
      "title": { "en": "Host administrator authorization" },
      "verify": { "kind": "internal", "name": "manual_check_sudo" }
    },
    {
      "id": "P-FUSION-DMG",
      "class": "portal",
      "title": { "en": "VMware Fusion media" },
      "verify": { "kind": "internal", "name": "manual_check_M01" }
    },
    {
      "id": "P-WINDOWS-MEDIA",
      "class": "portal",
      "title": { "en": "Windows 11 ARM64 media and license" },
      "verify": { "kind": "internal", "name": "manual_check_M10" }
    },
    {
      "id": "P-DISK",
      "class": "consent",
      "title": { "en": "Free disk budget" },
      "verify": { "kind": "internal", "name": "manual_check_disk" }
    }
  ]
}
```

[^exec-asset-gates-json]

[^exec-asset-gates-json]: gates.json — lines 1-378.
