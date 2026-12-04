#!/bin/bash
# Contracts for the sudo-based host automation.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/host.sh"

begin_test "passwordless sudo is detected without prompting"
fake=$(new_fake_bin)
cat > "$fake/sudo" <<'EOF'
#!/bin/bash
if [ "$1" = "-n" ] && [ "$2" = "true" ]; then exit 0; fi
exit 0
EOF
chmod +x "$fake/sudo"
old_path=$PATH
PATH="$fake:$PATH"
export PATH
host_sudo_ok
assert_status 0 $? "sudo ok"
PATH=$old_path
export PATH
cleanup_test_home "$fake"

begin_test "noninteractive without sudo authorization is a user action"
fake=$(new_fake_bin)
cat > "$fake/sudo" <<'EOF'
#!/bin/bash
exit 1
EOF
chmod +x "$fake/sudo"
old_path=$PATH
PATH="$fake:$PATH"
FIVEOS_INTERACTIVE=0
export PATH FIVEOS_INTERACTIVE
host_sudo_prepare >/dev/null 2>&1
assert_status 3 $? "sudo required"
PATH=$old_path
unset FIVEOS_INTERACTIVE
cleanup_test_home "$fake"

begin_test "BlackHole installation is automatic when sudo is ready"
fake=$(new_fake_bin)
log="$fake/calls"
cat > "$fake/sudo" <<EOF
#!/bin/bash
printf 'sudo %s\n' "\$*" >> "$log"
exit 0
EOF
cat > "$fake/brew" <<EOF
#!/bin/bash
printf 'brew %s\n' "\$*" >> "$log"
exit 0
EOF
cat > "$fake/launchctl" <<EOF
#!/bin/bash
printf 'launchctl %s\n' "\$*" >> "$log"
exit 0
EOF
chmod +x "$fake/sudo" "$fake/brew" "$fake/launchctl"
old_path=$PATH
PATH="$fake:$PATH"
FIVEOS_INTERACTIVE=0
export PATH FIVEOS_INTERACTIVE
host_install_blackhole
assert_status 0 $? "blackhole install"
assert_contains "$(cat "$log")" "brew install --cask blackhole-2ch" "brew cask"
assert_contains "$(cat "$log")" "launchctl kickstart -k system/com.apple.audio.coreaudiod" "coreaudio reload"
PATH=$old_path
unset FIVEOS_INTERACTIVE
cleanup_test_home "$fake"

begin_test "a missing DMG is not treated as installed"
host_install_fusion_from_dmg "/nonexistent/fiveos.dmg" >/dev/null 2>&1
assert_status 1 $? "missing dmg"

finish_tests
