#!/bin/bash
# Command-line contract for the two lifecycle scripts.
#
# Parsing only sets globals and validates syntax. It never touches the host.
#

set -u

if [ -z "${FIVEOS_VERSION:-}" ]; then
  . "$(dirname "${BASH_SOURCE[0]}")/common.sh"
fi

CLI_MODE="run"
CLI_STATE_DIR=""
CLI_VM_DIR=""
CLI_CONFIG=""
CLI_NONINTERACTIVE=0
CLI_JSON=0
CLI_VERBOSE=0
CLI_GRACEFUL=0
CLI_FAST=0
CLI_UPGRADE=0
CLI_ADOPT_WINDOWS=""
CLI_ADOPT_UBUNTU=""
CLI_ALIAS_PREFIX="fiveos"
CLI_GATE_ID=""
CLI_LANG=${FIVEOS_LANG:-en}

_cli_reset() {
  CLI_MODE="run"
  CLI_STATE_DIR=""
  CLI_VM_DIR=""
  CLI_CONFIG=""
  CLI_NONINTERACTIVE=0
  CLI_JSON=0
  CLI_VERBOSE=0
  CLI_GRACEFUL=0
  CLI_FAST=0
  CLI_UPGRADE=0
  CLI_ADOPT_WINDOWS=""
  CLI_ADOPT_UBUNTU=""
  CLI_ALIAS_PREFIX="fiveos"
  CLI_GATE_ID=""
  CLI_LANG=${FIVEOS_LANG:-en}
  CLI_MAX_SECONDS=240
  CLI_PROGRESS_JSON=""
}

_cli_missing_value() {
  printf 'Option %s requires a value.\n' "$1" >&2
  return 2
}

cli_parse_up() {
  _cli_reset
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --help|-h)
        CLI_MODE="help"
        return 0
        ;;
      --state-dir)
        [ "$#" -ge 2 ] || { _cli_missing_value "$1"; return 2; }
        CLI_STATE_DIR=$2
        shift 2
        ;;
      --vm-dir)
        [ "$#" -ge 2 ] || { _cli_missing_value "$1"; return 2; }
        CLI_VM_DIR=$2
        shift 2
        ;;
      --config)
        [ "$#" -ge 2 ] || { _cli_missing_value "$1"; return 2; }
        CLI_CONFIG=$2
        shift 2
        ;;
      --alias-prefix)
        [ "$#" -ge 2 ] || { _cli_missing_value "$1"; return 2; }
        CLI_ALIAS_PREFIX=$2
        shift 2
        ;;
      --adopt-windows)
        [ "$#" -ge 2 ] || { _cli_missing_value "$1"; return 2; }
        CLI_ADOPT_WINDOWS=$2
        shift 2
        ;;
      --adopt-ubuntu)
        [ "$#" -ge 2 ] || { _cli_missing_value "$1"; return 2; }
        CLI_ADOPT_UBUNTU=$2
        shift 2
        ;;
      --noninteractive)
        CLI_NONINTERACTIVE=1
        shift
        ;;
      --plan)
        CLI_MODE="plan"
        shift
        ;;
      --check)
        CLI_MODE="check"
        shift
        ;;
      --build-check)
        CLI_MODE="build-check"
        shift
        ;;
      --persistence-check)
        CLI_MODE="persistence"
        shift
        ;;
      --gate-check)
        [ "$#" -ge 2 ] || { _cli_missing_value "$1"; return 2; }
        CLI_MODE="gate-check"
        CLI_GATE_ID=$2
        shift 2
        ;;
      --pending)
        CLI_MODE="pending"
        shift
        ;;
      --resume)
        CLI_MODE="resume"
        shift
        ;;
      --auto-step)
        [ "$#" -ge 2 ] || { _cli_missing_value "$1"; return 2; }
        CLI_MODE="auto-step"
        CLI_GATE_ID=$2
        shift 2
        ;;
      --max-seconds)
        [ "$#" -ge 2 ] || { _cli_missing_value "$1"; return 2; }
        CLI_MAX_SECONDS=$2
        shift 2
        ;;
      --progress-json)
        [ "$#" -ge 2 ] || { _cli_missing_value "$1"; return 2; }
        CLI_PROGRESS_JSON=$2
        shift 2
        ;;
      --upgrade)
        CLI_UPGRADE=1
        shift
        ;;
      --json)
        CLI_JSON=1
        shift
        ;;
      --verbose)
        CLI_VERBOSE=1
        shift
        ;;
      --lang)
        [ "$#" -ge 2 ] || { _cli_missing_value "$1"; return 2; }
        case "$2" in
          en|ja) CLI_LANG=$2 ;;
          *) printf 'Unsupported language: %s (use en or ja).\n' "$2" >&2; return 2 ;;
        esac
        shift 2
        ;;
      *)
        printf 'Unknown option for 5os-up.sh: %s\n' "$1" >&2
        return 2
        ;;
    esac
  done
  return 0
}

