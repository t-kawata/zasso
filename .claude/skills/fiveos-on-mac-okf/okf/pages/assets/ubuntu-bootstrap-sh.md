---
type: "Procedure"
title: "payload/ubuntu/bootstrap.sh"
description: "Execution asset shipped with the FiveOS bundle: payload/ubuntu/bootstrap.sh."
sources: 
  - resource: "payload/ubuntu/bootstrap.sh"
    id: "exec-asset-ubuntu-bootstrap-sh"
    title: "payload/ubuntu/bootstrap.sh"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-asset-kind: "text"
x-asset-path: "payload/ubuntu/bootstrap.sh"
x-asset-sha256: "0bbe6bd6dddd26b518cd7d792afd75de7ef45d7ad09ac80f1e810d2334b68124"
x-content-sha256: "1a429221d2130deb630be514c5c20567ff8def62896ff5ad19a6320350e33b18"
x-requires: [pages/fiveos-readme/files]
x-source-span: "1-187"
x-topic: "assets"
---
## payload/ubuntu/bootstrap.sh

Execution asset shipped with the FiveOS bundle: payload/ubuntu/bootstrap.sh.

- role: Procedure
- governing concept: [Files](../fiveos-readme/files.md) (pages/fiveos-readme/files)
- asset hash: `0bbe6bd6dddd26b518cd7d792afd75de7ef45d7ad09ac80f1e810d2334b68124`
- source span: lines 1-187

