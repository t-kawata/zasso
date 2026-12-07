#!/bin/bash
# Narrative for the manual steps.
#
# Each function sets MIP_* for one step and delegates the waiting, denial
# detection, and durable state to lib/prompt.sh.
#

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi
for dependency in mip_wait preflight_fusion fusion_verify_network fusion_verify_dmg fusion_running \
  windows_wait_ssh windows_bootstrap_marker ubuntu_wait_ssh \
  ssh_test ssh_known_hosts_add \
  audio_blackhole_present audio_host_capture audio_guest_capture; do
  if ! command -v "$dependency" >/dev/null 2>&1; then
    case "$dependency" in
      mip_wait) . "$(dirname "${BASH_SOURCE[0]}")/prompt.sh" ;;
      preflight_fusion|fusion_verify_network|fusion_verify_dmg|fusion_running) . "$(dirname "${BASH_SOURCE[0]}")/preflight.sh"; . "$(dirname "${BASH_SOURCE[0]}")/fusion.sh" ;;
      windows_wait_ssh|windows_bootstrap_marker) . "$(dirname "${BASH_SOURCE[0]}")/windows.sh" ;;
      ubuntu_wait_ssh) . "$(dirname "${BASH_SOURCE[0]}")/ubuntu.sh" ;;
      ssh_test|ssh_known_hosts_add) . "$(dirname "${BASH_SOURCE[0]}")/sshcfg.sh" ;;
      *) . "$(dirname "${BASH_SOURCE[0]}")/audio.sh" ;;
    esac
  fi
done

_manual_alias() {
  home=$1
  key=$2
  state_get "$home" ".ssh.aliases.$key" 2>/dev/null || true
}

_manual_fusion_installed() {
  preflight_fusion "$1" >/dev/null 2>&1
}

_manual_fusion_dmg() {
  home=$1
  app=${FIVEOS_FUSION_APP:-/Applications/VMware Fusion.app}
  [ -d "$app" ] && return 0
  dmg=${FIVEOS_FUSION_DMG:-}
  if [ -n "$dmg" ] && [ -f "$dmg" ]; then
    fusion_verify_dmg "$dmg" && return 0
    log_warn "The Fusion DMG signature did not verify: $dmg"
    return 1
  fi
  for candidate in "$home"/cache/downloads/VMware-Fusion*.dmg; do
    if [ -f "$candidate" ]; then
      fusion_verify_dmg "$candidate" && return 0
      log_warn "The Fusion DMG signature did not verify: $candidate"
    fi
  done
  return 1
}

_manual_fusion_network() {
  fusion_verify_network
}

_manual_windows_vm() {
  home=$1
  vmx=$(state_get "$home" '.vms.windows.path' 2>/dev/null || true)
  [ -n "$vmx" ] && [ -f "$vmx" ] || return 1
  fusion_running "$vmx" || return 1
  address=$(fusion_get_ip "$vmx" 2>/dev/null || true)
  [ -n "$address" ]
}

_manual_windows_bootstrap() {
  home=$1
  alias_name=$(_manual_alias "$home" win_arm64)
  [ -n "$alias_name" ] || return 1
  host=$(state_get "$home" '.network.windows_ip' 2>/dev/null || true)
  [ -n "$host" ] && ssh_known_hosts_add "$home" "$host" 22 >/dev/null 2>&1 || true
  windows_bootstrap_marker "$alias_name" "$home" "$host"
}

_manual_ubuntu_ssh() {
  home=$1
  alias_name=$(_manual_alias "$home" ubuntu_arm64)
  [ -n "$alias_name" ] || return 1
  host=$(state_get "$home" '.network.ubuntu_ip' 2>/dev/null || true)
  [ -n "$host" ] && ssh_known_hosts_add "$home" "$host" 22 >/dev/null 2>&1 || true
  ssh_test "$alias_name"
}

_manual_blackhole() {
  audio_blackhole_present
}

_manual_host_capture() {
  probe=${FIVEOS_AUDIO_PROBE:-}
  [ -n "$probe" ] || return 1
  audio_host_capture "$probe" 2
}

