#!/bin/bash
# Contracts for lib/report.sh.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"
. "$LIB_DIR/state.sh"
. "$LIB_DIR/report.sh"

fixture_manifest() {
  home=$(new_test_home)
  state_init "$home" "1.0.0" >/dev/null 2>&1
  state_set "$home" '.installation_id' '11111111-2222-3333-4444-555555555555' >/dev/null
  state_set "$home" '.host.model' 'Mac14,13' >/dev/null
  state_set "$home" '.host.macos' '26.5.2' >/dev/null
  state_set "$home" '.host.arch' 'arm64' >/dev/null
  state_set "$home" '.fusion.version' '26H1u1' >/dev/null
  state_set "$home" '.fusion.build' '25689522' >/dev/null
  state_set "$home" '.network.windows_ip' '172.16.250.10' >/dev/null
  state_set "$home" '.network.ubuntu_ip' '172.16.250.11' >/dev/null
  state_set "$home" '.ssh.aliases.win_arm64' 'fiveos-win-arm64' >/dev/null
  state_set "$home" '.ssh.aliases.win_amd64' 'fiveos-win-amd64' >/dev/null
  state_set "$home" '.ssh.aliases.ubuntu_arm64' 'fiveos-ubuntu-arm64' >/dev/null
  state_set "$home" '.ssh.aliases.ubuntu_amd64' 'fiveos-ubuntu-amd64' >/dev/null
  state_set "$home" '.tools.macos.node' '26.5.0' >/dev/null
  state_set "$home" '.tools.windows.pwsh' '7.7.0' >/dev/null
  state_set "$home" '.tools.ubuntu.node' '26.13.1' >/dev/null
  state_set "$home" '.container.name' 'fiveos-amd64-dev' >/dev/null
  state_set "$home" '.container.image' 'fiveos-amd64-dev:1' >/dev/null
  state_set "$home" '.container.digest' 'sha256:abcdef' >/dev/null
  state_set "$home" '.audio.route' 'virtual loopback BlackHole 2ch' >/dev/null
  state_set "$home" '.audio.approvals.note' 'password=hunter2' >/dev/null
  state_set "$home" '.gates.overall' 'ready' >/dev/null
  state_stage_set "$home" 'S14' 'ready' '{"gates":"passed"}' >/dev/null
  printf '%s\n' "$home"
}

begin_test "the startup document contains all 17 required sections"
home=$(fixture_manifest)
out=$(report_render "$home")
status=$?
assert_status 0 "$status" "render status"
for heading in \
  "1. Readiness" "2. Topology" "3. SSH" "4. Identity" "5. Execution" \
  "6. Versions" "7. Source" "8. Examples" "9. Quoting" "10. Package" \
  "11. Architecture" "12. Upgrade" "13. Audio" "14. Persistence" \
  "15. Operations" "16. Limitations" "17. Command"; do
  assert_contains "$out" "$heading" "section $heading"
done
cleanup_test_home "$home"

begin_test "the document is concrete, not a template"
home=$(fixture_manifest)
out=$(report_render "$home")
assert_contains "$out" "ssh fiveos-win-arm64" "win arm command"
assert_contains "$out" "ssh fiveos-win-amd64" "win amd command"
assert_contains "$out" "ssh fiveos-ubuntu-arm64" "ubuntu arm command"
assert_contains "$out" "ssh fiveos-ubuntu-amd64" "ubuntu amd command"
assert_contains "$out" "172.16.250.10" "windows address"
assert_contains "$out" "26H1u1" "fusion version"
assert_not_contains "$out" "WINDOWS_VM_IP" "placeholder address"
assert_not_contains "$out" "<username>" "placeholder user"
assert_not_contains "$out" "your-container-name" "placeholder container"
cleanup_test_home "$home"

begin_test "the document never includes a secret"
home=$(fixture_manifest)
out=$(report_render "$home")
assert_not_contains "$out" "hunter2" "secret leaked"
cleanup_test_home "$home"

begin_test "an incomplete manifest is refused instead of rendered with holes"
home=$(new_test_home)
state_init "$home" "1.0.0" >/dev/null 2>&1
report_render "$home" >/dev/null 2>&1
assert_status 6 $? "incomplete manifest status"
cleanup_test_home "$home"

begin_test "publishing writes the Markdown and readiness report atomically"
home=$(fixture_manifest)
report_publish "$home" >/dev/null
assert_status 0 $? "publish status"
assert_file_exists "$home/state/FIVEOS_USAGE.md"
assert_file_exists "$home/state/readiness.json"
assert_mode 600 "$home/state/FIVEOS_USAGE.md" "document mode"
assert_mode 600 "$home/state/readiness.json" "report mode"
assert_eq "ready" "$(jq -r '.overall' "$home/state/readiness.json")" "overall"
assert_eq "11111111-2222-3333-4444-555555555555" \
  "$(jq -r '.installation_id' "$home/state/readiness.json")" "installation id"
cleanup_test_home "$home"

begin_test "the Japanese document covers all 17 sections"
home=$(fixture_manifest)
FIVEOS_LANG=ja
export FIVEOS_LANG
out=$(report_render "$home")
status=$?
assert_status 0 "$status" "render status"
assert_contains "$out" "FiveOS 利用ドキュメント" "title"
assert_contains "$out" "## 1. 準備完了" "readiness"
assert_contains "$out" "## 17. コマンド一覧" "command table"
assert_contains "$out" "root での接続ではありません" "privilege model"
assert_contains "$out" "インストール済みソフトウェア" "software inventory"
FIVEOS_LANG=en
export FIVEOS_LANG
cleanup_test_home "$home"

begin_test "a failed gate makes the readiness report degraded"
home=$(fixture_manifest)
state_set "$home" '.gates.overall' 'failed' >/dev/null
state_stage_set "$home" 'S14' 'failed' '{"failed":["G12"]}' >/dev/null
report_build_readiness "$home" >/dev/null 2>&1
assert_status 6 $? "degraded status"
assert_eq "degraded" "$(jq -r '.overall' "$home/state/readiness.json")" "overall"
cleanup_test_home "$home"

finish_tests
