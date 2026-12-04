# FiveOS

1台の Apple Silicon Mac Studio 上に、5つのターゲットからなる永続的な開発・実行環境を構築します。

状態: この Mac Studio で構築と検証が完了しています。`readiness.json.overall =
ready`、G01–G14 はすべて合格です。このホストには物理マイクが無いため、音声は
BlackHole の仮想ループバックを使用します。詳細は `TEST-REPORT.md` を参照してください。

## できること

FiveOS は1台の Mac 上に、5つのアドレス可能なターゲットを提供します。

- macOS ARM64、Windows ARM64、Ubuntu ARM64 で同じコードをネイティブにビルド・テストできます。
- 同じマシン上で AMD64 版もビルド・テストできます。Windows AMD64 は Windows の x64 エミュレーション、Ubuntu AMD64 は永続コンテナ内の QEMU ユーザーモードエミュレーションで動作します。
- 5つのターゲットすべてで SSH により非対話でコマンドを実行し、`scp`/`sftp` でファイルを転送できます。
- 追加ツールなしで各ターゲットの管理者権限に到達できます。Ubuntu とコンテナは `sudo`、Windows は `fiveos-admin` ブローカー、macOS ホストは `sudo` です。
- セッションをまたいで環境を保持します。VM ディスク、ゲストのホーム、導入済みパッケージ、コンテナの書き込みレイヤー、SSH 鍵、エイリアスは `5os-down.sh` の後の `5os-up.sh` でも残ります。
- 5コンテキストすべてでマイク音声をキャプチャできます。提供された WAV を仮想ループバックへストリームする経路も含みます。
- 1つのスクリプトと構造化された readiness 出力で、構築・再開・検証・診断ができます。

AMD64 カーネルや AMD64 ハードウェアは提供しません。AMD64 ターゲットはユーザーランド環境です。物理マイク、公開 SSH、Windows ライセンスの自動化も提供しません。「制約」を参照してください。

## 仕組み

FiveOS はホストの制御プレーン、2つの Fusion VM、永続コンテナを接続します。

- 制御プレーンはこのディレクトリの `5os-up.sh`、`5os-down.sh`、`lib/` です。状態は `~/.fiveos` に記録され、再実行しても安全です。
- VMware Fusion は2つの VM を動かします。既存の Windows 11 ARM64 VM（再インストールせず採用）と、スクリプトが作成する Ubuntu 26.04 ARM64 VM です。
- Windows は1つの VM と2つの SSH ユーザーで両アーキテクチャを提供します。ユーザー名が PowerShell のプロセスアーキテクチャを選びます。`fiveos-arm64` は ARM64 PowerShell、`fiveos-amd64` は Windows の x64 エミュレーション上の AMD64 PowerShell です。
- Ubuntu はネイティブ ARM64 ゲストと、永続 AMD64 コンテナ `fiveos-amd64-dev` を動かします。コンテナは QEMU の `binfmt` 登録を使うため、AMD64 カーネルなしで AMD64 バイナリを実行できます。
- ネットワークは Fusion の専用 NAT です。ゲートウェイ 192.168.83.1、Windows 192.168.83.10、Ubuntu 192.168.83.11。コンテナの sshd は Ubuntu VM のループバック 2222 にのみ公開し、SSH の `ProxyJump` で到達します。
- 音声はホストの BlackHole 2ch ループバックから各 VM の仮想サウンドカード入力へ流れます。Windows は SSH セッションに音声エンドポイントが無いため、対話セッションのエージェントでキャプチャします。コンテナは Ubuntu VM の PulseAudio ソケットを共有します。
- 構築はステージ S00–S15 を進み、手動ステップ M01–M18 で停止し、機能ゲート G01–G14 を評価します。失敗またはブロックされたステップで実行は止まり、次の実行は最初の未完了項目から再開します。
- `5os-down.sh` は VM とコンテナを停止しますが、ディスク、コンテナ、鍵、状態は削除しません。

## 実測環境（2026-11-20、この Mac Studio）

ここには検証マシンで観測した事実を記録します。別の Mac では異なる場合があります。

- Fusion 26.0.1、build 25689522。vmrun/vmcli が利用可能。
- Windows 11 ARM64 VM は導入済み（正確なローカライズ済みバンドルパスは `~/.fiveos/state/manifest.json` に記録）、4 vCPU、8192 MB、暗号化 vTPM、NAT。
- Ubuntu 26.04 ARM64 VM は `~/FiveOS-VMs/FiveOS-Ubuntu-2604-ARM64.vmx` に自動作成済み。AMD64 コンテナは `fiveos-amd64-dev`。
- `vmnet1` は存在しません。Fusion 26 は NAT を `bridge101`（192.168.83.1）として公開します。スクリプトはこれを検出し、NAT 上で Windows 192.168.83.10、Ubuntu 192.168.83.11 の静的アドレスを使います。NAT は Mac 内に閉じています。
- Windows 11 Home も対象です。既存 VM は自動採用され、M10 のインストール案内は省略されます。
- Ubuntu VM は `vmcli` で自動作成します。Ubuntu ISO は `autoinstall` カーネル引数付きで再作成され、インストーラの確認プロンプトを出しません。
- Windows のブートストラップは、昇格した PowerShell で実行する1つのコマンドです。OpenSSH、2ユーザー、ディスパッチャ、SYSTEM broker、鍵、ファイアウォール規則、静的アドレス、音声セッション用の自動ログオンを導入します。
- BlackHole 2ch をホスト入力のループバックとして導入済みです。Ubuntu と Windows のサウンドカードがこれを転送します。この Mac に物理マイクはありません。
- Fusion は VM 暗号化パスワードをログイン Keychain に保存します。vmrun の電源操作で Keychain の許可ダイアログが1回出るので、「常に許可」を選んでください。
- Ubuntu VM はヘッドレスで作成されるため、Fusion のライブラリには一度 **ファイル → 開く** を実行するまで表示されません（「Fusion ライブラリ」参照）。