manual_fusion_acquire() {
  home=$1
  MIP_WHY="The Mac does not have VMware Fusion yet, and the script cannot create
a Broadcom account or accept the license for you."
  MIP_ACTION="1. Open https://support.broadcom.com/group/ecx/downloads
2. Sign in, choose VMware Cloud Foundation > Free Software Downloads.
3. Download VMware Fusion Pro (the current release is 26H1u1).
4. Save the .dmg as:
   $home/cache/downloads/VMware-Fusion.dmg
If you prefer another path, set FIVEOS_FUSION_DMG and re-run."
  MIP_IMPACT="A Broadcom account is required. Fusion Pro is free for personal,
educational, and commercial use. No license key is needed."
  MIP_CHECK_DESC="A VMware Fusion .dmg exists in the managed downloads folder,
and its embedded app passes codesign verification, or Fusion is installed."
  MIP_OPEN_URL="https://support.broadcom.com/group/ecx/downloads"
  mip_wait M01 "Download VMware Fusion" 7200 _manual_fusion_dmg "$home"
}

manual_fusion_install() {
  home=$1
  MIP_WHY="Fusion still needs a first launch and a legal license acceptance.
The script installs the app itself when administrator authorization is
available."
  MIP_ACTION="1. Open VMware Fusion from /Applications.
2. Accept the license terms.
3. If macOS blocks the app, open System Settings > Privacy & Security and
   choose Open Anyway.
4. Return here; I will continue automatically."
  MIP_IMPACT="License acceptance is a legal action and remains yours. The
installation itself is automated when sudo is available."
  MIP_CHECK_DESC="The Fusion app exists, its version is readable, and vmrun can
query Fusion."
  MIP_OPEN_URL=""
  mip_wait M02 "Launch and license VMware Fusion" 1800 _manual_fusion_installed "$home"
}

manual_fusion_extension() {
  home=$1
  MIP_WHY="macOS is blocking VMware's networking component. Without it the
virtual network vmnet1 does not exist, and neither VM can be reached."
  MIP_ACTION="1. If macOS showed 'System software from developer VMware was
blocked', click Open Security Preference.
2. Open System Settings > General > Login Items & Extensions >
   System Extensions (or Privacy & Security > Security).
3. Allow software from VMware, Inc.
4. If no VMware item is listed, quit VMware Fusion and open it again.
5. If macOS asks to restart, choose Restart.
6. Return here; I will check vmnet1 and vmrun automatically."
  MIP_IMPACT="No global security feature is disabled. This allows only the
signed VMware component. A restart may be required."
  MIP_CHECK_DESC="vmnet1 has an address and vmrun can query Fusion."
  MIP_OPEN_URL="x-apple.systempreferences:com.apple.LoginItems-Settings.extension"
  mip_wait M04 "Allow VMware's system software" 900 _manual_fusion_network "$home"
}

manual_fusion_reduced_security() {
  home=$1
  MIP_WHY="Fusion is still unable to create vmnet1. On some Apple Silicon
configurations, VMware's kernel extension requires Reduced Security."
  MIP_ACTION="This changes a machine-wide boot security setting. Continue only
if you accept that scope.
1. Shut down the Mac.
2. Hold the power button until 'Loading startup options' appears.
3. Choose Options > Continue and authenticate.
4. Utilities > Startup Security Utility.
5. Select the startup disk > Security Policy > Reduced Security.
6. Enable 'Allow user management of kernel extensions from identified
   developers', click OK, then restart.
7. Run this command again."
  MIP_IMPACT="Reduced Security weakens a global macOS protection. Refusing is a
valid choice; Fusion networking cannot work without it in this configuration."
  MIP_CHECK_DESC="vmnet1 exists and vmrun works after the restart."
  MIP_OPEN_URL=""
  mip_wait M05 "Reduced Security for VMware's kernel extension" 1800 _manual_fusion_network "$home"
}

