#!/bin/bash
# Contracts for lib/cli.sh.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/cli.sh"

begin_test "up defaults are explicit and non-destructive"
cli_parse_up
assert_status 0 $? "default parse"
assert_eq "run" "$CLI_MODE" "default mode"
assert_eq "0" "$CLI_NONINTERACTIVE" "default interactive"
assert_eq "fiveos" "$CLI_ALIAS_PREFIX" "default prefix"
assert_empty "$CLI_STATE_DIR" "state dir resolved later"

begin_test "up accepts state, vm, adoption, and mode options"
cli_parse_up --state-dir /tmp/fiveos-state --vm-dir /tmp/fiveos-vms \
  --noninteractive --check --json --verbose --alias-prefix lab \
  --adopt-windows /tmp/w.vmwarevm --adopt-ubuntu /tmp/u.vmwarevm
assert_status 0 $? "option parse"
assert_eq "/tmp/fiveos-state" "$CLI_STATE_DIR" "state dir"
assert_eq "/tmp/fiveos-vms" "$CLI_VM_DIR" "vm dir"
assert_eq "1" "$CLI_NONINTERACTIVE" "noninteractive"
assert_eq "check" "$CLI_MODE" "check mode"
assert_eq "1" "$CLI_JSON" "json"
assert_eq "1" "$CLI_VERBOSE" "verbose"
assert_eq "lab" "$CLI_ALIAS_PREFIX" "prefix"
assert_eq "/tmp/w.vmwarevm" "$CLI_ADOPT_WINDOWS" "windows adoption"
assert_eq "/tmp/u.vmwarevm" "$CLI_ADOPT_UBUNTU" "ubuntu adoption"

begin_test "plan and persistence modes are distinct"
cli_parse_up --plan
assert_eq "plan" "$CLI_MODE" "plan"
cli_parse_up --persistence-check
assert_eq "persistence" "$CLI_MODE" "persistence"

begin_test "--lang selects the user-facing language"
cli_parse_up
assert_eq "en" "$CLI_LANG" "default language"
cli_parse_up --lang ja
assert_status 0 $? "ja parse"
assert_eq "ja" "$CLI_LANG" "japanese"
cli_parse_up --lang fr >/dev/null 2>&1
assert_status 2 $? "unknown language rejected"

begin_test "Japanese help follows --lang"
cli_parse_up --lang ja
help=$(cli_usage_up)
assert_contains "$help" "5os-up.sh" "tool name"
assert_contains "$help" "使い方" "Japanese heading"
cli_parse_down --lang ja
help=$(cli_usage_down)
assert_contains "$help" "5os-down.sh" "down tool name"
assert_contains "$help" "安全に停止" "Japanese safety"

begin_test "up help text names the tool and the four aliases"
cli_parse_up
help=$(cli_usage_up)
assert_contains "$help" "5os-up.sh" "tool name"
assert_contains "$help" "fiveos-win-arm64" "win arm alias"
assert_contains "$help" "fiveos-ubuntu-amd64" "ubuntu amd alias"
assert_contains "$help" "Exit status" "exit code section"

begin_test "unknown option fails with status 2"
( cli_parse_up --definitely-not-a-flag ) >/dev/null 2>&1
assert_status 2 $? "unknown option"

begin_test "missing option value fails with status 2"
( cli_parse_up --state-dir ) >/dev/null 2>&1
assert_status 2 $? "missing value"

begin_test "--build-check is a distinct read-only mode"
cli_parse_up --build-check
assert_status 0 $? "build-check parse"
assert_eq "build-check" "$CLI_MODE" "build-check mode"
assert_eq "0" "$CLI_NONINTERACTIVE" "build-check does not imply noninteractive"

begin_test "down defaults to interactive graceful shutdown"
cli_parse_down
assert_status 0 $? "down parse"
assert_eq "run" "$CLI_MODE" "down mode"
assert_eq "0" "$CLI_NONINTERACTIVE" "down interactive"
assert_eq "0" "$CLI_GRACEFUL" "no implicit graceful policy"

begin_test "down accepts status and noninteractive graceful-stop"
cli_parse_down --status
assert_eq "status" "$CLI_MODE" "status mode"
cli_parse_down --noninteractive --graceful-stop
assert_eq "1" "$CLI_NONINTERACTIVE" "down noninteractive"
assert_eq "1" "$CLI_GRACEFUL" "graceful"

begin_test "down help explains data preservation"
help=$(cli_usage_down)
assert_contains "$help" "5os-down.sh" "tool name"
assert_contains "$help" "never deletes" "preservation statement"

finish_tests
