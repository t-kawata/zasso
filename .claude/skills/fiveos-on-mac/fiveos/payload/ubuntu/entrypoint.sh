#!/bin/sh
# Container entrypoint: generate host keys once, then run sshd in the foreground.
set -eu

ssh-keygen -A
mkdir -p /run/sshd
mkdir -p /home/fiveos
chown -R 1000:1000 /home/fiveos 2>/dev/null || true
exec /usr/sbin/sshd -D -e
