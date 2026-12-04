#!/bin/bash
# Japanese catalog for the stdout operations document.
#
# The English renderer is the default and remains the source of truth for
# section order. This file mirrors all 17 sections; commands and paths stay
# verbatim so they can be copied without translation.

report_render_ja() {
  home=$1
  _report_require "$home" || return 6

  installation_id=$(_report_value "$home" '.installation_id')
  host_model=$(_report_value "$home" '.host.model')
  host_os=$(_report_value "$home" '.host.macos')
  host_arch=$(_report_value "$home" '.host.arch' 'arm64')
  fusion_version=$(_report_value "$home" '.fusion.version')
  fusion_build=$(_report_value "$home" '.fusion.build')
  windows_ip=$(_report_value "$home" '.network.windows_ip')
  ubuntu_ip=$(_report_value "$home" '.network.ubuntu_ip')
  a_win_arm=$(_report_value "$home" '.ssh.aliases.win_arm64')
  a_win_amd=$(_report_value "$home" '.ssh.aliases.win_amd64')
  a_ubu_arm=$(_report_value "$home" '.ssh.aliases.ubuntu_arm64')
  a_ubu_amd=$(_report_value "$home" '.ssh.aliases.ubuntu_amd64')
  state_root=$(display_path "$(_report_value "$home" '.paths.state_root')")
  vm_root=$(display_path "$(_report_value "$home" '.paths.vm_root')")
  key_path=$(display_path "$(_report_value "$home" '.ssh.key_path' "$state_root/keys/id_ed25519_fiveos")")
  known_hosts=$(display_path "$(_report_value "$home" '.ssh.known_hosts' "$state_root/ssh/known_hosts")")
  node_macos=$(_report_value "$home" '.tools.macos.node')
  pwsh_version=$(_report_value "$home" '.tools.windows.pwsh')
  node_ubuntu=$(_report_value "$home" '.tools.ubuntu.node')
  container_name=$(_report_value "$home" '.container.name')
  container_image=$(_report_value "$home" '.container.image')
  container_digest=$(_report_value "$home" '.container.digest')
  audio_route=$(_report_value "$home" '.audio.route' '仮想ループバック (BlackHole 2ch)')
  zone=$(_report_value "$home" '.timezone' 'Asia/Tokyo')
  generated=$(now_iso)
  doc_name=${FIVEOS_DOC_NAME:-FIVEOS_USAGE.md}

  {
    printf '# FiveOS 利用ドキュメント\n\n'
    printf '## 1. 準備完了\n\n'
    printf -- '- 総合判定: **ready**（必須ゲートはすべて合格）\n'
    printf -- '- インストール ID: `%s`\n' "$installation_id"
    printf -- '- 生成日時: %s (%s)\n' "$generated" "$zone"
    printf -- '- ホスト: %s、macOS %s、%s\n\n' "$host_model" "$host_os" "$host_arch"

    printf '## 2. 構成\n\n'
    printf -- '- 5つの実行コンテキスト: macOS ARM64 ホスト、Windows 11 ARM64 VM、Windows AMD64 アプリケーション環境、Ubuntu 26.04 ARM64 VM、Ubuntu 26.04 AMD64 永続コンテナ。\n'
    printf -- '- VMware Fusion の VM は2台。追加の AMD64 VM、Docker Desktop VM、クラウド実行基盤は使いません。\n'
    printf -- '- コンテナ `%s` は永続です。up/down では作り直しません。\n\n' "$container_name"

    printf '## 3. SSH エントリポイント\n\n'
    printf '```sh\n'
    printf 'ssh %s\n' "$a_win_arm"
    printf 'ssh %s\n' "$a_win_amd"
    printf 'ssh %s\n' "$a_ubu_arm"
    printf 'ssh %s\n' "$a_ubu_amd"
    printf '```\n\n'
    printf -- '- Windows の既定シェルは PowerShell、Ubuntu の既定シェルは Bash です。\n'
    printf -- '- ホスト macOS のコマンドは、そのままホストのシェルで実行します。\n\n'

    printf '## 4. 認証・ネットワーク・管理者権限\n\n'
    printf -- '- **どのエイリアスも root での接続ではありません。** Ubuntu とコンテナは通常ユーザー `fiveos` で接続し、パスワードなしの sudo を使います。Windows は管理ユーザーのトークンで接続し、SYSTEM 権限が必要な操作はローカルの名前付きパイプ broker 経由で実行します。\n'
    printf -- '- 管理鍵: `%s`（0600、IdentitiesOnly）。\n' "$key_path"
    printf -- '- 管理 known_hosts: `%s`。ホスト鍵検証は厳格です。\n' "$known_hosts"
    printf -- '- 管理経路: Fusion のプライベート host-only/NAT ネットワーク。Windows %s、Ubuntu %s。LAN 全体への待受はありません。\n' "$windows_ip" "$ubuntu_ip"
    printf -- '- Ubuntu: パスワードなし sudo。コンテナ: uid 1000、パスワードなし sudo、sshd は VM のループバック 2222 のみ。\n'
    printf -- '- Windows: SSH セッション自体は非昇格。管理者操作はローカルの SYSTEM 名前付きパイプ broker を使用。\n\n'

    printf '## 5. 実行セマンティクス\n\n'
    printf '| エイリアス | シェル | プロセスアーキテクチャ | 既定ツールチェーン | 作業ディレクトリ |\n'
    printf '|---|---|---|---|---|\n'
    printf '| %s | PowerShell 7 | ARM64 | aarch64-pc-windows-msvc | C:\\Users\\fiveos-arm64 |\n' "$a_win_arm"
    printf '| %s | PowerShell 7 | AMD64 (x64 translation) | x86_64-pc-windows-msvc | C:\\Users\\fiveos-amd64 |\n' "$a_win_amd"
    printf '| %s | Bash | aarch64 | aarch64-unknown-linux-gnu | /home/fiveos |\n' "$a_ubu_arm"
    printf '| %s | Bash | x86_64 (QEMU user) | x86_64-unknown-linux-gnu | /home/fiveos |\n\n' "$a_ubu_amd"

    printf '## 6. バージョンとインストール済みソフトウェア\n\n'
    printf -- '- Fusion Pro %s（build %s）。\n' "$fusion_version" "$fusion_build"
    printf -- '- macOS ホスト: Node.js %s、ホストの Rust/C/C++ ツールチェーン、Git、cmake、音声プローブ。\n' "$node_macos"
    printf -- '- Windows ARM64 と AMD64: 各アーキテクチャの PowerShell %s、Node.js 26.13.1、Git 2.56.1、CMake 4.5.0、Ninja 1.13.2、両 MSVC ターゲット付き Rust 1.100.0、MSVC ARM64/x64 と Windows SDK 26100 を含む Visual Studio Build Tools、OpenSSH Server、各アーキテクチャの音声プローブ。\n' "$pwsh_version"
    printf -- '- Ubuntu ARM64 VM: build-essential、Git、CMake、Ninja、Rust 1.100.0、Node.js %s、Docker Engine、QEMU ユーザーエミュレーションと binfmt、PipeWire、日本語ロケール/フォント、OpenSSH、ufw。\n' "$node_ubuntu"
    printf -- '- Ubuntu AMD64 コンテナ: 配布版 Rust 1.93.1（cargo/rustfmt/clippy）、Node.js %s、build-essential、Git、CMake、Ninja、ALSA/Pulse ライブラリ、OpenSSH、sudo。\n' "$node_ubuntu"
    printf -- '- コンテナイメージ %s、digest `%s`。\n\n' "$container_image" "$container_digest"

    printf '## 7. ソースとファイル転送\n\n'
    printf -- '- ホスト側のソース: `%s/src`。各ターゲットへは `scp` でコピーします。\n' "$state_root"
    printf -- '- Windows: `scp file %s:C:/fiveos/src/`。\n' "$a_win_arm"
    printf -- '- Ubuntu ARM64: `scp file %s:/home/fiveos/`。\n' "$a_ubu_arm"
    printf -- '- Ubuntu AMD64: `scp file %s:/home/fiveos/`（ProxyJump 経由）。\n' "$a_ubu_amd"
    printf -- '- バイナリ安全な転送は、案内する前に実際に検証しています。\n\n'

    printf '## 8. 例: ビルド・実行・テスト\n\n'
    printf '```sh\n'
    printf "ssh %s 'cargo build --release'\n" "$a_win_arm"
    printf "ssh %s 'cargo build --release'\n" "$a_win_amd"
    printf "ssh %s 'cargo build --release'\n" "$a_ubu_arm"
    printf "ssh %s 'cargo build --release'\n" "$a_ubu_amd"
    printf "ssh %s 'node -p process.arch'\n" "$a_ubu_amd"
    printf "ssh %s 'git status'\n" "$a_win_arm"
    printf '```\n\n'
    printf -- '- C: `cc -O2 -o app app.c`、C++: `c++ -O2 -o app app.cpp`（各 Unix 環境）。\n'
    printf -- '- Windows の C/C++: アーキテクチャ別の開発者環境を使い、`cl /Fe:app.exe app.c`。\n\n'

    printf '## 9. 引用符・Unicode・終了ステータス\n\n'
    printf '```sh\n'
    printf "ssh %s 'Write-Output \"value with spaces\"'\n" "$a_win_arm"
    printf "ssh %s 'printf \"%%s\\\\n\" \"value with spaces\"'\n" "$a_ubu_arm"
    printf "ssh %s 'exit 7'; echo \$?\n" "$a_ubu_amd"
    printf '```\n\n'
    printf -- '- 日本語、絵文字/非 BMP、結合文字、空白、引用符、複数行データをバイト単位で検証済み。\n'
    printf -- '- PowerShell の子プロセス終了状態は SSH の終了状態になります。エラーを記録しながら exit 0 を返すのは不具合です。\n\n'

    printf '## 10. パッケージ導入\n\n'
    printf '```powershell\n'
    printf '# Windows ARM64（broker 経由で昇格）\n'
    printf 'fiveos-admin.exe -- winget install --id <Package.Id> -e\n'
    printf '```\n\n'
    printf '```sh\n'
    printf '# Ubuntu ARM64\n'
    printf 'sudo apt-get install -y <package>\n'
    printf '# Ubuntu AMD64 container\n'
    printf "ssh %s 'sudo apt-get install -y <package>'\n" "$a_ubu_amd"
    printf '```\n\n'

    printf '## 11. アーキテクチャ選択\n\n'
    printf -- '- Windows: エイリアスが PowerShell プロセスと MSVC ターゲットを選びます。PE machine 0xAA64 と 0x8664 で確認してください。\n'
    printf -- '- Ubuntu AMD64: `dpkg --print-architecture` が `amd64` であること。ARM64 パッケージを混在させないでください。\n'
    printf -- '- QEMU 配下では `uname -m` だけをユーザーランドのアーキテクチャ証明にしないでください。\n\n'

    printf '## 12. アップグレード\n\n'
    printf -- '- 通常の起動はツールをアップグレードしません。明示的に `./5os-up.sh --upgrade` を使います。\n'
    printf -- '- 記録されたバージョンは導入済みの値であり、最新版であり続ける保証ではありません。\n\n'

    printf '## 13. 音声\n\n'
    printf -- '- 経路: %s。\n' "$audio_route"
    printf -- '- Fusion のサウンドカード入力デバイスは VM ごとに選択します。ホストのグローバル既定は変更しません。\n'
    printf -- '- Windows の SSH はセッション 0 で動くため、音声は対話セッションのランチャー経由です。\n'
    printf -- '- 物理マイクの音響特性と VoIP 品質は、このブートストラップでは保証しません。\n'
    printf -- '- TCC や Windows のマイク許可が拒否された場合は blocked として報告し、成功扱いにしません。\n\n'

    printf '## 14. 永続性\n\n'
    printf -- '- VM ディスク: `%s`（永続）。\n' "$vm_root"
    printf -- '- コンテナ `%s` は書き込みレイヤーを保持します。`--rm` は使わず、通常起動では作り直しません。\n' "$container_name"
    printf -- '- 鍵、SSH 設定、ソース、導入済みパッケージ、コンテナ状態は up/down をまたいで残ります。\n'
    printf -- '- コンテナの再作成と破壊的復旧は、明示的な確認を伴う別操作です。\n\n'

    printf '## 15. 操作: 起動・停止・状態・修復\n\n'
    printf '```sh\n'
    printf './5os-up.sh --plan     # 順序付き計画を表示\n'
    printf './5os-up.sh --check    # 診断のみ。ready を主張しない\n'
    printf './5os-up.sh            # 構築または再開\n'
    printf './5os-down.sh --status # 現在の管理状態\n'
    printf './5os-down.sh          # 安全に停止。削除しない\n'
    printf './5os-audio-test.sh    # 5コンテキストのマイク経路テスト\n'
    printf '```\n\n'
    printf -- '- ログ: `%s/logs/`。中断した工程は同じ手動ステップから再開します。\n' "$state_root"
    printf -- '- 修復は事実を再検証し、不足だけを再導入します。ユーザーデータは消しません。\n\n'

    printf '## 16. 制約\n\n'
    printf -- '- AMD64 ユーザーランドは AMD64 実機でも AMD64 カーネルでもありません。タイミングと命令カバレッジは異なります。\n'
    printf -- '- 音声は `wav/sample.wav` を BlackHole に流し、5コンテキストすべてで非無音波形を確認します（サンプルがある場合）。\n'
    printf -- '- VoIP 品質、コーデック、NAT 越え、長時間通話の安定性はアプリケーション側の試験です。\n'
    printf -- '- Windows の OOBE、ライセンス、初回の昇格ブートストラップは人による操作です。\n\n'

    printf '## 17. コマンド一覧とレポート\n\n'
    printf '| 操作 | コマンド |\n'
    printf '|---|---|\n'
    printf '| Windows ARM64 | `ssh %s` |\n' "$a_win_arm"
    printf '| Windows AMD64 | `ssh %s` |\n' "$a_win_amd"
    printf '| Ubuntu ARM64 | `ssh %s` |\n' "$a_ubu_arm"
    printf '| Ubuntu AMD64 | `ssh %s` |\n\n' "$a_ubu_amd"
    printf -- '- 構造化レポート: `%s/state/readiness.json`\n' "$state_root"
    printf -- '- このドキュメント: `%s/state/%s`\n' "$state_root" "$doc_name"
    printf -- '- 状態マニフェスト: `%s/state/manifest.json`\n' "$state_root"
  } | redact_text
}