```bash
#!/bin/bash
# FiveOS Ubuntu 26.04 ARM64 bootstrap.
#
# Run as the fiveos user over SSH. Idempotent. It never removes user data and
# never changes the host Mac.

set -eu

export DEBIAN_FRONTEND=noninteractive
export FIVEOS_NODE_VERSION=${FIVEOS_NODE_VERSION:-26.13.1}
export FIVEOS_TZ=${FIVEOS_TZ:-Asia/Tokyo}
export FIVEOS_JA_LOCALE=${FIVEOS_JA_LOCALE:-ja_JP.UTF-8}
export FIVEOS_HOST_IP=${FIVEOS_HOST_IP:-}
export FIVEOS_STATIC_IP=${FIVEOS_STATIC_IP:-}
FIVEOS_PREFIX=${FIVEOS_PREFIX:-24}

SUDO="sudo"
if [ "$(id -u)" -eq 0 ]; then
  SUDO=""
fi

log() { printf '[fiveos-ubuntu] %s\n' "$*" >&2; }

$SUDO mkdir -p /opt/fiveos/bin /opt/fiveos/tools /opt/fiveos/src /opt/fiveos/state
$SUDO chown -R "$(id -u):$(id -g)" /opt/fiveos

# archive.ubuntu.com resolves to a rotating set of addresses; on this NAT
# some of them are unreachable. The official ports mirror is reliable for
# arm64 and carries the same signed suites.
if [ "$(dpkg --print-architecture)" = "arm64" ]; then
  if [ -f /etc/apt/sources.list.d/ubuntu.sources ]; then
    $SUDO sed -i 's|http://archive.ubuntu.com/ubuntu/|http://ports.ubuntu.com/ubuntu-ports/|g; s|http://security.ubuntu.com/ubuntu/|http://ports.ubuntu.com/ubuntu-ports/|g' /etc/apt/sources.list.d/ubuntu.sources || true
  fi
fi

log "Installing base packages"
$SUDO apt-get update -qq
$SUDO apt-get install -y -qq \
  build-essential git curl ca-certificates gnupg lsb-release \
  cmake ninja-build pkg-config xz-utils rsync \
  locales fonts-noto-cjk \
  qemu-user qemu-user-binfmt binfmt-support \
  libssl-dev uuid-dev libclang-dev \
  libasound2-dev libasound2-plugins \
  pipewire pipewire-pulse wireplumber pulseaudio-utils \
  ufw openssh-server >/dev/null

log "Configuring Docker Engine"
if ! command -v docker >/dev/null 2>&1; then
  $SUDO install -m 0755 -d /etc/apt/keyrings
  if [ ! -f /etc/apt/keyrings/docker.gpg ]; then
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
      | $SUDO gpg --dearmor -o /etc/apt/keyrings/docker.gpg
    $SUDO chmod a+r /etc/apt/keyrings/docker.gpg
  fi
  codename=$(. /etc/os-release && printf '%s' "$VERSION_CODENAME")
  printf 'deb [arch=arm64 signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu %s stable\n' "$codename" \
    | $SUDO tee /etc/apt/sources.list.d/docker.list >/dev/null
  $SUDO apt-get update -qq
  if ! $SUDO apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin >/dev/null 2>&1; then
    log "Docker CE unavailable; falling back to Ubuntu docker.io"
    $SUDO apt-get install -y -qq docker.io >/dev/null
  fi
fi
$SUDO systemctl enable --now docker >/dev/null 2>&1 || true
$SUDO usermod -aG docker "$(id -un)" >/dev/null 2>&1 || true
$SUDO usermod -aG audio,video "$(id -un)" >/dev/null 2>&1 || true

log "Verifying QEMU binfmt persistence"
if ! grep -q '^enabled' /proc/sys/fs/binfmt_misc/qemu-x86_64 2>/dev/null; then
  $SUDO systemctl restart systemd-binfmt >/dev/null 2>&1 || true
fi
# Setuid binaries (sudo) only gain root when the interpreter honors guest
# credentials. The distribution registration usually omits the C flag.
if ! grep -q '^flags:.*C' /proc/sys/fs/binfmt_misc/qemu-x86_64 2>/dev/null; then
  log "Registering credential-preserving x86_64 emulation"
  printf '%s\n' ':qemu-x86_64:M::\x7f\x45\x4c\x46\x02\x01\x01\x00\x00\x00\x00\x00\x00\x00\x00\x00\x02\x00\x3e\x00:\xff\xff\xff\xff\xff\xfe\xfe\xfc\xff\xff\xff\xff\xff\xff\xff\xff\xfe\xff\xff\xff:/usr/bin/qemu-x86_64:POFC' \
    | $SUDO tee /etc/binfmt.d/qemu-x86_64.conf >/dev/null
  echo -1 | $SUDO tee /proc/sys/fs/binfmt_misc/qemu-x86_64 >/dev/null 2>&1 || true
  $SUDO systemctl restart systemd-binfmt >/dev/null 2>&1 || true
fi

log "Installing Node.js $FIVEOS_NODE_VERSION"
node_root=/opt/fiveos/tools/node
if [ ! -x "$node_root/bin/node" ]; then
  tmp=$(mktemp -d)
  base="https://nodejs.org/dist/v$FIVEOS_NODE_VERSION"
  curl -fsSL "$base/node-v$FIVEOS_NODE_VERSION-linux-arm64.tar.xz" -o "$tmp/node.tar.xz"
  curl -fsSL "$base/SHASUMS256.txt" -o "$tmp/SHASUMS256.txt"
  expected=$(awk -v f="node-v$FIVEOS_NODE_VERSION-linux-arm64.tar.xz" '$2==f {print $1}' "$tmp/SHASUMS256.txt")
  actual=$(sha256sum "$tmp/node.tar.xz" | awk '{print $1}')
  [ "$expected" = "$actual" ] || { log "Node checksum mismatch"; rm -rf "$tmp"; exit 1; }
  $SUDO mkdir -p "$node_root"
  $SUDO tar -xJf "$tmp/node.tar.xz" -C "$node_root" --strip-components=1
  rm -rf "$tmp"
fi
$SUDO ln -sf "$node_root/bin/node" /usr/local/bin/node
$SUDO ln -sf "$node_root/bin/npm" /usr/local/bin/npm
$SUDO ln -sf "$node_root/bin/npx" /usr/local/bin/npx

log "Installing Rust stable"
rust_root=/opt/fiveos/tools/rust
if [ ! -x "$rust_root/cargo/bin/cargo" ]; then
  tmp=$(mktemp -d)
  url="https://static.rust-lang.org/rustup/dist/aarch64-unknown-linux-gnu/rustup-init"
  curl -fsSL "$url" -o "$tmp/rustup-init"
  curl -fsSL "$url.sha256" -o "$tmp/rustup-init.sha256"
  expected=$(awk '{print $1}' "$tmp/rustup-init.sha256")
  actual=$(sha256sum "$tmp/rustup-init" | awk '{print $1}')
  [ "$expected" = "$actual" ] || { log "rustup checksum mismatch"; rm -rf "$tmp"; exit 1; }
  chmod +x "$tmp/rustup-init"
  CARGO_HOME="$rust_root/cargo" RUSTUP_HOME="$rust_root/rustup" \
    "$tmp/rustup-init" -y --no-modify-path --default-toolchain stable \
    -c rustfmt -c clippy >/dev/null
  rm -rf "$tmp"
fi
$SUDO ln -sf "$rust_root/cargo/bin/cargo" /usr/local/bin/cargo
$SUDO ln -sf "$rust_root/cargo/bin/rustc" /usr/local/bin/rustc
$SUDO ln -sf "$rust_root/cargo/bin/rustup" /usr/local/bin/rustup
$SUDO ln -sf "$rust_root/cargo/bin/rustfmt" /usr/local/bin/rustfmt
$SUDO ln -sf "$rust_root/cargo/bin/clippy-driver" /usr/local/bin/clippy-driver

log "Configuring Japanese locale and timezone"
$SUDO locale-gen "$FIVEOS_JA_LOCALE" >/dev/null 2>&1 || true
$SUDO update-locale LANG="$FIVEOS_JA_LOCALE" >/dev/null 2>&1 || true
$SUDO timedatectl set-timezone "$FIVEOS_TZ" >/dev/null 2>&1 || true

log "Starting PipeWire user services"
# PipeWire owns the HDA capture device. Direct hw access from another process
# fails as "temporarily busy"; routing the ALSA default through Pulse shares it.
$SUDO tee /etc/asound.conf >/dev/null <<'EOF'
pcm.!default {
    type pulse
}
ctl.!default {
    type pulse
}
EOF
$SUDO loginctl enable-linger "$(id -un)" >/dev/null 2>&1 || true
systemctl --user enable --now pipewire pipewire-pulse wireplumber >/dev/null 2>&1 || true

log "Configuring SSH environment"
$SUDO tee /etc/ssh/sshd_config.d/60-fiveos.conf >/dev/null <<'EOF'
PasswordAuthentication no
PermitRootLogin no
SetEnv PULSE_SERVER=unix:/run/user/1000/pulse/native XDG_RUNTIME_DIR=/run/user/1000 CARGO_HOME=/opt/fiveos/tools/rust/cargo RUSTUP_HOME=/opt/fiveos/tools/rust/rustup
EOF
$SUDO tee /etc/profile.d/90-fiveos.sh >/dev/null <<'EOF'
export CARGO_HOME=/opt/fiveos/tools/rust/cargo
export RUSTUP_HOME=/opt/fiveos/tools/rust/rustup
export PATH=/opt/fiveos/tools/rust/cargo/bin:/opt/fiveos/tools/node/bin:$PATH
EOF
$SUDO systemctl reload ssh >/dev/null 2>&1 || $SUDO systemctl reload sshd >/dev/null 2>&1 || true

if [ -n "$FIVEOS_STATIC_IP" ] && [ -n "$FIVEOS_HOST_IP" ] && [ "${FIVEOS_DEFER_STATIC_IP:-0}" != "1" ]; then
  log "Applying static host-only address $FIVEOS_STATIC_IP/$FIVEOS_PREFIX"
  host_prefix=$(printf '%s' "$FIVEOS_HOST_IP" | awk -F. '{print $1"."$2"."$3}')
  iface=$(ip -4 -o addr show | awk -v p="$host_prefix." '$4 ~ "^"p {print $2; exit}')
  if [ -n "$iface" ]; then
    $SUDO tee /etc/netplan/90-fiveos.yaml >/dev/null <<EOF
network:
  version: 2
  ethernets:
    $iface:
      dhcp4: false
      addresses: [$FIVEOS_STATIC_IP/$FIVEOS_PREFIX]
EOF
    $SUDO chmod 600 /etc/netplan/90-fiveos.yaml
    $SUDO netplan apply >/dev/null 2>&1 || true
  else
    log "WARNING: no interface found in $host_prefix.0/$FIVEOS_PREFIX; keeping DHCP"
  fi
fi

if [ -n "$FIVEOS_HOST_IP" ]; then
  subnet=$(printf '%s' "$FIVEOS_HOST_IP" | awk -F. '{print $1"."$2"."$3".0/24"}')
  $SUDO ufw allow from "$subnet" to any port 22 proto tcp >/dev/null 2>&1 || true
  $SUDO ufw --force enable >/dev/null 2>&1 || true
fi

cat > /opt/fiveos/state/bootstrap.json <<EOF
{"platform":"ubuntu-arm64","node":"$FIVEOS_NODE_VERSION","rust":"stable","locale":"$FIVEOS_JA_LOCALE","timezone":"$FIVEOS_TZ","completed_at":"$(date -u +%Y-%m-%dT%H:%M:%SZ)"}
EOF
chmod 600 /opt/fiveos/state/bootstrap.json

log "Bootstrap complete"
printf 'RESULT=ok\n'
```

[^exec-asset-ubuntu-bootstrap-sh]

[^exec-asset-ubuntu-bootstrap-sh]: payload/ubuntu/bootstrap.sh — lines 1-187.
