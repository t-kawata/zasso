#!/bin/bash
# Contracts for lib/lock.sh.

. "$(dirname "$0")/lib.sh"
. "$LIB_DIR/lock.sh"

begin_test "lock is acquired, blocks a second holder, and releases"
home=$(new_test_home)
mkdir -p "$home/run"

lock_acquire "$home"
assert_status 0 $? "first acquire"
lock_path="$home/run/lifecycle.lock"
assert_file_exists "$lock_path"
assert_eq "$$" "$(cat "$lock_path")" "lock owner"

( lock_acquire "$home" ) >/dev/null 2>&1
assert_status 7 $? "second acquire must conflict"

lock_release "$home"
assert_file_absent "$lock_path"
lock_acquire "$home"
assert_status 0 $? "reacquire after release"
lock_release "$home"
cleanup_test_home "$home"

begin_test "a stale lock from a dead process is reclaimed"
home=$(new_test_home)
mkdir -p "$home/run"
lock_path="$home/run/lifecycle.lock"
shlock -f "$lock_path" -p 999999 >/dev/null 2>&1 || printf '999999\n' > "$lock_path"
lock_acquire "$home"
assert_status 0 $? "stale lock reclaim"
assert_eq "$$" "$(cat "$lock_path")" "new owner"
lock_release "$home"
cleanup_test_home "$home"

begin_test "release never removes a lock owned by another live process"
home=$(new_test_home)
mkdir -p "$home/run"
lock_path="$home/run/lifecycle.lock"
sleep 30 &
other=$!
shlock -f "$lock_path" -p "$other" >/dev/null 2>&1 || printf '%s\n' "$other" > "$lock_path"
lock_release "$home"
assert_file_exists "$lock_path"
kill "$other" 2>/dev/null
wait "$other" 2>/dev/null
cleanup_test_home "$home"

finish_tests