manual_windows_install() {
  home=$1
  windows_path=$(_report_value "$home" '.vms.windows.path' '')
  MIP_WHY="One Windows VM is required for both Windows targets. Microsoft
account, PIN, and OOBE are interactive by design, so this one installation
remains human-guided."
  MIP_ACTION="1. Fusion > File > New. Choose 'Get Windows from Microsoft'
   (Japanese UI: 「Microsoft から Windows を取得」) and Continue.
2. Choose Microsoft Windows 11, edition Professional, language Japanese
   (ja-jp). Continue and wait for the ISO download.
3. Boot firmware: UEFI. Continue.
4. Enter a VM password and confirmation. This protects the virtual TPM; the
   script uses Fusion's Keychain entry for later vmrun power operations.
5. Choose 'Create a new virtual disk'. Continue, then Save.
6. Window > Virtual Machine Library. Set 4 processor cores and 8192 MB.
7. Start the VM.
8. At the product-key prompt choose 'I don't have a product key'.
   Windows 11 Home is acceptable; Professional is preferable if you have a key.
9. Accept the license and choose 'Custom: Install Windows only'.
10. Complete OOBE: region, keyboard, and a Japanese device name such as
    雑草太郎. A Japanese name deliberately creates multibyte paths; the
    script tests them.
11. Sign in with a Microsoft account, set a PIN, and choose
    'Set up as a new PC'.
12. Install VMware Tools from VM > Install VMware Tools, then reboot if asked.
13. Keep the VM running and return here."
  MIP_IMPACT="A Windows license is your responsibility. No activation bypass is
performed. This is a one-time installation. If a matching Windows ARM VM
already exists, the script detects it and skips this guide."
  MIP_CHECK_DESC="The VM is running and VMware Tools reports a guest IP address.
SSH is installed in the next step, not this one."
  MIP_OPEN_URL=""
  mip_wait M10 "Install Windows 11 ARM64" 7200 _manual_windows_vm "$home"
}

manual_windows_bootstrap() {
  home=$1
  url=${FIVEOS_BOOTSTRAP_URL:-}
  digest=${FIVEOS_BOOTSTRAP_SHA256:-}
  args=${FIVEOS_BOOTSTRAP_ARGS:-}
  short=${FIVEOS_BOOTSTRAP_SHORT_URL:-}
  iso=${FIVEOS_BOOTSTRAP_ISO:-}
  MIP_WHY="The Windows VM needs a one-time elevated bootstrap: OpenSSH, the
architecture dispatcher, the administrative broker, and your public key."
  MIP_ACTION="In the Windows VM open Terminal (Admin). The Microsoft account must
be an administrator; Windows 11 Home supports the OpenSSH Server capability.
Fastest, no clipboard needed — type this in elevated PowerShell:
iwr -UseBasicParsing $short | iex
Or paste the full verified command:
\$u='$url';\$h='$digest';\$f='C:\\fiveos-bootstrap.ps1';Invoke-WebRequest \$u -OutFile \$f;if((Get-FileHash \$f -Algorithm SHA256).Hash -ne \$h){throw 'SHA-256 mismatch'};powershell -ExecutionPolicy Bypass -File \$f $args
It downloads the verified bootstrap, creates both SSH users, installs
OpenSSH, the architecture dispatcher, the SYSTEM broker, your key, the
firewall rule, and the static address 192.168.83.10.
If the download is blocked, attach this ISO to the VM instead:
$iso
Open the drive and double-click run.cmd (or run E:\\run.cmd). It contains the
same verified arguments; no typing or clipboard is needed."
  MIP_IMPACT="One elevation prompt (UAC) is unavoidable. After this step,
administrative work is noninteractive through the local SYSTEM broker."
  MIP_CHECK_DESC="C:\\fiveos\\state\\bootstrap.json exists and both Windows SSH
users authenticate with the architecture dispatcher."
  MIP_OPEN_URL=""
  mip_wait M11 "Run the one-time Windows bootstrap" 1800 _manual_windows_bootstrap "$home"
}