cli_parse_down() {
  _cli_reset
  CLI_MAX_SECONDS=${FIVEOS_DOWN_MAX_SECONDS:-600}
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --help|-h)
        CLI_MODE="help"
        return 0
        ;;
      --state-dir)
        [ "$#" -ge 2 ] || { _cli_missing_value "$1"; return 2; }
        CLI_STATE_DIR=$2
        shift 2
        ;;
      --config)
        [ "$#" -ge 2 ] || { _cli_missing_value "$1"; return 2; }
        CLI_CONFIG=$2
        shift 2
        ;;
      --noninteractive)
        CLI_NONINTERACTIVE=1
        shift
        ;;
      --graceful-stop)
        CLI_GRACEFUL=1
        shift
        ;;
      --fast)
        CLI_FAST=1
        shift
        ;;
      --max-seconds)
        [ "$#" -ge 2 ] || { _cli_missing_value "$1"; return 2; }
        CLI_MAX_SECONDS=$2
        shift 2
        ;;
      --status)
        CLI_MODE="status"
        shift
        ;;
      --verbose)
        CLI_VERBOSE=1
        shift
        ;;
      --lang)
        [ "$#" -ge 2 ] || { _cli_missing_value "$1"; return 2; }
        case "$2" in
          en|ja) CLI_LANG=$2 ;;
          *) printf 'Unsupported language: %s (use en or ja).\n' "$2" >&2; return 2 ;;
        esac
        shift 2
        ;;
      *)
        printf 'Unknown option for 5os-down.sh: %s\n' "$1" >&2
        return 2
        ;;
    esac
  done
  return 0
}

cli_usage_up() {
  if [ "${CLI_LANG:-en}" = "ja" ]; then
    cat <<'EOF'
5os-up.sh — FiveOS 開発環境を構築または再開します。

使い方:
  ./5os-up.sh [オプション]

オプション:
  --state-dir DIR        管理状態のルート（既定: ~/.fiveos）
  --vm-dir DIR           管理 VM のルート（既定: ~/FiveOS-VMs）
  --config FILE          運用設定ファイル
  --noninteractive       一切質問しない。手動ステップが残れば exit 3
  --plan                 順序付き計画と手動ステップを表示し、何も変更しない
  --check                読み取り専用の診断。ready を主張しない
  --build-check          ネイティブビルド前提を検査。readiness を変更しない
  --persistence-check    停止・起動の永続性試験だけを実行
  --gate-check ID        読み取り専用で手動ステップ ID を検査
  --pending              未完了の手動ステップを列挙（--json 可）
  --resume               再開位置と再起動要否を表示（--json 可）
  --auto-step ID         安全な自動化だけを実行
  --adopt-windows PATH   既存 Windows VM を明示的に採用
  --adopt-ubuntu PATH    既存 Ubuntu VM を明示的に採用
  --alias-prefix P       SSH エイリアスの接頭辞（既定: fiveos）
  --upgrade              明示的なツール更新を実行
  --json                 該当箇所で構造化出力
  --verbose              秘匿情報を除去した診断を stderr へ
  --lang en|ja           ドキュメントとプロンプトの言語（既定: en）
  --help                 このヘルプを表示

成功時に作られる SSH エントリポイント:
  ssh fiveos-win-arm64       Windows 11 ARM64 PowerShell
  ssh fiveos-win-amd64       x64 変換上の Windows AMD64 PowerShell
  ssh fiveos-ubuntu-arm64    Ubuntu 26.04 ARM64 Bash
  ssh fiveos-ubuntu-amd64    永続コンテナ内の Ubuntu 26.04 AMD64 Bash

終了ステータス:
  0  必須作業と全ゲートが完了
  2  使い方の誤り
  3  ユーザー操作が必要、拒否、または中止
  4  前提条件の失敗（ホスト、Fusion、イメージ、ネットワーク）
  5  構築の失敗
  6  検証失敗 / 未完了
  7  別のライフサイクル操作がロックを保持
  8  安全でない、または未完了の停止
  9  縮小スコープの結果（完全な ready ではない）
  10 内部エラー

進捗とプロンプトは stderr に出力します。stdout は最終的な利用ドキュメント
だけであり、しかも exit 0 のときだけです。
EOF
    return 0
  fi
  cat <<'EOF'
5os-up.sh — provision or resume the FiveOS development environment.

Usage:
  ./5os-up.sh [options]

Options:
  --state-dir DIR        Managed state root (default: ~/.fiveos)
  --vm-dir DIR           Managed VM root (default: ~/FiveOS-VMs)
  --config FILE          Operator configuration file
  --noninteractive       Never prompt; exit 3 with pending manual steps
  --plan                 Print the ordered plan and manual steps; change nothing
  --check                Read-only diagnostic validation; never prints success
  --build-check          Verify native build prerequisites; does not change readiness
  --persistence-check    Run only the shutdown/startup persistence round-trip
  --gate-check ID        Read-only inspection of one manual step
  --pending              List pending manual steps (--json supported)
  --resume               Print the resume point and reboot flag (--json supported)
  --auto-step ID         Run only the safe automatic part of one step
  --adopt-windows PATH   Explicitly adopt an existing Windows VM
  --adopt-ubuntu PATH    Explicitly adopt an existing Ubuntu VM
  --alias-prefix P       SSH alias prefix (default: fiveos)
  --upgrade              Run the explicit tool upgrade path
  --json                 Emit structured output where applicable
  --verbose              Trace redacted diagnostics to stderr
  --lang en|ja           User-facing language for the document and prompts (default: en)
  --help                 Show this help

SSH entry points created by a successful run:
  ssh fiveos-win-arm64       Windows 11 ARM64 PowerShell
  ssh fiveos-win-amd64       Windows AMD64 PowerShell under x64 translation
  ssh fiveos-ubuntu-arm64    Ubuntu 26.04 ARM64 Bash
  ssh fiveos-ubuntu-amd64    Ubuntu 26.04 AMD64 Bash in the persistent container

Exit status:
  0  all mandatory work completed and all gates passed
  2  usage error
  3  user action required, declined, or cancelled
  4  prerequisite failure (host, Fusion, image, network)
  5  provisioning failure
  6  validation failure / not ready
  7  another lifecycle operation holds the lock
  8  unsafe or incomplete shutdown
  9  reduced-scope result (never full readiness)
  10 internal error

Progress and prompts are written to stderr. The final operations document is
the only output on stdout, and only on exit 0.
EOF
}

