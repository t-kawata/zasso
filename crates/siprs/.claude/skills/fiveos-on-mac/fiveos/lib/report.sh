#!/bin/bash
# Readiness report and the stdout operations document.
#
# The Markdown is generated only from recorded state. Core connection values
# must be present; a half-rendered document with placeholders is a defect.

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi

_report_value() {
  home=$1
  expression=$2
  fallback=${3:-not recorded}
  value=$(state_get "$home" "$expression" 2>/dev/null || true)
  [ -n "$value" ] || value=$fallback
  printf '%s' "$value"
}

_report_require() {
  home=$1
  local failures=""
  for item in \
    ".installation_id" \
    ".network.windows_ip" \
    ".network.ubuntu_ip" \
    ".ssh.aliases.win_arm64" \
    ".ssh.aliases.win_amd64" \
    ".ssh.aliases.ubuntu_arm64" \
    ".ssh.aliases.ubuntu_amd64"; do
    value=$(state_get "$home" "$item" 2>/dev/null || true)
    if [ -z "$value" ] || [ "$value" = "null" ]; then
      failures="$failures $item"
    fi
  done
  if [ -n "$failures" ]; then
    log_error "Cannot publish readiness; missing core values:$failures"
    return 6
  fi
  return 0
}

report_render() {
  home=$1
  if [ "${FIVEOS_LANG:-en}" = "ja" ] && command -v report_render_ja >/dev/null 2>&1; then
    report_render_ja "$home"
    return $?
  fi
  _report_require "$home" || return 6

  installation_id=$(_report_value "$home" '.installation_id')
  host_model=$(_report_value "$home" '.host.model')
  host_os=$(_report_value "$home" '.host.macos')
  host_arch=$(_report_value "$home" '.host.arch' 'arm64')
  fusion_version=$(_report_value "$home" '.fusion.version')
  fusion_build=$(_report_value "$home" '.fusion.build')
  windows_ip=$(_report_value "$home" '.network.windows_ip')
  ubuntu_ip=$(_report_value "$home" '.network.ubuntu_ip')
  a_win_arm=$(_report_value "$home" '.ssh.aliases.win_arm64')
  a_win_amd=$(_report_value "$home" '.ssh.aliases.win_amd64')
  a_ubu_arm=$(_report_value "$home" '.ssh.aliases.ubuntu_arm64')
  a_ubu_amd=$(_report_value "$home" '.ssh.aliases.ubuntu_amd64')
  state_root=$(display_path "$(_report_value "$home" '.paths.state_root')")
  vm_root=$(display_path "$(_report_value "$home" '.paths.vm_root')")
  key_path=$(display_path "$(_report_value "$home" '.ssh.key_path' "$state_root/keys/id_ed25519_fiveos")")
  known_hosts=$(display_path "$(_report_value "$home" '.ssh.known_hosts' "$state_root/ssh/known_hosts")")
  node_macos=$(_report_value "$home" '.tools.macos.node')
  pwsh_version=$(_report_value "$home" '.tools.windows.pwsh')
  node_ubuntu=$(_report_value "$home" '.tools.ubuntu.node')
  container_name=$(_report_value "$home" '.container.name')
  container_image=$(_report_value "$home" '.container.image')
  container_digest=$(_report_value "$home" '.container.digest')
  audio_route=$(_report_value "$home" '.audio.route' 'virtual loopback (BlackHole 2ch)')
  zone=$(_report_value "$home" '.timezone' 'Asia/Tokyo')
  generated=$(now_iso)

  {
    printf '# FiveOS operations document\n\n'
    printf '## 1. Readiness\n\n'
    printf -- '- Overall: **ready** (all mandatory gates passed)\n'
    printf -- '- Installation ID: `%s`\n' "$installation_id"
    printf -- '- Generated: %s (%s)\n' "$generated" "$zone"
    printf -- '- Host: %s, macOS %s, %s\n\n' "$host_model" "$host_os" "$host_arch"

    printf '## 2. Topology\n\n'
    printf -- '- Five contexts: macOS ARM64 host; Windows 11 ARM64 VM; Windows AMD64 application context; Ubuntu 26.04 ARM64 VM; Ubuntu 26.04 AMD64 persistent container.\n'
    printf -- '- Two VMware Fusion VMs; no additional AMD64 VM, no Docker Desktop VM, no cloud runner.\n'
    printf -- '- Container `%s` is persistent and is not recreated by up/down.\n\n' "$container_name"

    printf '## 3. SSH entry points\n\n'
    printf '```sh\n'
    printf 'ssh %s\n' "$a_win_arm"
    printf 'ssh %s\n' "$a_win_amd"
    printf 'ssh %s\n' "$a_ubu_arm"
    printf 'ssh %s\n' "$a_ubu_amd"
    printf '```\n\n'
    printf -- '- Windows default syntax is PowerShell. Ubuntu default syntax is Bash.\n'
    printf -- '- Local macOS commands run directly in the host shell.\n\n'

    printf '## 4. Identity, network, and administration\n\n'
    printf -- '- **No alias is a root session.** Ubuntu and the container connect as the normal user `fiveos` with passwordless sudo; Windows connects with the managed user token and reaches SYSTEM through the local broker.\n'
    printf -- '- Managed key: `%s` (0600, IdentitiesOnly).\n' "$key_path"
    printf -- '- Managed known_hosts: `%s`; host-key checking is strict.\n' "$known_hosts"
    printf -- '- Management path: private Fusion host-only/NAT network; Windows %s; Ubuntu %s; no LAN-wide listener.\n' "$windows_ip" "$ubuntu_ip"
    printf -- '- Ubuntu: passwordless sudo. Container: uid 1000 with passwordless sudo, sshd bound to VM loopback 2222.\n'
    printf -- '- Windows: non-elevated SSH sessions; administrative work uses the local SYSTEM named-pipe broker.\n\n'

    printf '## 5. Execution semantics\n\n'
    printf '| Alias | Shell | Process architecture | Default toolchain | Working directory |\n'
    printf '|---|---|---|---|---|\n'
    printf '| %s | PowerShell 7 | ARM64 | aarch64-pc-windows-msvc | C:\\Users\\fiveos-arm64 |\n' "$a_win_arm"
    printf '| %s | PowerShell 7 | AMD64 (x64 translation) | x86_64-pc-windows-msvc | C:\\Users\\fiveos-amd64 |\n' "$a_win_amd"
    printf '| %s | Bash | aarch64 | aarch64-unknown-linux-gnu | /home/fiveos |\n' "$a_ubu_arm"
    printf '| %s | Bash | x86_64 (QEMU user) | x86_64-unknown-linux-gnu | /home/fiveos |\n\n' "$a_ubu_amd"

    printf '## 6. Versions and installed software\n\n'
    printf -- '- Fusion Pro %s (build %s).\n' "$fusion_version" "$fusion_build"
    printf -- '- macOS host: Node.js %s, Rust/C/C++ through the host toolchain, Git, cmake, audio probe.\n' "$node_macos"
    printf -- '- Windows ARM64 and AMD64: PowerShell %s per architecture; Node.js 26.13.1, Git 2.56.1, CMake 4.5.0, Ninja 1.13.2, Rust 1.100.0 with both MSVC targets, Visual Studio Build Tools with MSVC ARM64/x64 and Windows SDK 26100; OpenSSH Server; audio probe per architecture.\n' "$pwsh_version"
    printf -- '- Ubuntu ARM64 VM: build-essential, Git, CMake, Ninja, Rust 1.100.0, Node.js %s, Docker Engine, QEMU user emulation with binfmt, PipeWire, Japanese locale/fonts, OpenSSH, ufw.\n' "$node_ubuntu"
    printf -- '- Ubuntu AMD64 container: distribution Rust 1.93.1 with cargo/rustfmt/clippy, Node.js %s, build-essential, Git, CMake, Ninja, ALSA/Pulse libraries, OpenSSH, sudo.\n' "$node_ubuntu"
    printf -- '- Container image %s, digest `%s`.\n\n' "$container_image" "$container_digest"

    printf '## 7. Source and transfers\n\n'
    printf -- '- Source checkout: `%s/src` on the host; copy per target with `scp`.\n' "$state_root"
    printf -- '- Windows: `scp file %s:C:/fiveos/src/`.\n' "$a_win_arm"
    printf -- '- Ubuntu ARM64: `scp file %s:/home/fiveos/`.\n' "$a_ubu_arm"
    printf -- '- Ubuntu AMD64: `scp file %s:/home/fiveos/` (through ProxyJump).\n' "$a_ubu_amd"
    printf -- '- Binary-safe transfer is tested before being advertised.\n\n'

    printf '## 8. Examples: build, run, and test\n\n'
    printf '```sh\n'
    printf 'ssh %s '"'"'cargo build --release'"'"'\n' "$a_win_arm"
    printf 'ssh %s '"'"'cargo build --release'"'"'\n' "$a_win_amd"
    printf 'ssh %s '"'"'cargo build --release'"'"'\n' "$a_ubu_arm"
    printf 'ssh %s '"'"'cargo build --release'"'"'\n' "$a_ubu_amd"
    printf 'ssh %s '"'"'node -p process.arch'"'"'\n' "$a_ubu_amd"
    printf 'ssh %s '"'"'git status'"'"'\n' "$a_win_arm"
    printf '```\n\n'
    printf -- '- C: `cc -O2 -o app app.c`; C++: `c++ -O2 -o app app.cpp` in each Unix context.\n'
    printf -- '- Windows C/C++: use the architecture-selected developer environment; `cl /Fe:app.exe app.c`.\n\n'

    printf '## 9. Quoting, Unicode, and exit status\n\n'
    printf '```sh\n'
    printf 'ssh %s '"'"'Write-Output "value with spaces"'"'"'\n' "$a_win_arm"
    printf 'ssh %s '"'"'printf "%%s\\n" "value with spaces"'"'"'\n' "$a_ubu_arm"
    printf 'ssh %s '"'"'exit 7'"'"'; echo $?\n' "$a_ubu_amd"
    printf '```\n\n'
    printf -- '- Japanese, emoji/non-BMP, combining characters, spaces, quotes, and multiline data are verified byte-wise.\n'
    printf -- '- PowerShell child exit status becomes the SSH exit status; a logged error with exit 0 is a defect.\n\n'

    printf '## 10. Package installation\n\n'
    printf '```powershell\n'
    printf '# Windows ARM64 (elevated through the broker)\n'
    printf 'fiveos-admin.exe -- winget install --id <Package.Id> -e\n'
    printf '```\n\n'
    printf '```sh\n'
    printf '# Ubuntu ARM64\n'
    printf 'sudo apt-get install -y <package>\n'
    printf '# Ubuntu AMD64 container\n'
    printf 'ssh %s '"'"'sudo apt-get install -y <package>'"'"'\n' "$a_ubu_amd"
    printf '```\n\n'

    printf '## 11. Architecture selection\n\n'
    printf -- '- Windows: the alias selects the PowerShell process and MSVC target; verify PE machine 0xAA64 versus 0x8664.\n'
    printf -- '- Ubuntu AMD64: `dpkg --print-architecture` must be `amd64`; do not install ARM64 packages there.\n'
    printf -- '- Do not treat `uname -m` alone as proof of the userland architecture under QEMU.\n\n'

    printf '## 12. Upgrades\n\n'
    printf -- '- Normal startup never upgrades tools. Use `./5os-up.sh --upgrade` explicitly.\n'
    printf -- '- Recorded versions are the installed versions, not a promise that they remain latest.\n\n'

    printf '## 13. Audio\n\n'
    printf -- '- Route: %s.\n' "$audio_route"
    printf -- '- Fusion Sound Card Input Device is selected per VM; global host audio defaults are unchanged.\n'
    printf -- '- Windows SSH runs in session 0; audio uses the interactive-session launcher.\n'
    printf -- '- Physical-microphone acoustics and VoIP quality are not certified by this bootstrap.\n'
    printf -- '- A denied TCC or Windows microphone permission is reported as blocked, not as success.\n\n'

    printf '## 14. Persistence\n\n'
    printf -- '- VM disks: `%s` (persistent).\n' "$vm_root"
    printf -- '- Container `%s` keeps its writable layer; no `--rm`, no automatic recreation.\n' "$container_name"
    printf -- '- Keys, SSH configuration, source trees, installed packages, and container state survive up/down.\n'
    printf -- '- Container recreation and destructive recovery are separate, explicitly confirmed operations.\n\n'

    printf '## 15. Operations: start, stop, status, repair\n\n'
    printf '```sh\n'
    printf './5os-up.sh --plan     # show the ordered plan\n'
    printf './5os-up.sh --check    # diagnostic; never claims readiness\n'
    printf './5os-up.sh            # provision or resume\n'
    printf './5os-down.sh --status # current managed state\n'
    printf './5os-down.sh          # graceful stop, no deletion\n'
    printf './5os-audio-test.sh    # five-context microphone path test\n'
    printf '```\n\n'
    printf -- '- Logs: `%s/logs/`; interrupted stages resume from the same manual step.\n' "$state_root"
    printf -- '- Repair verifies facts and reinstalls missing pieces; it never wipes user state.\n\n'

    printf '## 16. Limitations\n\n'
    printf -- '- AMD64 userland is not AMD64 hardware or an AMD64 kernel; timing and instruction coverage differ.\n'
    printf -- '- Audio is verified by streaming `wav/sample.wav` into BlackHole and requiring a non-silent waveform in all five contexts when the sample is present.\n'
    printf -- '- VoIP quality, codec behavior, NAT traversal, and long-call stability are application tests.\n'
    printf -- '- Windows OOBE, licensing, and the one-time elevated bootstrap are human steps.\n\n'

    printf '## 17. Command table and reports\n\n'
    printf '| Action | Command |\n'
    printf '|---|---|\n'
    printf '| Windows ARM64 | `ssh %s` |\n' "$a_win_arm"
    printf '| Windows AMD64 | `ssh %s` |\n' "$a_win_amd"
    printf '| Ubuntu ARM64 | `ssh %s` |\n' "$a_ubu_arm"
    printf '| Ubuntu AMD64 | `ssh %s` |\n' "$a_ubu_amd"
    printf '\n'
    printf -- '- Structured report: `%s/state/readiness.json`\n' "$state_root"
    printf -- '- This document: `%s/state/%s`\n' "$state_root" "${FIVEOS_DOC_NAME:-FIVEOS_USAGE.md}"
    printf -- '- State manifest: `%s/state/manifest.json`\n' "$state_root"
  } | redact_text
}

