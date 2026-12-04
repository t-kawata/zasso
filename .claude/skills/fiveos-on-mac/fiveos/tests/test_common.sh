#!/bin/bash
# Contracts for lib/common.sh.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/common.sh"

begin_test "redact removes passwords, tokens, and vmrun guest passwords"
sample='password=hunter2 token=abc123 -gp "s3cret phrase" -----BEGIN OPENSSH PRIVATE KEY-----'
redacted=$(printf '%s' "$sample" | redact_text)
assert_not_contains "$redacted" 'hunter2' "password leaked"
assert_not_contains "$redacted" 'abc123' "token leaked"
assert_not_contains "$redacted" 's3cret phrase' "vmrun password leaked"
assert_not_contains "$redacted" 'OPENSSH PRIVATE KEY' "key material leaked"
assert_contains "$redacted" 'REDACTED' "redaction marker missing"

begin_test "atomic_write replaces content with mode 600"
home=$(new_test_home)
target="$home/state.json"
printf 'one' | atomic_write "$target"
assert_file_exists "$target"
assert_eq "one" "$(cat "$target")" "initial content"
assert_mode 600 "$target" "atomic file mode"
printf 'two' | atomic_write "$target"
assert_eq "two" "$(cat "$target")" "replacement content"
cleanup_test_home "$home"

begin_test "json round-trip preserves unrelated keys"
home=$(new_test_home)
doc="$home/m.json"
printf '{"a":1,"b":{"c":2}}' > "$doc"
json_set_file "$doc" '.b.d' '3'
assert_eq "3" "$(json_get_file "$doc" '.b.d')" "new key"
assert_eq "1" "$(json_get_file "$doc" '.a')" "existing key"
assert_eq "2" "$(json_get_file "$doc" '.b.c')" "nested key"
cleanup_test_home "$home"

begin_test "quote_sh survives single quotes and spaces"
quoted=$(quote_sh "it's a path/with space")
assert_eq "'it'\\''s a path/with space'" "$quoted" "POSIX quote"

begin_test "sha256_file matches the known abc digest"
home=$(new_test_home)
printf 'abc' > "$home/abc"
assert_eq "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" \
  "$(sha256_file "$home/abc")" "sha256"
cleanup_test_home "$home"

begin_test "base64 UTF-16LE encodes PowerShell input losslessly"
assert_eq "QQA=" "$(b64_utf16le 'A')" "single ASCII code unit"
assert_eq "UzCTMGswYTBvMA==" "$(b64_utf16le 'こんにちは')" "Japanese code units"

begin_test "now_iso is an ISO-8601 timestamp"
value=$(now_iso)
case "$value" in
  [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]*) ;;
  *) _fail "bad timestamp [$value]" ;;
esac

begin_test "new_installation_id is nonempty and stable in shape"
id=$(new_installation_id)
assert_nonempty "$id" "installation id"
case "$id" in
  *-*-*-*-*) ;;
  *) _fail "not a UUID-like value [$id]" ;;
esac

begin_test "die exits with the requested status"
( die 7 "expected failure" ) >/dev/null 2>&1
assert_status 7 $? "die status"

begin_test "display_path abbreviates the home directory"
assert_eq "~/x/y.vmx" "$(display_path "$HOME/x/y.vmx")" "home abbreviated"
assert_eq "~" "$(display_path "$HOME")" "home itself"
assert_eq "/tmp/z" "$(display_path "/tmp/z")" "outside home unchanged"

finish_tests
