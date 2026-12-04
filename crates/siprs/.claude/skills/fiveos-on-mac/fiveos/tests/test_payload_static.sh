#!/bin/bash
# Static safety contracts for the delivered guest payloads.
# These do not prove guest behaviour; they prevent forbidden shortcuts from
# entering the package unnoticed.

. "$(dirname "$0")/lib.sh"

ALL=$(find "$PROJECT_DIR/lib" "$PROJECT_DIR/payload" "$PROJECT_DIR"/5os-up.sh "$PROJECT_DIR"/5os-down.sh -type f 2>/dev/null)

begin_test "no throwaway container is used for the development entry point"
assert_not_contains "$ALL" "docker run --rm" "docker run --rm"
assert_not_contains "$ALL" "--rm -" "rm shorthand"
assert_not_contains "$ALL" "--privileged" "privileged container"

begin_test "no vmrun guest password or host-key bypass is present"
assert_not_contains "$ALL" "-gp " "vmrun guest password"
assert_not_contains "$ALL" "StrictHostKeyChecking no" "host-key bypass"
assert_not_contains "$ALL" "TCC.db" "TCC database access"
assert_not_contains "$ALL" "tccutil" "TCC manipulation"

begin_test "the Windows bootstrap installs the architecture contract"
file="$PROJECT_DIR/payload/windows/bootstrap.ps1"
text=$(cat "$file")
assert_contains "$text" "DefaultShell" "dispatcher registration"
assert_contains "$text" "FiveOSAdmin" "admin broker"
assert_contains "$text" "New-ScheduledTaskTrigger -AtStartup" "SYSTEM startup task"
assert_contains "$text" "LogonType ServiceAccount" "SYSTEM principal"
assert_not_contains "$text" "sc.exe create FiveOSAdmin" "no service install"
assert_contains "$text" "FiveOSAudioAgent" "audio agent"
assert_contains "$text" "administrators_authorized_keys" "managed key"
assert_contains "$text" "fiveos-arm64" "ARM64 user"
assert_contains "$text" "fiveos-amd64" "AMD64 user"
assert_contains "$text" "OpenSSH.Server" "OpenSSH capability"
assert_contains "$text" "fiveos-admin.cmd" "admin wrapper"
assert_contains "$text" "fiveos-audio.cmd" "audio wrapper"
assert_contains "$text" "AutoAdminLogon" "automatic logon"
# Rerunning the bootstrap finds the managed users already present. Auto-logon
# must still receive a password, or no interactive audio session ever starts.
assert_contains "$text" "Set-LocalUser" "password refresh on rerun"
assert_contains "$text" "ConsentStore\\microphone" "microphone privacy"
assert_contains "$text" "New-TimeSpan -Days 3650" "valid task time limit"
assert_not_contains "$text" "ExecutionTimeLimit = [TimeSpan]::Zero" "invalid zero task limit"
assert_contains "$text" 'RemoteAddress $HostSubnet' "scoped firewall"

begin_test "the guest-audio step states the Windows reboot timing"
# Auto-logon and the interactive audio agent only exist after a desktop logon.
# Without an explicit restart instruction the step can wait forever.
text=$(cat "$PROJECT_DIR/lib/manual.sh")
assert_contains "$text" 'VM > Restart' "Windows restart instruction"
assert_contains "$text" 'Auto-logon' "session explanation"

begin_test "the Windows toolchain pins both architectures and MSVC components"
file="$PROJECT_DIR/payload/windows/toolchain.ps1"
text=$(cat "$file")
assert_contains "$text" '"node-" + $Arch' "node per arch"
assert_contains "$text" '"git-" + $Arch' "git per arch"
assert_contains "$text" 'Install-Node "arm64"' "node arm64"
assert_contains "$text" 'Install-Node "x64"' "node x64"
assert_contains "$text" "Microsoft.VisualStudio.Component.VC.Tools.ARM64" "arm64 msvc"
assert_contains "$text" "Microsoft.VisualStudio.Component.VC.Tools.x86.x64" "x64 msvc"
assert_contains "$text" "Microsoft.VisualStudio.Component.Windows11SDK.26100" "sdk"
assert_contains "$text" "Get-AuthenticodeSignature" "bootstrapper signature"
assert_contains "$text" "x86_64-pc-windows-msvc" "x64 rust target"
assert_contains "$text" '"rustup-init.exe"' "rustup init filename"
assert_contains "$text" "vs_setup_bootstrapper" "installer wait"
assert_contains "$text" "aarch64-pc-windows-msvc" "arm64 rust target"

begin_test "sshd emits every managed variable in one SetEnv directive"
# OpenSSH keeps only one SetEnv value per run, so separate directives silently
# drop the later variables from SSH sessions.
bootstrap=$(cat "$PROJECT_DIR/payload/ubuntu/bootstrap.sh")
count=$(printf '%s\n' "$bootstrap" | grep -c '^SetEnv ' || true)
assert_eq "1" "$count" "one SetEnv line in bootstrap.sh"
dockerfile=$(cat "$PROJECT_DIR/payload/ubuntu/Dockerfile")
assert_contains "$dockerfile" 'SetEnv PULSE_SERVER=unix:/run/user/1000/pulse/native XDG_RUNTIME_DIR' "single directive"