## ターゲット

各ターゲットは1つの同一性、1つのシェル、1つの既定ツールチェーンを持ちます。

| ID | OS / アーキテクチャ | 場所 | シェル | 既定ツールチェーン |
|---|---|---|---|---|
| `macos-arm64` | macOS ARM64 | ホスト | zsh/bash | ホストの clang/Rust/Node |
| `windows-arm64` | Windows 11 ARM64（Home または Pro） | Fusion VM | PowerShell 7 ARM64 | `aarch64-pc-windows-msvc` |
| `windows-amd64` | Windows AMD64 ユーザーランド | 同じ VM、x64 変換 | PowerShell 7 AMD64 | `x86_64-pc-windows-msvc` |
| `ubuntu-arm64` | Ubuntu 26.04 ARM64 | Fusion VM | Bash | `aarch64-unknown-linux-gnu` |
| `ubuntu-amd64` | Ubuntu 26.04 AMD64 | Ubuntu VM 内の永続コンテナ | Bash | `x86_64-unknown-linux-gnu` |

## 前提条件

初回実行の前に、ホストがこれらの要件を満たす必要があります。

- Mac Studio、Apple Silicon、macOS 15 以上。検証済みの基準は macOS 26.5.2。
- 12 コア以上、32 GiB RAM、空きディスク 300 GiB 以上。既定の見積もりは約 212 GiB（Windows 100、Ubuntu 80、コンテナ約20、イメージ約12）。
- VM の既定割り当ては Windows が 4 vCPU・8 GiB（実測）、Ubuntu が 4 vCPU・10 GiB。`--plan` は Windows に最大 12 GiB を見込み、ホストに最低 10 GiB を残します。
- 初回構築は通常 1〜3 時間です。Windows と Visual Studio のダウンロードが大半を占めます。以降の実行は導入済み状態を再利用します。
- VMware Fusion Pro 26H1u1 / 26.0.1 以上。無料の個人・教育・商用ライセンスで、キーは不要。
- Windows 11 ARM64 ISO と有効な Windows ライセンス。Fusion によるダウンロードも可能。Windows 11 Home で可、キーがあれば Professional が望ましい。
- Ubuntu 26.04.1 ARM64 ISO。スクリプトがダウンロードし、SHA-256 を検証します。
- ホストのコマンド: `bash` 3.2、`curl`、`jq`、`shasum`、`ssh`、`ssh-keygen`、`scp`、`shlock`、`hdiutil`、`uuidgen`、`security`、`python3`、`openssl`、`cargo`（音声プローブ）、`swift`（任意の TCC 補助）。
- 任意: `gnupg`（Ubuntu 署名検証）、`blackhole-2ch`（仮想音声入力）。

## 初回実行

構築は再開可能です。同じコマンドが開始と再開の両方を担います。

```sh
cd docs/fiveos
./5os-up.sh --plan        # 読み取り専用: 検出した事実、工程、人手の手順、
                          # 安全上の制限、リソース、所要時間、再開位置
./5os-up.sh               # 構築または再開。プロンプトは stderr
```

手動ステップは1つずつ表示されます。各ステップは ID、理由、正確な操作/UI パス、
影響、機能確認、経過待機時間、キーを表示します。`o` は設定画面を開き、`r` は再表示、
`q` は安全に停止します。Enter は承認ではありません。スクリプトは実際の確認を
ポーリングし、合格したときだけ次へ進みます。

非対話:

```sh
./5os-up.sh --noninteractive   # 未完了の M-ID を残して exit 3。ハングしない
```

診断:

```sh
./5os-up.sh --check            # 読み取り専用。NOT READY。成功文書は出さない
./5os-up.sh --check --json     # 該当箇所で構造化結果
```

再開: 同じコマンドを再実行します。状態と証拠は永続です。永続データは削除しません。
ホストの再起動はスクリプトが実行せず、案内して exit 3 します。

## 手動ステップ（MIP）

MIP は手動ステップを1つずつ表示し、機能確認が合格したときだけ進みます。

