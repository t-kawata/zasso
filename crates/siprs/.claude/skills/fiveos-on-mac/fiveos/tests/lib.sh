#!/bin/bash
# FiveOS test harness.
# Bash 3.2 compatible. No external test framework is required.
#
# Every test file sources this file, calls begin_test before each case, and
# uses the assert_* helpers. A failed assertion records the failure and keeps
# running so one test file reports every defect it can see.

set -u

TESTS_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
PROJECT_DIR=$(cd "$TESTS_DIR/.." && pwd)
LIB_DIR="$PROJECT_DIR/lib"

TESTS_RUN=0
TESTS_FAILED=0
CURRENT_TEST=""

begin_test() {
  CURRENT_TEST="$1"
  TESTS_RUN=$((TESTS_RUN + 1))
}

_fail() {
  TESTS_FAILED=$((TESTS_FAILED + 1))
  printf 'FAIL %s\n  %s\n' "$CURRENT_TEST" "$1" >&2
}

pass_current() {
  :
}

assert_eq() {
  expected=$1
  actual=$2
  message=${3:-expected equality}
  if [ "$expected" != "$actual" ]; then
    _fail "$message (expected [$expected], got [$actual])"
    return 1
  fi
  return 0
}

assert_ne() {
  left=$1
  right=$2
  message=${3:-expected difference}
  if [ "$left" = "$right" ]; then
    _fail "$message (both [$left])"
    return 1
  fi
  return 0
}

assert_contains() {
  haystack=$1
  needle=$2
  message=${3:-expected substring}
  case "$haystack" in
    *"$needle"*) return 0 ;;
  esac
  _fail "$message (missing [$needle] in [$haystack])"
  return 1
}

assert_not_contains() {
  haystack=$1
  needle=$2
  message=${3:-unexpected substring}
  case "$haystack" in
    *"$needle"*)
      _fail "$message (found [$needle] in [$haystack])"
      return 1
      ;;
  esac
  return 0
}

assert_empty() {
  value=$1
  message=${2:-expected empty}
  if [ -n "$value" ]; then
    _fail "$message (got [$value])"
    return 1
  fi
  return 0
}

assert_nonempty() {
  value=$1
  message=${2:-expected nonempty}
  if [ -z "$value" ]; then
    _fail "$message"
    return 1
  fi
  return 0
}

assert_file_exists() {
  path=$1
  if [ ! -f "$path" ]; then
    _fail "missing file [$path]"
    return 1
  fi
  return 0
}

assert_file_absent() {
  path=$1
  if [ -e "$path" ]; then
    _fail "unexpected file [$path]"
    return 1
  fi
  return 0
}

assert_dir_exists() {
  path=$1
  if [ ! -d "$path" ]; then
    _fail "missing directory [$path]"
    return 1
  fi
  return 0
}

assert_status() {
  expected=$1
  actual=$2
  message=${3:-wrong exit status}
  if [ "$expected" != "$actual" ]; then
    _fail "$message (expected $expected, got $actual)"
    return 1
  fi
  return 0
}

assert_mode() {
  expected=$1
  path=$2
  actual=$(stat -f '%Lp' "$path" 2>/dev/null || stat -c '%a' "$path" 2>/dev/null)
  if [ "$expected" != "$actual" ]; then
    _fail "wrong mode for [$path] (expected $expected, got $actual)"
    return 1
  fi
  return 0
}

finish_tests() {
  if [ "$TESTS_FAILED" -ne 0 ]; then
    printf '%s: %s of %s tests failed\n' "$(basename "$0")" "$TESTS_FAILED" "$TESTS_RUN" >&2
    exit 1
  fi
  printf '%s: %s tests passed\n' "$(basename "$0")" "$TESTS_RUN"
  exit 0
}

# Creates an isolated state root for a test and prints its path.
new_test_home() {
  mktemp -d "${TMPDIR:-/tmp}/fiveos-test.XXXXXX"
}

cleanup_test_home() {
  home=$1
  case "$home" in
    "${TMPDIR:-/tmp}"/fiveos-test.*|"${TMPDIR:-/tmp}"/fiveos-bin.*) rm -rf "$home" ;;
  esac
}

# Builds a directory of fake commands for PATH-based tests.
# Usage: fake_bin_dir=$(new_fake_bin)
new_fake_bin() {
  fake=$(mktemp -d "${TMPDIR:-/tmp}/fiveos-bin.XXXXXX")
  printf '%s\n' "$fake"
}