begin_test "the AMD64 container uses the distribution Rust toolchain"
# rustup's jemalloc build crashes under qemu-user (mmap above 2^47). The
# distribution rustc is built from the source tarball and runs correctly.
dockerfile=$(cat "$PROJECT_DIR/payload/ubuntu/Dockerfile")
assert_contains "$dockerfile" 'rustc cargo rustfmt rust-clippy' "apt toolchain"
assert_contains "$dockerfile" 'alsa-utils' "ALSA capture tool"
assert_not_contains "$dockerfile" 'static.rust-lang.org' "no rustup download"
assert_not_contains "$dockerfile" 'rustup-init' "no rustup installer"

begin_test "the audio probe accepts every device sample format"
# Fusion's HDA capture advertises I32; rejecting it made the Ubuntu gate fail
# before any frame was read.
probe=$(cat "$PROJECT_DIR/probes/audio/src/main.rs")
assert_contains "$probe" 'SampleFormat::I32' "I32 streams"
assert_contains "$probe" 'SampleFormat::U32' "U32 streams"
assert_contains "$probe" 'SampleFormat::F64' "F64 streams"
# ALSA always exposes a null "Discard" device first. Choosing it yields only
# silence, so the probe must prefer the first real endpoint.
assert_contains "$probe" 'Discard' "placeholder detection"

begin_test "the Ubuntu bootstrap joins the audio group"
# ALSA card enumeration silently skips devices the user cannot open; without
# the audio group every probe sees only the null device.
bootstrap=$(cat "$PROJECT_DIR/payload/ubuntu/bootstrap.sh")
assert_contains "$bootstrap" 'usermod -aG audio' "audio group membership"

begin_test "the Ubuntu bootstrap supplies the audio probe's native headers"
# cpal links ALSA through pkg-config; without libasound2-dev the probe build
# fails and the audio gate can never run.
bootstrap=$(cat "$PROJECT_DIR/payload/ubuntu/bootstrap.sh")
assert_contains "$bootstrap" 'libasound2-dev' "alsa development package"
# Direct hw access conflicts with PipeWire holding the capture device, so the
# default ALSA route must go through the Pulse plugin.
assert_contains "$bootstrap" 'libasound2-plugins' "alsa pulse plugin"
assert_contains "$bootstrap" 'type pulse' "default route"

begin_test "the emulated AMD64 binfmt preserves setuid credentials"
# Without the C flag sudo cannot raise its effective uid inside the container.
bootstrap=$(cat "$PROJECT_DIR/payload/ubuntu/bootstrap.sh")
assert_contains "$bootstrap" 'POFC' "credentials flag registered"

begin_test "the AMD64 container tolerates the base image's pre-existing UID 1000"
file="$PROJECT_DIR/payload/ubuntu/Dockerfile"
text=$(cat "$file")
# ubuntu:26.04 ships an "ubuntu" account at UID 1000. A plain useradd fails,
# while adopting another UID breaks the shared PulseAudio socket at
# /run/user/1000, so the pre-existing account must be removed first.
assert_contains "$text" 'id -u 1000' "detect the pre-existing account"
assert_contains "$text" 'userdel -r' "remove the pre-existing account"
assert_contains "$text" 'test -n "$FIVEOS_PUBLIC_KEY"' "reject an empty key"
# rustc SIGSEGVs under qemu-user on this host, so compiling the Rust probe in
# the image can never succeed. The container verifies capture with parecord.
assert_not_contains "$text" 'cargo build --release' "no QEMU-hosted rustc"
assert_not_contains "$text" 'COPY audio-probe' "no probe source in the image"

begin_test "the pipe creator always receives full control"
# CreateNamedPipe fails with ACCESS_DENIED when the DACL does not grant the
# calling user full control. The interactive agent runs as that user, not
# SYSTEM, so ReadWrite alone crashed it before it ever listened.
text=$(cat "$PROJECT_DIR/payload/windows/FiveOSBrokerCore.cs")
assert_not_contains "$text" "PipeAccessRights.ReadWrite" "no partial user rights"
assert_contains "$text" "PipeAccessRights.FullControl" "full user rights"

begin_test "the Windows target check parses as PowerShell"
# A statement block cannot appear inside a parenthesized expression; the
# inline "run, then read LASTEXITCODE" form fails to parse before any test.
text=$(cat "$PROJECT_DIR/payload/windows/target-check.ps1")
assert_not_contains "$text" '; $LASTEXITCODE)' "no statement block in expression"