manual_ubuntu_install() {
  home=$1
  seed=$(_report_value "$home" '.images.ubuntu_seed' '')
  MIP_WHY="One Ubuntu VM is required. The script prepared an unattended
installer seed, but creating the VM and starting the installer is a UI step."
  ubuntu_path=$(display_path "$(state_get "$home" '.vms.ubuntu.path' 2>/dev/null || true)")
  ubuntu_key=$(ssh_public_key "$home" 2>/dev/null || true)
  MIP_ACTION="The script normally creates this VM automatically with vmcli.
Use these steps only if that path failed.
1. Fusion > File > New, select the Ubuntu 26.04 ARM64 server ISO.
   Prefer the autoinstall-enabled ISO produced by the script.
2. Save the VM as:
   ${ubuntu_path:-~/FiveOS-VMs/FiveOS-Ubuntu-2604-ARM64.vmwarevm}
3. 4 CPUs, 10 GiB RAM, 80 GiB disk, UEFI, NAT.
4. Add a second CD/DVD drive and select the CIDATA seed: $seed
5. Start the VM.
6. If it asks 'Continue with autoinstall? (yes|no)', type: yes
7. Return here when the VM reboots; the script waits for SSH.
If SSH still refuses the key, run this in the Ubuntu console:
sudo mkdir -p /home/fiveos/.ssh; echo '$ubuntu_key' | sudo tee /home/fiveos/.ssh/authorized_keys; sudo chown -R fiveos:fiveos /home/fiveos/.ssh; sudo chmod 700 /home/fiveos/.ssh; sudo chmod 600 /home/fiveos/.ssh/authorized_keys; sudo systemctl enable --now ssh; sudo ufw allow from 192.168.83.0/24 to any port 22 proto tcp"
  MIP_IMPACT="The VM disk is created once and kept. No host language or region
setting is changed."
  MIP_CHECK_DESC="SSH to the Ubuntu VM succeeds and the locale is ja_JP.UTF-8."
  MIP_OPEN_URL=""
  mip_wait M14 "Install Ubuntu 26.04 ARM64" 7200 _manual_ubuntu_ssh "$home"
}

manual_blackhole_install() {
  home=$1
  MIP_WHY="The Mac has no physical microphone. A host-retained virtual loopback
lets the script verify capture, playback, and full duplex honestly."
  MIP_ACTION="1. The script will run: brew install --cask blackhole-2ch
2. Authenticate when Terminal asks for your administrator password.
3. After installation, macOS must be restarted once."
  MIP_IMPACT="BlackHole is a signed virtual audio driver. It does not change
your global default audio devices. The installation requires admin rights and
one reboot."
  MIP_CHECK_DESC="The CoreAudio device list contains 'BlackHole 2ch'."
  MIP_OPEN_URL=""
  mip_wait M08 "Install the virtual audio loopback" 1200 _manual_blackhole "$home"
}

manual_host_microphone() {
  home=$1
  MIP_WHY="The probe process is not allowed to read an audio input device."
  MIP_ACTION="1. Open System Settings > Privacy & Security > Microphone.
2. Enable the application that runs this script (Terminal, Claude Code, or the
   probe itself).
3. Return here. The first approval must happen in a GUI session."
  MIP_IMPACT="No TCC database is edited. A denial is reported as blocked."
  MIP_CHECK_DESC="A short host capture returns audio frames."
  MIP_OPEN_URL="x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone"
  mip_wait M07 "Allow audio input for the probe" 600 _manual_host_capture "$home"
}

_manual_guest_capture() {
  alias_name=$1
  probe=$2
  if [ "${FIVEOS_AUDIO_WINDOWS:-0}" = "1" ]; then
    audio_windows_capture "$alias_name" "$probe" 2
  else
    audio_guest_capture "$alias_name" "$probe" 2
  fi
}

