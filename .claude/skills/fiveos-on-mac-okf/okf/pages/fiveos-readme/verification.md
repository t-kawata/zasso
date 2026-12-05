---
type: "Page"
title: "Verification"
description: "Verification combines a local suite, live readiness gates, and a focused audio test."
sources: 
  - resource: "sources/fiveos-readme.md"
    id: "fiveos-readme-22"
    title: "Verification"
generated: 
  by: "build-okf-skill"
  at: "2026-12-04"
verified: 
  - by: "machine"
    at: "2026-12-04"
status: "stable"
stale_after: "2027-12-04"
x-content-sha256: "2e67c3ccdc975533312191369a0f5d0d9386a403eb0079821914d42e8ba768cb"
x-requires: [pages/fiveos-readme/start-stop-repair]
x-source-span: "515-557"
x-topic: "fiveos-readme"
---
## Verification

Verification combines a local suite, live readiness gates, and a focused audio test.

```sh
./tests/run-tests.sh              # local suite
./5os-up.sh --check               # read-only readiness
./5os-up.sh --persistence-check   # shutdown/startup round-trip only
./5os-audio-test.sh               # five-context microphone path
```

The local suite covers shell syntax, state/lock/timeout, MIP prompt UX,
redaction, report rendering, SSH config, fake Fusion/Docker/SSH, shutdown
non-destructiveness, stdout discipline, payload static safety, the WAV
microphone feeder, and the optional native build prerequisites. On 2026-12-04 it
ran 191 tests in 28 files, all passing, and the live run verified S00–S15,
G01–G14, all four SSH entry points, and non-silent microphone input in all five
contexts; see `TEST-REPORT.md`. Tests create their own temporary state and
remove it; they do not modify the real environment.

Readiness gates:

| Gate | Functional check |
|---|---|
| G01 | Host is macOS on Apple Silicon |
| G02 | Both managed VM `.vmx` identities exist |
| G03 | Both VMs are running |
| G04 | All four SSH aliases execute a command |
| G05 | Each target reports the expected architecture |
| G06 | Admin path works: Ubuntu/container sudo, Windows SYSTEM broker |
| G07 | Node, npm, Git, Rust, and Cargo exist on Windows and Ubuntu |
| G08 | Rust target check passes on all five targets |
| G09 | C/C++ target check passes on all five targets |
| G10 | Node/Git target check passes on all five targets |
| G11 | Unicode target check passes on all five targets |
| G12 | Microphone input carries a non-silent waveform in all five contexts |
| G13 | Container and `binfmt` persist across a down/up round-trip |
| G14 | The readiness document renders from state |

`~/.fiveos/state/readiness.json` has `overall=ready` only when G01–G14 pass.
`--check` reports and writes no success document. The success document
`~/.fiveos/state/FIVEOS_USAGE.md` (or `.ja.md` with `--lang ja`) is written only
after a passing run.