begin_test "the Windows toolchain adopts a complete Build Tools tree without vswhere"
file="$PROJECT_DIR/payload/windows/toolchain.ps1"
text=$(cat "$file")
# A Build Tools installation made with --installPath does not always leave
# vswhere behind. Detection must therefore accept the compiler tree itself,
# otherwise every rerun starts a second installer over a complete install.
assert_contains "$text" 'Hostarm64\arm64\cl.exe' "arm64 compiler probe"
assert_contains "$text" 'Hostarm64\x64\cl.exe' "x64 compiler probe"
assert_contains "$text" "Test-BuildToolsReady" "readiness predicate"

begin_test "the architecture dispatcher uses usernames, not environment labels"
file="$PROJECT_DIR/payload/windows/FiveOSShell.cs"
text=$(cat "$file")
assert_contains "$text" "Environment.UserName" "username selection"
assert_contains "$text" "EncodedCommand" "lossless command transport"
assert_contains "$text" "CARGO_BUILD_TARGET" "default cargo target"
assert_contains "$text" "pwsh-" "per-arch powershell"
assert_contains "$text" "ArchitectureFor(Environment.UserName)" "username selection"

begin_test "the administrative broker is local, restricted, and bounded"
file="$PROJECT_DIR/payload/windows/FiveOSBrokerCore.cs"
text=$(cat "$file")
assert_contains "$text" "NamedPipeServerStream" "named pipe"
assert_contains "$text" "PipeAccessRule" "pipe ACL"
assert_contains "$text" "WaitForExit(timeout)" "deadline"
assert_contains "$text" "taskkill" "process tree termination"
assert_not_contains "$text" "TcpListener" "no network listener"

begin_test "the Ubuntu autoinstall is unattended and key-only"
file="$PROJECT_DIR/payload/ubuntu/user-data"
text=$(cat "$file")
assert_contains "$text" "autoinstall:" "autoinstall"
assert_contains "$text" "allow-pw: false" "no password SSH"
assert_contains "$text" "@@PUBLIC_KEY@@" "managed key placeholder"
assert_contains "$text" "@@LOCALE@@" "Japanese locale slot"
assert_contains "$text" "@@TIMEZONE@@" "timezone slot"

begin_test "the substituted autoinstall YAML parses"
if command -v ruby >/dev/null 2>&1; then
  temp=$(mktemp "${TMPDIR:-/tmp}/fiveos-user-data.XXXXXX")
  sed -e 's|@@LOCALE@@|ja_JP.UTF-8|' \
      -e 's|@@TIMEZONE@@|Asia/Tokyo|' \
      -e 's|@@HOSTNAME@@|fiveos-ubuntu|g' \
      -e 's|@@PASSWORD_HASH@@|$6$abc$def|' \
      -e 's|@@PUBLIC_KEY@@|ssh-ed25519 AAAATEST fiveos|' \
      "$PROJECT_DIR/payload/ubuntu/user-data" > "$temp"
  ruby -ryaml -e 'YAML.load_file(ARGV[0])' "$temp" >/dev/null 2>&1
  assert_status 0 $? "YAML parse"
  rm -f "$temp"
else
  : # ruby is a development host convenience, not a runtime dependency
fi

begin_test "the Ubuntu bootstrap provisions Docker, binfmt, locale, and audio"
file="$PROJECT_DIR/payload/ubuntu/bootstrap.sh"
text=$(cat "$file")
assert_contains "$text" "qemu-user-binfmt" "qemu binfmt"
assert_contains "$text" "systemd-binfmt" "binfmt service"
assert_contains "$text" "docker-ce" "docker engine"
assert_contains "$text" "locale-gen" "locale generation"
assert_contains "$text" "pipewire" "audio stack"
assert_contains "$text" "ufw allow from" "scoped firewall"

begin_test "the container is AMD64, persistent, and non-privileged"
file="$PROJECT_DIR/payload/ubuntu/Dockerfile"
text=$(cat "$file")
assert_contains "$text" "FROM --platform=linux/amd64 ubuntu:26.04" "amd64 base"
assert_contains "$text" "openssh-server" "sshd"
assert_contains "$text" "libasound2-plugins" "audio client libraries"
assert_not_contains "$text" "--privileged" "privileged"
assert_not_contains "$text" "docker" "no docker-in-docker"

begin_test "the startup document renderer refuses placeholders and secrets"
file="$PROJECT_DIR/lib/report.sh"
text=$(cat "$file")
assert_contains "$text" "_report_require" "core value validation"
assert_contains "$text" "atomic_write" "atomic publication"
assert_contains "$text" "redact_text" "redaction"

begin_test "the shutdown script never removes persistent resources"
file="$PROJECT_DIR/5os-down.sh"
text=$(cat "$file")
assert_not_contains "$text" "docker rm" "container removal"
assert_not_contains "$text" "rm -rf" "recursive deletion"
assert_not_contains "$text" "shutdown -h now" "host shutdown"
assert_not_contains "$text" "vmrun\" -T fusion stop" "legacy vmrun spelling"

finish_tests