| ID | 操作 | 確認方法 |
|---|---|---|
| M01 | Broadcom ポータルから Fusion DMG をダウンロードし `~/.fiveos/cache/downloads/` に保存 | DMG の存在 / Fusion 導入済み |
| M02 | Fusion を起動しライセンスに同意（導入自体は自動） | アプリ + バージョン + `vmrun` |
| M03 | Gatekeeper にブロックされた場合「このまま開く」 | アプリ起動 / `vmrun` |
| M04 | VMware のシステムソフトウェア/機能拡張を許可 | `systemextensionsctl`/`kextstat` + `vmnet1` + `vmrun` |
| M05 | 機能拡張が必要な場合のみ Reduced Security。明示同意が前提 | 再起動後の `vmnet1` + `vmrun` |
| M06 | Fusion のマイク TCC | ゲストでの実キャプチャ |
| M07 | プローブプロセスのマイク TCC | `AVCaptureDevice` の状態 + キャプチャ |
| M08 | BlackHole 2ch を導入（自動。必要なら sudo 1回） | pkg レシート + CoreAudio デバイス |
| M09 | 音声ドライバ/機能拡張のため macOS を再起動 | 起動時刻 + デバイス |
| M10 | Windows 11 ARM64 の導入、OOBE、VMware Tools | SSH |
| M11 | Windows の初回昇格ブートストラップ（コピー&ペースト1コマンド） | `bootstrap.json` + 両 SSH ユーザー |
| M12 | Windows のマイク プライバシー（ブートストラップで自動） | ConsentStore + キャプチャ |
| M13 | 音声セッション用の Windows 自動ログオン | 生成パスワードで自動化。セキュリティ上のトレードオフを記録 |
| M14 | Ubuntu の自動インストール（vmcli で VM 作成、autoinstall カーネル引数、CIDATA シード） | SSH + ロケール |
| M15 | VM ごとの Fusion サウンドカード入力デバイス | ゲストでのキャプチャ |
| M16 | 物理マイクを使う代替経路 | ホスト入力のキャプチャ |
| M17 | macOS のローカルネットワーク許可 | vmnet1 アドレスへの `ssh` |
| M18 | ペイロード待受のホストファイアウォール許可、またはペイロード ISO 代替 | 取得 + SHA-256 |

拒否と保留は別です。TCC/ConsentStore/許可が拒否された場合は blocked（exit 3）で
停止します。TCC データベースの編集、UAC の無効化、SIP/kext の迂回、SSH の
グローバル迂回は行いません。

## 構築ステージ

`5os-up.sh` はステージごとの状態を `~/.fiveos/state/manifest.json` に記録します。
ステージ名は `--plan`、`--verbose`、ログで共通に使われる語彙です。

| ステージ | 目的 |
|---|---|
| S00 | 事前確認: ホスト情報、必須コマンド、Fusion、リソース、競合 |
| S01 | Fusion: アプリ、バージョン、`vmrun`/`vmcli`、専用ネットワーク |
| S02 | ホストツール: 必須コマンド、任意の JS/GPG 判断 |
| S03 | SSH 識別: 管理鍵、known_hosts、設定の Include |
| S04 | ネットワーク: 専用サブネットと静的アドレス |
| S05 | イメージ: Windows ISO の提供、Ubuntu ISO の取得と検証 |
| S06 | VM 探索: 管理対象または採用 VM の同一性を上書きせず検証 |
| S07 | Windows 導入: OOBE 完了、SSH 到達可能 |
| S08 | Ubuntu 導入: 自動インストール完了、SSH 到達可能 |
| S09 | Windows ブートストラップ: ディスパッチャ、ブローカー、鍵、ファイアウォール、ユーザー |
| S10 | Ubuntu ブートストラップ: パッケージ、ロケール、Docker、binfmt、静的アドレス、SSH |
| S11 | Windows ツールチェーン: PowerShell、Git、Node、Rust、MSVC、CMake、Ninja、日本語 |
| S12 | コンテナ: イメージ、稼働コンテナ、sshd 到達可能 |
| S13 | 音声: デバイス列挙、キャプチャ経路の検証 |
| S14 | 検証: G01–G14、初回構築時は永続性の往復 |
| S15 | 公開: readiness JSON と Markdown を原子的に書き込み |

## CLI

`5os-up.sh`:

```
--state-dir DIR   --vm-dir DIR   --config FILE
--noninteractive  --plan  --check  --persistence-check
--adopt-windows PATH  --adopt-ubuntu PATH
--alias-prefix P  --upgrade  --json  --verbose
--lang en|ja      --help
```

`5os-down.sh`:

```
--state-dir DIR   --config FILE   --noninteractive
--graceful-stop   --status        --verbose
--lang en|ja      --help
```

`--lang ja` を指定すると、最終的な利用ドキュメント（`FIVEOS_USAGE.ja.md`）、
手動ステップの案内、CLI ヘルプが日本語になります。既定は英語です。診断ログは
国際的なデバッグのため英語のままです。

## 終了ステータス

スクリプトの終了コードは自動化のための安定した契約です。

| コード | 意味 |
|---|---|
| 0 | 必須作業と全ゲートが合格 |
| 2 | 使い方の誤り |
| 3 | ユーザー操作が必要 / 拒否 / 中止 |
| 4 | 前提条件の失敗 |
| 5 | 構築の失敗 |
| 6 | 検証失敗 / 未完了 |
| 7 | ライフサイクルロックの競合 |
| 8 | 安全でない / 未完了の停止 |
| 9 | 縮小スコープの結果 |
| 10 | 内部エラー |

## 状態