manual_guest_audio() {
  home=$1
  alias_name=$(_manual_alias "$home" "${FIVEOS_AUDIO_ALIAS_KEY:-windows_arm64}")
  probe=${FIVEOS_AUDIO_PROBE_REMOTE:-}
  MIP_WHY="The selected guest cannot open its audio input, or Fusion is not
forwarding the host input device to it."
  MIP_ACTION="1. In Fusion: VM > Settings > Removable Devices > Sound Card.
2. Tick Connect Sound Card.
3. Set Input Device to BlackHole 2ch (or your physical microphone).
4. Set Output Device to the device you want to hear.
5. Grant macOS microphone access to VMware Fusion:
   System Settings > Privacy & Security > Microphone.
6. Windows only: if no desktop session is logged in, restart the VM once
   (VM > Restart). Auto-logon returns to the desktop and starts the audio
   agent. Then allow Settings > Privacy & security > Microphone > desktop apps.
7. Return here."
  MIP_IMPACT="This selects the device for this VM only. It does not change the
Mac's global default."
  MIP_CHECK_DESC="A bounded capture in the guest returns frames."
  MIP_OPEN_URL=""
  mip_wait M15 "Select the guest audio input" 900 _manual_guest_capture "$alias_name" "$probe"
}

manual_reboot_required() {
  home=$1
  reason=$2
  _mip_out ""
  if [ "${FIVEOS_LANG:-en}" = "ja" ]; then
    case "$reason" in
      "BlackHole is installed but its audio engine has not started yet.") reason="BlackHole は導入済みですが、音声エンジンがまだ起動していません。" ;;
      "BlackHole is installed and needs one host restart.") reason="BlackHole は導入済みで、ホストの再起動が1回必要です。" ;;
      "BlackHole needs one host restart.") reason="BlackHole はホストの再起動が1回必要です。" ;;
    esac
    _mip_out "[再起動が必要] $reason"
    _mip_out "何も削除していません。Mac を再起動してから、同じコマンドを再実行してください。"
    _mip_out "スクリプトはこのステップから再開します。"
  else
    _mip_out "[REBOOT REQUIRED] $reason"
    _mip_out "Nothing was deleted. Restart the Mac, then run the same command again."
    _mip_out "The script will resume at this step."
  fi
  stage_gate_pending M09 "$reason"
  if command -v state_set >/dev/null 2>&1 && [ -n "${home:-}" ]; then
    state_set "$home" '.audio.reboot_required' "true" >/dev/null 2>&1 || true
  fi
  return 3
}


# --- Pure verification predicates for --gate-check -------------------------
#
# These functions hold no narration and never write state. --gate-check calls
# them directly; the MIP keeps using the predicate supplied to mip_wait.

FIVEOS_MIN_FREE_GIB=${FIVEOS_MIN_FREE_GIB:-300}
FIVEOS_FUSION_PROBE_TIMEOUT=${FIVEOS_FUSION_PROBE_TIMEOUT:-30}

manual_check_host_tools() {
  for command_name in bash curl jq shasum ssh ssh-keygen scp shlock hdiutil uuidgen security python3 openssl; do
    command -v "$command_name" >/dev/null 2>&1 || return 1
  done
  return 0
}

manual_check_sudo() {
  sudo -n true >/dev/null 2>&1
}

manual_check_disk() {
  free_gb=$(df -g / 2>/dev/null | awk 'NR == 2 {print $4}')
  [ -n "$free_gb" ] || return 1
  [ "$free_gb" -ge "$FIVEOS_MIN_FREE_GIB" ]
}

manual_check_M01() {
  _manual_fusion_dmg "${FIVEOS_HOME:-${1:-}}"
}

manual_check_M02() {
  _manual_fusion_installed "${FIVEOS_HOME:-${1:-}}"
}

manual_check_M03() {
  app=${FIVEOS_FUSION_APP:-/Applications/VMware Fusion.app}
  [ -d "$app" ] || return 1
  vmrun=${FIVEOS_VMRUN:-"$app/Contents/Library/vmrun"}
  [ -x "$vmrun" ] || return 1
  if command -v run_with_timeout >/dev/null 2>&1; then
    run_with_timeout "$FIVEOS_FUSION_PROBE_TIMEOUT" "$vmrun" -T fusion list >/dev/null 2>&1
  else
    "$vmrun" -T fusion list >/dev/null 2>&1
  fi
}

manual_check_M04() {
  _manual_fusion_network
}

