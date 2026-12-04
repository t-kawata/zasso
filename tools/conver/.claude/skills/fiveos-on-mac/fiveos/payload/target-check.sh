#!/bin/bash
# FiveOS target self-check for Linux and macOS.
#
# Prints one GATE=ok|fail line per gate and a final RESULT line. It is run
# inside the target context through the real execution path.

set -u

WORK=$(mktemp -d "${TMPDIR:-/tmp}/fiveos-check.XXXXXX") || exit 1
trap 'rm -rf "$WORK"' EXIT
FAILED=0

record() { printf '%s=%s\n' "$1" "$2"; }
fail() { record "$1" "fail"; FAILED=$((FAILED + 1)); }
ok() { record "$1" "ok"; }

# G08 Rust: build, run, and verify a failing test propagates.
if command -v cargo >/dev/null 2>&1; then
  (
    cd "$WORK" || exit 1
    cargo new --quiet rustcheck >/dev/null 2>&1 || exit 1
    cd rustcheck || exit 1
    cargo build --quiet >/dev/null 2>&1 || exit 1
    cargo run --quiet >/dev/null 2>&1 || exit 1
    cat >> src/main.rs <<'EOF'

#[cfg(test)]
mod tests {
    #[test]
    fn deliberately_fails() {
        assert_eq!(1, 2);
    }
}
EOF
    if cargo test --quiet >/dev/null 2>&1; then
      exit 1
    fi
    exit 0
  ) && ok G08 || fail G08
else
  fail G08
fi

# G09 C and C++.
printf 'int main(void){return 0;}\n' > "$WORK/a.c"
if command -v cc >/dev/null 2>&1 && cc "$WORK/a.c" -o "$WORK/a" >/dev/null 2>&1 && "$WORK/a"; then
  ok G09c
else
  fail G09c
fi
printf '#include <iostream>\nint main(){std::cout << "ok"; return 0;}\n' > "$WORK/a.cpp"
if command -v c++ >/dev/null 2>&1 && c++ "$WORK/a.cpp" -o "$WORK/a++" >/dev/null 2>&1 && "$WORK/a++" >/dev/null; then
  ok G09cpp
else
  fail G09cpp
fi

# G10 Node and Git.
if command -v node >/dev/null 2>&1 && node -e 'process.exit(process.arch ? 0 : 1)' >/dev/null 2>&1; then
  ok G10node
else
  fail G10node
fi
if command -v git >/dev/null 2>&1; then
  (
    cd "$WORK" || exit 1
    git init -q repo && cd repo || exit 1
    git config user.email fiveos@example.invalid
    git config user.name FiveOS
    printf 'こんにちは😀e\314\201\n' > "日本語 file.txt"
    git add . >/dev/null 2>&1 && git commit -qm check >/dev/null 2>&1
    git checkout -- . >/dev/null 2>&1 || true
  ) && ok G10git || fail G10git
else
  fail G10git
fi

# G11 Unicode byte round-trip and Japanese path.
printf 'ASCII 日本語 😀 e\314\201\n' > "$WORK/src.txt"
mkdir -p "$WORK/日本語 ディレクトリ"
cp "$WORK/src.txt" "$WORK/日本語 ディレクトリ/ファイル 名.txt"
if cmp -s "$WORK/src.txt" "$WORK/日本語 ディレクトリ/ファイル 名.txt"; then
  ok G11
else
  fail G11
fi

if [ "$FAILED" -eq 0 ]; then
  printf 'RESULT=ok\n'
  exit 0
fi
printf 'RESULT=fail failures=%s\n' "$FAILED"
exit 1
