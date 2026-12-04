#!/bin/bash
# Contracts for lib/sshcfg.sh.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"
. "$LIB_DIR/sshcfg.sh"

ssh_fixture() {
  home=$(new_test_home)
  state_init "$home" "1.0.0" >/dev/null 2>&1
  state_set "$home" '.network.windows_ip' '172.16.250.10' >/dev/null
  state_set "$home" '.network.ubuntu_ip' '172.16.250.11' >/dev/null
  state_set "$home" '.ssh.aliases.win_arm64' 'fiveos-win-arm64' >/dev/null
  state_set "$home" '.ssh.aliases.win_amd64' 'fiveos-win-amd64' >/dev/null
  state_set "$home" '.ssh.aliases.ubuntu_arm64' 'fiveos-ubuntu-arm64' >/dev/null
  state_set "$home" '.ssh.aliases.ubuntu_amd64' 'fiveos-ubuntu-amd64' >/dev/null
  state_set "$home" '.ssh.key_path' "$home/keys/id_ed25519_fiveos" >/dev/null
  state_set "$home" '.ssh.known_hosts' "$home/ssh/known_hosts" >/dev/null
  FIVEOS_HOME="$home"
  export FIVEOS_HOME
  printf '%s\n' "$home"
}

begin_test "key generation is private and idempotent"
home=$(ssh_fixture)
ssh_key_ensure "$home"
assert_status 0 $? "key generate"
key="$home/keys/id_ed25519_fiveos"
assert_file_exists "$key"
assert_file_exists "$key.pub"
assert_mode 600 "$key" "key mode"
first=$(sha256_file "$key")
ssh_key_ensure "$home"
assert_eq "$first" "$(sha256_file "$key")" "key must not be replaced"
cleanup_test_home "$home"

begin_test "managed SSH config encodes all four real entry points"
home=$(ssh_fixture)
ssh_config_render "$home"
assert_status 0 $? "render"
config="$home/ssh/config"
assert_file_exists "$config"
text=$(cat "$config")
assert_contains "$text" "Host fiveos-win-arm64" "win arm"
assert_contains "$text" "Host fiveos-win-amd64" "win amd"
assert_contains "$text" "Host fiveos-ubuntu-arm64" "ubuntu arm"
assert_contains "$text" "Host fiveos-ubuntu-amd64" "ubuntu amd"
assert_contains "$text" "HostName 172.16.250.10" "windows address"
assert_contains "$text" "HostName 172.16.250.11" "ubuntu address"
assert_contains "$text" "ProxyJump fiveos-ubuntu-arm64" "container jump"
assert_contains "$text" "StrictHostKeyChecking yes" "strict host keys"
assert_contains "$text" "IdentitiesOnly yes" "identity isolation"
cleanup_test_home "$home"

begin_test "the include is added once, preserves existing content, and backs up"
home=$(ssh_fixture)
user_config="$home/user-ssh-config"
printf 'Host github.com\n  User git\n' > "$user_config"
FIVEOS_SSH_CONFIG="$user_config"
FIVEOS_SSH_MANAGED_CONFIG="$home/ssh/config"
export FIVEOS_SSH_CONFIG FIVEOS_SSH_MANAGED_CONFIG
ssh_config_include_install "$home"
assert_status 0 $? "include install"
assert_file_exists "$user_config.bak"
assert_eq "Include $home/ssh/config" "$(head -1 "$user_config")" "include first"
assert_contains "$(cat "$user_config")" "Host github.com" "existing preserved"
ssh_config_include_install "$home"
assert_eq "1" "$(grep -c '^Include ' "$user_config")" "include not duplicated"
unset FIVEOS_SSH_CONFIG FIVEOS_SSH_MANAGED_CONFIG
cleanup_test_home "$home"

begin_test "an unmanaged conflicting alias fails without modifying the file"
home=$(ssh_fixture)
user_config="$home/user-ssh-config"
printf 'Host fiveos-win-arm64\n  HostName 10.0.0.9\n' > "$user_config"
before=$(sha256_file "$user_config")
FIVEOS_SSH_CONFIG="$user_config"
FIVEOS_SSH_MANAGED_CONFIG="$home/ssh/config"
export FIVEOS_SSH_CONFIG FIVEOS_SSH_MANAGED_CONFIG
ssh_config_include_install "$home" >/dev/null 2>&1
status=$?
unset FIVEOS_SSH_CONFIG FIVEOS_SSH_MANAGED_CONFIG
assert_status 4 "$status" "conflict status"
assert_eq "$before" "$(sha256_file "$user_config")" "file untouched"
cleanup_test_home "$home"

begin_test "known_hosts append is idempotent"
home=$(ssh_fixture)
fake=$(new_fake_bin)
cat > "$fake/ssh-keyscan" <<'EOF'
#!/bin/bash
echo "172.16.250.11 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAITESTKEY"
EOF
chmod +x "$fake/ssh-keyscan"
old_path=$PATH
PATH="$fake:$PATH"
FIVEOS_SSH_KEYSCAN="$fake/ssh-keyscan"
export FIVEOS_SSH_KEYSCAN PATH
ssh_known_hosts_add "$home" 172.16.250.11 22
assert_status 0 $? "first add"
ssh_known_hosts_add "$home" 172.16.250.11 22
assert_status 0 $? "second add"
assert_eq "1" "$(grep -c 'ssh-ed25519' "$home/ssh/known_hosts")" "one entry"
PATH=$old_path
unset FIVEOS_SSH_KEYSCAN
cleanup_test_home "$home"

begin_test "a container host key is recorded through the jump host"
home=$(ssh_fixture)
fake=$(new_fake_bin)
cat > "$fake/ssh" <<'EOF'
#!/bin/bash
echo "127.0.0.1 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAITESTKEY"
exit 0
EOF
chmod +x "$fake/ssh"
FIVEOS_SSH="$fake/ssh"
export FIVEOS_SSH
ssh_known_hosts_add_via "$home" fiveos-ubuntu-arm64 127.0.0.1 2222
assert_status 0 $? "via jump"
assert_contains "$(cat "$home/ssh/known_hosts")" "[127.0.0.1]:2222 ssh-ed25519" "port-qualified entry"
unset FIVEOS_SSH
cleanup_test_home "$home"

begin_test "ssh_run passes the command as one argument after --"
home=$(ssh_fixture)
fake=$(new_fake_bin)
log="$home/ssh-args"
cat > "$fake/ssh" <<EOF
#!/bin/bash
printf '%s\n' "\$@" > "$log"
exit 0
EOF
chmod +x "$fake/ssh"
FIVEOS_SSH="$fake/ssh"
export FIVEOS_SSH
ssh_run fiveos-win-arm64 'Write-Output "a b"'
assert_status 0 $? "ssh run"
assert_contains "$(cat "$log")" "--" "argument separator"
assert_eq 'Write-Output "a b"' "$(tail -1 "$log")" "command preserved"
unset FIVEOS_SSH
cleanup_test_home "$home"

finish_tests
