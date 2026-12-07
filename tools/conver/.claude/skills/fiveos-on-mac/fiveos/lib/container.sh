#!/bin/bash
# Persistent Ubuntu AMD64 container primitives.
#
# All operations run inside the Ubuntu VM through its SSH alias. The container
# is never removed or recreated by ordinary startup or shutdown.

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi
if ! command -v ssh_run >/dev/null 2>&1; then
  . "$(dirname "${BASH_SOURCE[0]}")/sshcfg.sh"
fi

container_running() {
  alias_name=$1
  name=$2
  value=$(ssh_run "$alias_name" "docker inspect -f '{{.State.Running}}' $name 2>/dev/null" 2>/dev/null || true)
  [ "$value" = "true" ]
}

container_exists() {
  alias_name=$1
  name=$2
  ssh_run "$alias_name" "docker inspect $name >/dev/null 2>&1" >/dev/null 2>&1
}

container_start() {
  alias_name=$1
  name=$2
  ssh_run "$alias_name" "docker start $name >/dev/null" >/dev/null 2>&1
}

container_stop() {
  alias_name=$1
  name=$2
  ssh_run "$alias_name" "docker stop --time 30 $name >/dev/null" >/dev/null 2>&1
}
# Fast shutdown: one second of grace, then the daemon's SIGKILL fallback.
container_stop_fast() {
  alias_name=$1
  name=$2
  ssh_run "$alias_name" "docker stop --time 1 $name >/dev/null" >/dev/null 2>&1
}

container_digest() {
  alias_name=$1
  image=$2
  value=$(ssh_run "$alias_name" "docker image inspect -f '{{index .RepoDigests 0}}' $image 2>/dev/null" 2>/dev/null || true)
  if [ -z "$value" ] || [ "$value" = "<no value>" ]; then
    value=$(ssh_run "$alias_name" "docker image inspect -f '{{.Id}}' $image 2>/dev/null" 2>/dev/null || true)
  fi
  printf '%s' "$value"
}

container_binfmt_ok() {
  alias_name=$1
  # The fixed-binary flag (F) is the Docker requirement. The standard Ubuntu
  # qemu-user-static registration uses POF; the credentials flag (C) is not
  # part of that registration and is not required for Docker emulation.
  ssh_run "$alias_name" \
    "test -f /proc/sys/fs/binfmt_misc/qemu-x86_64 && grep -q '^enabled' /proc/sys/fs/binfmt_misc/qemu-x86_64 && grep -q 'flags:.*F' /proc/sys/fs/binfmt_misc/qemu-x86_64" \
    >/dev/null 2>&1
}

container_identity() {
  alias_name=$1
  name=$2
  ssh_run "$alias_name" "docker inspect -f '{{.Id}} {{.Config.Image}} {{.State.Running}}' $name 2>/dev/null" 2>/dev/null || true
}

# The AMD64 context captures through /dev/snd; a container created before the
# device was passed must be recreated. The home volume keeps user state.
container_has_audio_device() {
  alias_name=$1
  name=$2
  ssh_run "$alias_name" \
    "docker inspect -f '{{range .HostConfig.Devices}}{{.PathOnHost}} {{end}}' $name 2>/dev/null | grep -q /dev/snd" \
    >/dev/null 2>&1
}

container_pull() {
  alias_name=$1
  image=$2
  ssh_run "$alias_name" "docker pull --platform linux/amd64 $image" >/dev/null 2>&1
}

container_build() {
  alias_name=$1
  tag=$2
  directory=$3
  public_key=$4
  quoted_key=$(quote_sh "$public_key")
  # The first build compiles every layer under QEMU emulation and regularly
  # exceeds an hour. The default SSH budget would kill it midway.
  container_build_timeout=5400
  FIVEOS_SSH_TIMEOUT=$container_build_timeout ssh_run "$alias_name" \
    "docker build --platform linux/amd64 --build-arg FIVEOS_PUBLIC_KEY=$quoted_key -t $tag $directory" \
    >/dev/null 2>&1
}

container_run_persistent() {
  alias_name=$1
  name=$2
  image=$3
  publish=$4
  volume=$5
  pulse_dir=$6
  pulse_mount=""
  if [ -n "$pulse_dir" ]; then
    pulse_mount="-v $pulse_dir:$pulse_dir"
  fi
  ssh_run "$alias_name" \
    "docker run -d --name $name --restart unless-stopped -p $publish:22 --device /dev/snd --group-add audio -v $volume:/home/fiveos $pulse_mount $image" \
    >/dev/null 2>&1
}

container_ensure() {
  alias_name=$1
  name=$2
  image=$3
  publish=$4
  volume=$5
  pulse_dir=$6

  if container_exists "$alias_name" "$name" && ! container_has_audio_device "$alias_name" "$name"; then
    ssh_run "$alias_name" "docker rm -f $name" >/dev/null 2>&1 || return 5
  fi
  if container_running "$alias_name" "$name"; then
    return 0
  fi
  if container_exists "$alias_name" "$name"; then
    if ! container_running "$alias_name" "$name"; then
      container_start "$alias_name" "$name" || return 5
    fi
    attempt=0
    while [ "$attempt" -lt 30 ]; do
      container_running "$alias_name" "$name" && return 0
      attempt=$((attempt + 1))
      sleep 1
    done
    return 5
  fi
  container_run_persistent "$alias_name" "$name" "$image" "$publish" "$volume" "$pulse_dir" || return 5
  attempt=0
  while [ "$attempt" -lt 30 ]; do
    container_running "$alias_name" "$name" && return 0
    attempt=$((attempt + 1))
    sleep 1
  done
  return 5
}
