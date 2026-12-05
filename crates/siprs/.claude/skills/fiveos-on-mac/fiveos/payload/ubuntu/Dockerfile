# Persistent Ubuntu 26.04 AMD64 development userland.
# Built on the ARM64 VM with --platform linux/amd64 under QEMU user emulation.

FROM --platform=linux/amd64 ubuntu:26.04

ARG FIVEOS_PUBLIC_KEY
ARG NODE_VERSION=26.13.1
ARG RUSTUP_VERSION=1.29.3

ENV DEBIAN_FRONTEND=noninteractive \
    LANG=ja_JP.UTF-8 \
    LC_ALL=ja_JP.UTF-8 \
    PULSE_SERVER=unix:/run/user/1000/pulse/native \
    XDG_RUNTIME_DIR=/run/user/1000 \
    PATH=/opt/fiveos/tools/node/bin:/opt/fiveos/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

RUN apt-get update && apt-get install -y --no-install-recommends \
        openssh-server sudo build-essential git curl ca-certificates \
        cmake ninja-build pkg-config locales fonts-noto-cjk \
        rustc cargo rustfmt rust-clippy \
        libssl-dev uuid-dev libclang-dev \
        pulseaudio-utils alsa-utils libasound2-plugins libasound2-dev \
        xz-utils ca-certificates && \
    locale-gen ja_JP.UTF-8 && \
    rm -rf /var/lib/apt/lists/*

RUN test -n "$FIVEOS_PUBLIC_KEY" && \
    if id -u 1000 >/dev/null 2>&1; then \
        userdel -r "$(id -nu 1000)" 2>/dev/null || true; \
    fi && \
    useradd -m -u 1000 -s /bin/bash fiveos && \
    printf 'fiveos ALL=(ALL) NOPASSWD:ALL\n' > /etc/sudoers.d/90-fiveos && \
    chmod 440 /etc/sudoers.d/90-fiveos && \
    mkdir -p /home/fiveos/.ssh /run/sshd && \
    printf '%s\n' "$FIVEOS_PUBLIC_KEY" > /home/fiveos/.ssh/authorized_keys && \
    chmod 700 /home/fiveos/.ssh && chmod 600 /home/fiveos/.ssh/authorized_keys && \
    chown -R fiveos:fiveos /home/fiveos/.ssh

RUN printf 'PasswordAuthentication no\nPermitRootLogin no\nPubkeyAuthentication yes\nUsePAM yes\nSetEnv PULSE_SERVER=unix:/run/user/1000/pulse/native XDG_RUNTIME_DIR=/run/user/1000\n' \
        > /etc/ssh/sshd_config.d/60-fiveos.conf

RUN set -eux; \
    url="https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-linux-x64.tar.xz"; \
    curl -fsSL "$url" -o /tmp/node.tar.xz; \
    curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt" -o /tmp/SHASUMS256.txt; \
    expected=$(awk -v f="node-v$NODE_VERSION-linux-x64.tar.xz" '$2==f {print $1}' /tmp/SHASUMS256.txt); \
    actual=$(sha256sum /tmp/node.tar.xz | awk '{print $1}'); \
    [ "$expected" = "$actual" ]; \
    mkdir -p /opt/fiveos/tools/node; \
    tar -xJf /tmp/node.tar.xz -C /opt/fiveos/tools/node --strip-components=1; \
    ln -s /opt/fiveos/tools/node/bin/node /usr/local/bin/node; \
    ln -s /opt/fiveos/tools/node/bin/npm /usr/local/bin/npm; \
    ln -s /opt/fiveos/tools/node/bin/npx /usr/local/bin/npx; \
    rm -f /tmp/node.tar.xz /tmp/SHASUMS256.txt

COPY entrypoint.sh /usr/local/bin/fiveos-entrypoint
COPY bin/target-check.sh /opt/fiveos/bin/target-check.sh
# rustc cannot run inside this image: the ARM64 host emulates x86_64 with
# qemu-user, and rustc segfaults there. Audio capture is verified with parecord
# from the same PulseAudio socket the image already carries libraries for.
RUN chmod +x /usr/local/bin/fiveos-entrypoint /opt/fiveos/bin/target-check.sh && \
    chown -R fiveos:fiveos /opt/fiveos

EXPOSE 22
CMD ["/usr/local/bin/fiveos-entrypoint"]