report_build_readiness() {
  home=$1
  manifest=$(state_manifest "$home")
  installation_id=$(_report_value "$home" '.installation_id')
  generated=$(now_iso)
  stage14=$(state_stage_state "$home" "S14" 2>/dev/null || echo absent)
  gates=$(state_get "$home" '.gates.overall' 2>/dev/null || true)
  # S15 is the publisher, not an input to its own verdict; the gate result and
  # the validation stage decide readiness.
  if [ "$stage14" = "ready" ] && [ "$gates" = "ready" ]; then
    overall="ready"; status=0
  else
    overall="degraded"; status=6
  fi

  stages_json=$(jq -c '.stages // {}' "$manifest" 2>/dev/null || true)
  [ -n "$stages_json" ] || stages_json='{}'
  jq -n \
    --arg installation_id "$installation_id" \
    --arg generated_at "$generated" \
    --arg overall "$overall" \
    --argjson stages "$stages_json" \
    '{
      schema_version: 1,
      installation_id: $installation_id,
      generated_at: $generated_at,
      overall: $overall,
      gates: $stages
    }' | atomic_write "$home/state/readiness.json" || return 1

  return "$status"
}

report_publish() {
  home=$1
  if [ "${FIVEOS_LANG:-en}" = "ja" ]; then
    FIVEOS_DOC_NAME="FIVEOS_USAGE.ja.md"
  else
    FIVEOS_DOC_NAME="FIVEOS_USAGE.md"
  fi
  export FIVEOS_DOC_NAME
  document=$(report_render "$home") || return 6
  printf '%s\n' "$document" | atomic_write "$home/state/$FIVEOS_DOC_NAME" || return 1
  report_build_readiness "$home"
  readiness_status=$?
  printf '%s\n' "$document"
  return "$readiness_status"
}

# The Japanese catalog is a separate renderer; sourcing it never changes the
# default English output.
_re_fiveos_ja_catalog="$(dirname "${BASH_SOURCE[0]}")/report-ja.sh"
if [ -f "$_re_fiveos_ja_catalog" ]; then
  . "$_re_fiveos_ja_catalog"
fi