既定のルートは `~/.fiveos`、VM ルートは `~/FiveOS-VMs`。

```
~/.fiveos/state/manifest.json      正式な状態（0600、原子的更新）
~/.fiveos/state/readiness.json     構造化ゲート/レポート
~/.fiveos/state/FIVEOS_USAGE.md    直近の成功ドキュメント（英語）
~/.fiveos/state/FIVEOS_USAGE.ja.md 日本語指定時のドキュメント
~/.fiveos/keys/id_ed25519_fiveos   管理 SSH 鍵（0600）
~/.fiveos/ssh/config               ~/.ssh/config から1行で Include
~/.fiveos/ssh/known_hosts          厳格なホスト鍵
~/.fiveos/logs/                    秘匿情報を除去したログ
~/.fiveos/cache/downloads/         イメージ/インストーラ
~/.fiveos/run/lifecycle.lock       shlock
```

`FIVEOS_*` 設定: `FIVEOS_HOME`、`FIVEOS_VM_DIR`、`FIVEOS_WINDOWS_ISO`、
`FIVEOS_UBUNTU_ISO`、`FIVEOS_FUSION_DMG`、`FIVEOS_WINDOWS_CPUS/RAM_MB/DISK_GB`、
`FIVEOS_UBUNTU_CPUS/RAM_MB/DISK_GB`、`FIVEOS_TZ`、`FIVEOS_JA_LOCALE`、
`FIVEOS_ALIAS_PREFIX`、`FIVEOS_NODE_VERSION`、`FIVEOS_ENABLE_BLACKHOLE`、
`FIVEOS_BLACKHOLE_DEVICE`、`FIVEOS_ALLOW_AUTOLOGON`、`FIVEOS_LANG`。

## ログと診断

読み取り専用の診断は構築処理から分離されています。

- `~/.fiveos/logs/` に秘匿情報を除去したログがあります。`--verbose` でコンソール出力が増えます。
- `./5os-up.sh --check` は読み取り専用です。ゲートが失敗すると NOT READY を表示し、成功文書は書きません。
- `./5os-up.sh --check --json` は該当箇所で構造化結果を返します。
- `~/.fiveos/state/readiness.json` は各ゲートの結果と `overall`（`ready` または `degraded`）を記録します。`~/.fiveos/state/manifest.json` が正式な状態です。
- `./5os-up.sh --plan` は検出した事実、工程、手動ステップ、行わないこと、リソース、所要時間の見積もり、再開位置を表示します。
- `~/.fiveos/run/lifecycle.lock` はライフサイクル操作を直列化します。稼働中プロセスが保持するロックは exit 7、古いロックは自動的に再取得されます。
- `./5os-down.sh --status` は何も変更せずに稼働状況を報告します。

## SSH

4つのエイリアスはすべて、1つの管理ファイルに定義された実際の SSH 宛先です。

```sh
ssh fiveos-win-arm64       # PowerShell 7 ARM64
ssh fiveos-win-amd64       # x64 変換上の PowerShell 7 AMD64
ssh fiveos-ubuntu-arm64    # Bash ARM64
ssh fiveos-ubuntu-amd64    # 永続コンテナ内の Bash AMD64（ProxyJump）
```

設定: `~/.fiveos/ssh/config`。`~/.ssh/config` から1行で読み込みます。
ホスト鍵は厳格、IdentitiesOnly、グローバル迂回なし。エイリアスはシェル関数ではなく
実際の SSH 宛先です。この Mac の専用経路は vmnet1 ではなく Fusion NAT
（`bridge101`）です。初回ブートストラップ後、Windows は 192.168.83.10、Ubuntu は
192.168.83.11 です。`scp`/`sftp` は各エイリアス経由で実装され、構築中に実際に
使われています。4つのエイリアスはすべて実ゲストでコマンドを実行できます。

例:

```sh
ssh fiveos-win-arm64 'node -p process.arch'
ssh fiveos-win-amd64 'node -p process.arch'
ssh fiveos-ubuntu-arm64 'dpkg --print-architecture'
ssh fiveos-ubuntu-amd64 'dpkg --print-architecture'
ssh fiveos-ubuntu-amd64 'exit 7'; echo $?
scp file fiveos-ubuntu-arm64:/home/fiveos/
```

### Fusion ライブラリ

両方とも実際の Fusion VM です。Ubuntu VM は `vmcli` が `~/FiveOS-VMs` に
ヘッドレスで作成するため、登録するまで Fusion のライブラリに表示されません。
VMware は CLI からの登録を提供していません。Fusion で一度 **ファイル → 開く** から
`~/FiveOS-VMs/FiveOS-Ubuntu-2604-ARM64.vmx` を開く（またはライブラリへドラッグ）
してください。これは表示だけの問題で、SSH や稼働中の VM には影響しません。

Windows の管理者操作:

```powershell
fiveos-admin -- whoami /user
fiveos-admin -- winget install --id <Package.Id> -e
```

Windows の音声操作は対話セッションで実行します:

```powershell
fiveos-audio -- C:\fiveos\bin\fiveos-audio-probe-arm64.exe capture --seconds 2 --json
```

SSH プロセスはセッション 0 にあり、音声エンドポイントを持ちません。ランチャーは
必須であり、その意味は隠さず文書化しています。