cli_usage_down() {
  if [ "${CLI_LANG:-en}" = "ja" ]; then
    cat <<'EOF'
5os-down.sh — FiveOS 環境を削除せずに安全に停止します。

使い方:
  ./5os-down.sh [オプション]

オプション:
  --state-dir DIR        管理状態のルート（既定: ~/.fiveos）
  --config FILE          運用設定ファイル
  --noninteractive       一切質問しない。作業中を検出したら exit 8
  --graceful-stop        確認なしで管理対象の作業を排出して停止
  --fast                 作業検出を省略し、VM を短い待機付きの強制停止で落とす
  --status               現在の管理状態を表示して終了
  --verbose              秘匿情報を除去した診断を stderr へ
  --lang en|ja           ドキュメントとプロンプトの言語（既定: en）
  --help                 このヘルプを表示

安全上の保証:
  VM ディスク、コンテナ、ボリューム、鍵、SSH エイリアス、開発データを
  削除しません。ホスト Mac をシャットダウンせず、無関係な Fusion プロセスも
  終了しません。--fast はゲストの作業を保存せずに強制停止しますが、
  ディスクとデータは保持されます。

終了ステータス:
  0  管理対象の2台の VM が停止し、コンテナも停止
  2  使い方の誤り
  3  ユーザー操作が必要、または中止
  7  別のライフサイクル操作がロックを保持
  8  停止が未完了または安全でない。リソースが残っている可能性
EOF
    return 0
  fi
  cat <<'EOF'
5os-down.sh — gracefully stop the FiveOS environment without deleting it.

Usage:
  ./5os-down.sh [options]

Options:
  --state-dir DIR        Managed state root (default: ~/.fiveos)
  --config FILE          Operator configuration file
  --noninteractive       Never prompt; exit 8 if active work is detected
  --graceful-stop        Drain managed work without prompting
  --fast                 Skip work detection and hard-stop VMs with a short wait
  --status               Report the current managed state and exit
  --verbose              Trace redacted diagnostics to stderr
  --lang en|ja           User-facing language for the document and prompts (default: en)
  --help                 Show this help

Safety:
  This script never deletes VM disks, containers, volumes, keys, SSH aliases,
  or development data. It never shuts down the host Mac and never kills
  unrelated Fusion processes. --fast hard-stops guests without saving their
  in-flight work, but every disk and volume is preserved.

Exit status:
  0  both managed VMs are off and the container is stopped
  2  usage error
  3  user action required or cancelled
  7  another lifecycle operation holds the lock
  8  shutdown incomplete or unsafe; resources may still be running
EOF
}