manual_check_M05() {
  _manual_fusion_network
}

manual_check_M06() {
  _manual_host_capture "${FIVEOS_HOME:-${1:-}}"
}

manual_check_M07() {
  _manual_host_capture "${FIVEOS_HOME:-${1:-}}"
}

manual_check_M08() {
  _manual_blackhole "${FIVEOS_HOME:-${1:-}}"
}

manual_check_M09() {
  probe=${FIVEOS_AUDIO_PROBE:-}
  audio_blackhole_present || return 1
  [ -n "$probe" ] || return 1
  audio_blackhole_functional "$probe"
}

manual_check_M10() {
  _manual_windows_vm "${FIVEOS_HOME:-${1:-}}"
}

manual_check_M11() {
  home=${FIVEOS_HOME:-${1:-}}
  alias_name=$(_manual_alias "$home" win_arm64)
  [ -n "$alias_name" ] || return 1
  host=$(state_get "$home" '.network.windows_ip' 2>/dev/null || true)
  windows_bootstrap_marker "$alias_name" "$home" "$host"
}

manual_check_M12() {
  manual_check_M11
}

manual_check_M13() {
  manual_check_M11
}

manual_check_M14() {
  _manual_ubuntu_ssh "${FIVEOS_HOME:-${1:-}}"
}

manual_check_M15() {
  alias_name=$(_manual_alias "${FIVEOS_HOME:-${1:-}}" "${FIVEOS_AUDIO_ALIAS_KEY:-win_arm64}")
  probe=${FIVEOS_AUDIO_PROBE_REMOTE:-}
  [ -n "$alias_name" ] || return 1
  [ -n "$probe" ] || return 1
  _manual_guest_capture "$alias_name" "$probe"
}

manual_check_M16() {
  audio_physical_input_present
}

manual_check_M17() {
  home=${FIVEOS_HOME:-${1:-}}
  alias_name=$(_manual_alias "$home" ubuntu_arm64)
  [ -n "$alias_name" ] || alias_name=$(_manual_alias "$home" win_arm64)
  [ -n "$alias_name" ] || return 1
  ssh_test "$alias_name"
}

manual_check_M18() {
  home=${FIVEOS_HOME:-${1:-}}
  iso=$(state_get "$home" '.windows.payload_iso' 2>/dev/null || true)
  if [ -n "$iso" ] && [ -f "$iso" ]; then
    return 0
  fi
  pid=$(state_get "$home" '.windows.payload_server_pid' 2>/dev/null || true)
  port=$(state_get "$home" '.windows.payload_server_port' 2>/dev/null || true)
  [ -n "$pid" ] && [ -n "$port" ] && kill -0 "$pid" 2>/dev/null
}

manual_check_K01() {
  home=${FIVEOS_HOME:-${1:-}}
  vmx=$(state_get "$home" '.vms.windows.path' 2>/dev/null || true)
  [ -n "$vmx" ] || vmx=$(fusion_find_windows_vm 2>/dev/null || true)
  fusion_keychain_password "$vmx" >/dev/null
  status=$?
  case "$status" in
    0) return 0 ;;
    2) return 2 ;;
    3) return 3 ;;
    *) return 5 ;;
  esac
}

manual_check_G01() {
  [ "${FIVEOS_CONSOLE_VISIBLE:-}" = "1" ] && return 0
  home=${FIVEOS_HOME:-${1:-}}
  vmx=$(state_get "$home" '.vms.windows.path' 2>/dev/null || true)
  [ -n "$vmx" ] || vmx=$(fusion_find_windows_vm 2>/dev/null || true)
  [ -n "$vmx" ] && fusion_running "$vmx" && return 0
  return 3
}

manual_check_X01() {
  command -v xorriso >/dev/null 2>&1 && return 0
  return 3
}

manual_check_G02() {
  home=${FIVEOS_HOME:-${1:-}}
  alias_name=$(state_get "$home" '.ssh.aliases.ubuntu_arm64' 2>/dev/null || true)
  [ -n "$alias_name" ] || return 3
  ssh_test "$alias_name"
}