## アカウントと管理者権限

SSH は管理鍵のみで認証し（`PasswordAuthentication no`）、どのエイリアスも root シェルを開きません。管理者権限は明示的に取得します。

| コンテキスト | ログイン | 管理者権限の経路 |
|---|---|---|
| macOS ホスト | 利用中の macOS ユーザー | Terminal の `sudo`。FiveOS はホストのパスワードを保存しません |
| Windows ARM64 | `fiveos-arm64` | `fiveos-admin -- <コマンド>` |
| Windows AMD64 | `fiveos-amd64` | `fiveos-admin -- <コマンド>` |
| Ubuntu ARM64 | `fiveos` | `sudo -n <コマンド>` |
| Ubuntu AMD64 コンテナ | `fiveos`（uid 1000） | `sudo -n <コマンド>` |

Mac から管理者コマンドを実行する例:

```sh
sudo whoami                                             # macOS ホスト
ssh fiveos-win-arm64 'fiveos-admin -- whoami /user'     # Windows ARM64
ssh fiveos-win-amd64 'fiveos-admin -- whoami /user'     # Windows AMD64
ssh fiveos-ubuntu-arm64 'sudo -n id'                    # Ubuntu ARM64
ssh fiveos-ubuntu-amd64 'sudo -n id'                    # Ubuntu AMD64 コンテナ
```

Windows の詳細:

- `fiveos-arm64` と `fiveos-amd64` はローカルの Administrators に所属しますが、Windows OpenSSH の管理者セッションはフィルタ済みトークンになります。`fiveos-admin` は、スケジュールタスクで SYSTEM として動くブローカーへコマンドを送ります。名前付きパイプの ACL は SYSTEM と2つの管理ユーザーだけを許可します。
- `ssh fiveos-win-arm64 'fiveos-admin -- whoami /user'` は `NT AUTHORITY\SYSTEM` を返します。マシン全体へのソフトウェア導入や保護された設定の変更は、この経路を標準とします。
- `fiveos-audio -- ...` は対話セッションに結び付いた別のブローカーです。SSH セッションはセッション 0 で音声エンドポイントを持たないため、マイクキャプチャにはこれが必須です。
- 管理ユーザーのパスワードはブートストラップのたびに再生成されます。平文は `fiveos-arm64` の Windows 自動ログオンレジストリ値にだけ書き込まれ、マニフェストやレポートには書きません。再生成するにはブートストラップを再実行します。
- 管理 SSH 鍵は `~/.fiveos/keys/id_ed25519_fiveos` です。公開鍵は Windows の `administrators_authorized_keys` と Ubuntu の `authorized_keys` に導入されます。

Ubuntu の詳細:

- `/etc/sudoers.d/90-fiveos` が Ubuntu VM とコンテナの `fiveos` に `ALL=(ALL) NOPASSWD:ALL` を許可します。
- `ssh fiveos-ubuntu-arm64 'sudo -n id'` でパスワードなし sudo を確認できます。
- `ssh -t fiveos-ubuntu-arm64 'sudo -i'` で root シェルを開けます。
- コンテナも同じ経路です: `ssh fiveos-ubuntu-amd64 'sudo -n id'`。
- コンテナは Ubuntu VM 経由で到達し、NAT 上に独自のアドレスを持ちません。

## ネットワークとポート

アドレスは Fusion の専用 NAT 内で静的です。

| 項目 | 値 |
|---|---|
| 専用ネットワーク | Fusion NAT、192.168.83.0/24、ゲートウェイ 192.168.83.1（この Mac では `bridge101`） |
| Windows VM | 192.168.83.10:22 |
| Ubuntu VM | 192.168.83.11:22 |
| AMD64 コンテナ | Ubuntu VM 内の 127.0.0.1:2222。`ProxyJump` で到達 |

- NAT は Mac 内に閉じており、LAN にはブリッジしません。FiveOS は公開 SSH リスナーを開きません。
- ゲストは NAT 経由でインターネットへ到達します。
- Docker デーモンは Ubuntu VM 内だけにあり、Docker TCP API も特権コンテナもありません。
- ホストから VM アドレスへ到達するには macOS のローカルネットワーク許可が必要です（M17）。拒否は blocked であり、成功ではありません。
- Windows ファイアウォールは既定で ICMP を遮断するため、`ping 192.168.83.10` が失敗しても `ssh fiveos-win-arm64` は成功することがあります。確認は TCP 22 で行ってください。

## 永続性

永続性は停止方法ではなく設計の性質です。

- VM ディスク、ゲストのホーム、リポジトリ、パッケージ、SSH 鍵、エイリアス、
  コンテナの書き込みレイヤー、コンテナのホスト鍵は up/down をまたいで残ります。
- コンテナ `fiveos-amd64-dev`: `--rm` なし、自動再作成なし、`unless-stopped`。
- `5os-down.sh` は停止だけを行い、削除しません。強制電源オフ、スナップショット
  復元、ホストのシャットダウン、無関係な Fusion/コンテナ操作は行いません。
- 初回の完全構築では、停止・起動のセンチネル往復（`G13`）を実行します。
- 破壊的な修復・再作成は別操作で、明示的な確認を伴います。

## 音声

このホストの音声は仮想ループバック経路であり、物理マイクではありません。

- 物理デバイスは macOS が保持し、Fusion の仮想サウンドを使います。USB パススルーは
  既定ではありません。
- この Mac Studio に物理入力はありません。`blackhole-2ch` がホスト保持の仮想
  ループバックを提供します（管理者認証1回とホスト再起動1回）。
- VM ごとのサウンドカード入力デバイス: BlackHole 2ch または物理入力。ホストの
  グローバル既定は変更しません。
- プローブ: `probes/audio` の Rust（`cpal`）→ macOS CoreAudio、Windows WASAPI、
  Linux ALSA→Pulse。ALSA の `default` 経路を優先し、Ubuntu ゲストは
  `libasound2-plugins` 経由で PipeWire に接続します。デバイス、フレーム数、
  min/max/RMS、ストリームエラーを報告します。
- 5つのコンテキストすべてで順にキャプチャします: macOS ホスト、対話セッション
  エージェント経由の Windows ARM64/AMD64、Ubuntu ARM64、コンテナ内の Ubuntu
  AMD64。G12 は `wav/sample.wav` を BlackHole に流し、フレームが届くだけでなく
  非無音の波形を要求します。
- `./5os-audio-test.sh` は同じ経路テストを任意のタイミングで実行します。提供された
  16-bit/16 kHz/mono WAV の連続発話区間をストリームし、5コンテキストすべてで RMS
  とピーク間振幅を検証します。ストリーム先は BlackHole なのでホストのスピーカーから
  は聞こえません。サンプルは `wav/sample.wav` です。無い場合、G12 はフレーム到達
  のみの確認に戻り、信号テストは成功を主張せず exit 1 になります。別のファイルや
  区間を使う場合は、プローブを直接実行します:
  `probes/audio/target/release/fiveos-audio-probe stream --file <wav> --device "BlackHole 2ch" --start <秒> --duration <秒> --loop --seconds <秒>`。
  物理マイクの音響特性と VoIP 品質は別途未検証の主張として扱います。

## 停止

停止は既定で穏やかに行い、状態を破壊しません。

```sh
./5os-down.sh --status
./5os-down.sh
./5os-down.sh --noninteractive --graceful-stop
```

技術的に可能な範囲で、管理対象のビルド/テスト/音声を検出します。対話時は確認、
非対話で `--graceful-stop` が無い場合は exit 8 で何も変更しません。VM は vmrun の
ソフト停止、次に SSH からの電源オフ、と段階的に停止し、待機時間を制限します。
未完了の停止は exit 8 で正直に報告し、リソースは残します。

## 削除とリセット

`5os-down.sh` は停止だけを行います。FiveOS に purge コマンドはなく、永続データを自動で削除することもありません。完全削除は手動かつ破壊的です。その状態を失ってよいと判断した場合だけ、次の順で実行してください。

1. `./5os-down.sh --graceful-stop` を実行します。
2. コンテナと書き込みレイヤーを削除します: `ssh fiveos-ubuntu-arm64 'docker rm -f fiveos-amd64-dev'`。
3. 電源停止後、`~/FiveOS-VMs/` から Ubuntu VM バンドルを削除し、Fusion ライブラリからも外します。
4. Windows VM は採用した既存 VM です。FiveOS は所有も削除もしません。不要な場合だけ Fusion から削除してください。ブートストラップが入れたユーザー、スケジュールタスク、ブローカーはその VM 内に残ります。
5. `~/.fiveos`（状態、鍵、ログ、キャッシュ、readiness 出力）を削除します。
6. `~/.ssh/config` から `Include ~/.fiveos/ssh/config` の行を削除します。
7. 必要なら BlackHole をベンダーの手順でアンインストールし、残った音声経路を整理します。

データを残したリセットは `./5os-up.sh` の再実行だけです。修復は事実を再検証し、不足分だけを再導入し、ユーザー状態は消しません。

## 起動・停止・修復

これらは日常的なライフサイクル操作です。

```sh
./5os-up.sh --plan
./5os-up.sh --check
./5os-up.sh
./5os-down.sh
./5os-audio-test.sh
```

ログ: `~/.fiveos/logs/`。中断した工程は再開します。修復は事実を再検証し、不足分
だけを再導入します。ユーザー状態は消しません。更新は明示的な
`./5os-up.sh --upgrade` のみです。

## 検証

検証はローカルスイート、実機 readiness ゲート、音声専用テストを組み合わせます。

```sh
./tests/run-tests.sh              # ローカルスイート
./5os-up.sh --check               # 読み取り専用の readiness
./5os-up.sh --persistence-check   # 停止・起動の往復だけを実行
./5os-audio-test.sh               # 5コンテキストのマイク経路
```

ローカルスイートの対象: シェル構文、状態/ロック/タイムアウト、MIP のプロンプト UX、秘匿情報の除去、レポート生成、SSH 設定、Fusion/Docker/SSH のモック、停止の非破壊性、stdout の規律、ペイロードの静的安全性、WAV マイクフィーダー。2026-12-04 の実行では 19ファイル・140テストがすべて合格し、実機実行で S00–S15、G01–G14、4つの SSH エントリポイント、5コンテキストすべての非無音マイク入力を検証済みです。詳細は `TEST-REPORT.md` を参照してください。テストは専用の一時状態を作成して削除し、実環境を変更しません。

readiness ゲート:

| ゲート | 機能確認 |
|---|---|
| G01 | ホストが Apple Silicon 上の macOS |
| G02 | 管理対象の2つの VM `.vmx` の同一性が存在 |
| G03 | 両 VM が稼働中 |
| G04 | 4つの SSH エイリアスがコマンドを実行 |
| G05 | 各ターゲットが期待どおりのアーキテクチャを報告 |
| G06 | 管理者経路: Ubuntu/コンテナの sudo、Windows の SYSTEM ブローカー |
| G07 | Windows と Ubuntu に Node、npm、Git、Rust、Cargo が存在 |
| G08 | Rust ターゲットチェックが5ターゲットすべてで合格 |
| G09 | C/C++ ターゲットチェックが5ターゲットすべてで合格 |
| G10 | Node/Git ターゲットチェックが5ターゲットすべてで合格 |
| G11 | Unicode ターゲットチェックが5ターゲットすべてで合格 |
| G12 | 5コンテキストすべてで非無音の波形が届く |
| G13 | コンテナと `binfmt` が down/up の往復後も残る |
| G14 | 状態から readiness 文書を生成できる |

`~/.fiveos/state/readiness.json` の `overall=ready` は G01–G14 がすべて合格した場合だけです。`--check` は報告のみで成功文書を書きません。成功文書 `~/.fiveos/state/FIVEOS_USAGE.md`（`--lang ja` では `.ja.md`）は合格した実行の後だけ書き込まれます。

## トラブルシューティング

まずゲート結果とログを読み、一度に1つだけ変更します。

| 症状 | 対処 |
|---|---|
| VM の電源操作で Keychain のダイアログが出る | 「常に許可」を選びます。Fusion は VM 暗号化パスワードをログイン Keychain に保存します。 |
| Fusion のライブラリに Ubuntu VM が出ない | 一度 **ファイル → 開く** で `.vmx` を開きます。表示だけの問題です。 |
| `5os-up.sh` が M-ID 付きで exit 3 | その手動ステップを実行します。拒否は blocked であり、保留ではありません。 |
| exit 7 | 別のライフサイクル操作が `~/.fiveos/run/lifecycle.lock` を保持しています。待機します。古いロックは自動的に再取得されます。 |
| exit 6、または `--check` が NOT READY | `--check --json` を実行し、`~/.fiveos/state/readiness.json` の失敗ゲートを読み、`~/.fiveos/logs/` の対応ログを確認します。 |
| ゲストへの SSH が失敗する | VM の稼働とアドレスを確認します。求められたら macOS のローカルネットワーク許可（M17）を与えます。確認はポート 22 で行い、Windows は ping を遮断します。 |
| Ubuntu またはコンテナの `sudo` が失敗する | エイリアスと `fiveos` ユーザーの存在を確認します。ブートストラップがパスワードなし sudo を導入します。 |
| Windows のコマンドが昇格されない | 素のコマンドではなく `fiveos-admin -- <コマンド>` を使います。SSH セッションはフィルタ済みトークンです。 |
| 音声が無音になる | `wav/sample.wav` の存在を確認し、`./5os-audio-test.sh` を実行し、各 VM のサウンドカード入力が BlackHole か（M15）、TCC/プライバシー許可（M06、M07、M12）を確認します。 |
| 構築が中断した | 同じコマンドを再実行します。最初の未完了ステージまたは手動ステップから再開します。 |
| きれいな状態が必要 | 盲目的に削除せず、「削除とリセット」に従い、バックアップを取ります。 |

## 性能の目安

性能は各アーキテクチャが実際にどこで実行されるかで決まります。

- macOS、Windows ARM64、Ubuntu ARM64 はネイティブに実行します。
- Windows AMD64 は Windows の x64 エミュレーション、Ubuntu AMD64 は QEMU ユーザーモードエミュレーションで実行します。どちらも機能しますがネイティブより遅くなります。ベンチマーク、タイミング、命令の等価性は主張しません。
- 5ターゲットは同時に稼働できます。2つの VM がリソースの上限です。
- この構築では Windows が 4 vCPU・8 GiB、Ubuntu が 4 vCPU・10 GiB でした。`--plan` は Windows に最大 12 GiB を見込み、ホストに最低 10 GiB を残します。
- ディスク見積もりは約 212 GiB です。Windows 100、Ubuntu 80、コンテナ約20、イメージ約12。
- 初回構築は通常 1〜3 時間で、Windows と Visual Studio のダウンロードと導入が大半です。以降の実行は導入済み状態を再利用するため大幅に短くなります。

## セキュリティモデル

セキュリティ上の姿勢は意図的で、ローカル専用です。

- FiveOS はローカル開発環境であり、堅牢なマルチテナント環境ではありません。
- Fusion NAT は Mac 内に閉じており、SSH リスナーを LAN に公開しません。Docker TCP API も特権コンテナもありません。
- SSH は鍵認証のみで、ホスト鍵は厳格、`IdentitiesOnly` を使用します。
- Windows の自動ログオンは、音声エージェントに対話セッションを与えるため、生成した `fiveos-arm64` のパスワードをレジストリに保存します。これは意図的な自動化のトレードオフで、パスワードはマニフェストやレポートには書きません。
- Windows の管理者ブローカーは SYSTEM として動作し、名前付きパイプは SYSTEM と2つの管理ユーザーだけに制限されます。
- Ubuntu とコンテナは `fiveos` にパスワードなし sudo を許可します。
- FiveOS は TCC データベースの編集、UAC の無効化、SIP の無効化、kext 承認の迂回、SSH のグローバル迂回を行いません。
- VM アドレスを信頼できないネットワークへ公開したり、この構成をセキュリティ境界として扱ったりしないでください。

## 制約

これらは主張の境界であり、隠すべき欠陥ではありません。

- AMD64 ユーザーランドは AMD64 実機・実カーネルではありません。タイミングと命令の
  等価性は主張しません。
- Windows の OOBE/ライセンスと初回の昇格ブートストラップは人による操作です。
- Windows の自動ログオンは、生成したセッションパスワードを Windows の自動ログオン
  レジストリ値に保存して自動化しています。これは自動化を優先する意図的な
  トレードオフで、パスワードはマニフェストやレポートには書きません。
- Fusion はシステムソフトウェアの許可を求める場合があります。Reduced Security は
  明示同意がある場合のみで、それ以外は blocked です。
- ゲスト音声には TCC/プライバシーの許可が必要です。拒否は blocked であり、成功では
  ありません。
- このホストの音声は仮想ループバックであり、物理マイクではありません。
- 公開 SSH はなく、Docker TCP API もなく、特権コンテナもありません。

## 用語集

ドキュメントはこれらの用語を一貫して使います。

| 用語 | 意味 |
|---|---|
| ターゲット | 5つのアドレス可能な環境の1つ: `macos-arm64`、`windows-arm64`、`windows-amd64`、`ubuntu-arm64`、`ubuntu-amd64`。 |
| コンテキスト | 音声キャプチャの文脈でのターゲット。5コンテキストは5ターゲットを指します。 |
| ステージ | マニフェストに記録される構築ステップ `S00`–`S15`。 |
| 手動ステップ | MIP が正確な機能確認とともに表示する人手の操作 `M01`–`M18`。 |
| ゲート | 機能的な readiness チェック `G01`–`G14`。 |
| MIP | Manual intervention and permission protocol。1ステップずつ、正確な UI パス、機能ポーリング、明示的な拒否処理を行います。 |
| readiness | `~/.fiveos/state/readiness.json`。全ゲート合格のときだけ `overall=ready` になります。 |
| 管理鍵 | `~/.fiveos/keys/id_ed25519_fiveos` の ed25519 鍵。4つのエイリアスが使います。 |
| コンテナ | Ubuntu VM 内の永続 AMD64 Ubuntu 26.04 コンテナ `fiveos-amd64-dev`。 |
| センチネル往復 | 初回構築時に永続性を証明する down/up テスト（G13）。 |
| BlackHole | この Mac のホスト入力となる仮想ループバック音声デバイス。 |

## ファイル

ツリーは制御、ペイロード、プローブ、テストを分離しています。

```
5os-up.sh  5os-down.sh  README.md  README-JA.md  DESIGN.md  TRACEABILITY.md  TEST-REPORT.md
lib/       状態、CLI、MIP、事前確認、Fusion、SSH、ゲスト操作、検証、レポート
payload/   Windows ブートストラップ/ツールチェーン/C#、Ubuntu 自動インストール/Dockerfile
probes/    音声プローブ（Rust）、ターゲット確認
tests/     単体、モック統合、ペイロード静的検査
```

ドキュメントの対応:

- `README.md` は構築、利用、検証、復旧の操作マニュアルです。
- `README-JA.md` はこのマニュアルの日本語訳です。
- `DESIGN.md` は設計とその理由を記録します。
- `TRACEABILITY.md` は要件から実装・テストへの対応を記録します。
- `TEST-REPORT.md` は実測したテストと実機実行の結果を記録します。
- `FIVEOS_USAGE.md` は合格した実行が `~/.fiveos/state/` に生成します。

## エージェント連携

エージェントは端末出力を解析せずに構築を進められます。

- `./5os-up.sh --gate-check ID --json` は手動ステップを1つ検査し、何も書き
  込みません。終了コード 0 は合格、2 は拒否、3 は未完了、4 は不明です。
- `./5os-up.sh --pending --json` は未完了IDと `gates.json` を結合します。
- `./5os-up.sh --plan --json` はホスト情報、ステージ、前提、未完了キュー、
  再開位置を返します。
- `./5os-up.sh --resume --json` は最初の未完了ステージと再起動要否を返します。
- `./5os-up.sh --auto-step ID --json` は安全な自動化部分だけを実行します。
  consent、gui、portal、oobe、reboot、hardware、external は自動実行しません。

`gates.json` が機械可読なレジストリです。クラスは `auto`、`consent`、`gui`、
`portal`、`oobe`、`reboot`、`hardware`、`external` です。既存の終了コードと
stdout の契約は変わりません。JSON モードは `--json` があるときだけ stdout に
JSON を書きます。
