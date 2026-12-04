**BlackHole 2ch** をインストールすれば、物理マイクを接続しなくても、macOS に入力デバイスを用意できます。さらに、音声ファイルをその仮想デバイスへ再生し、開発中のアプリに「マイク入力」として渡せるため、Claude Code に録音・音声認識などの結合テストを実行させる構成にも使えます。 [github](https://github.com/existentialaudio/blackhole)

ここで扱うのは Claude Code 自体の音声入力機能ではなく、Claude Code が開発・実行するアプリのオーディオ入力です。

## 最小構成

BlackHole は「出力された音が、そのまま入力側に届く」仮想オーディオケーブルです。物理的なオーディオ機器を経由せず、次の経路を構成できます。 [github](https://github.com/existentialaudio/blackhole)

```text
テスト音声の再生プロセス
    ↓ 出力先：BlackHole 2ch
BlackHole
    ↓ 入力元：BlackHole 2ch
開発中のアプリ
    ↓
録音・VAD・音声認識などの検証
```

今回の用途なら、機器セットや複数出力装置を作らず、BlackHole を直接使う構成で十分です。人間が同時に音を聞く経路は不要だからです。 [github](https://github.com/existentialaudio/blackhole)

### 1. インストール

```bash
brew install --cask blackhole-2ch
brew install switchaudio-osx
```

インストール後、Mac を再起動します。Homebrew の BlackHole パッケージも再起動を必要としています。 [formulae.brew](https://formulae.brew.sh/cask/blackhole-2ch)

`switchaudio-osx` は、既定の入出力デバイスを CLI から選択するツールです。 [github](https://github.com/deweller/switchaudio-osx/)

### 2. 入力デバイスを設定

再起動後、次を実行します。

```bash
# 入力デバイス一覧
SwitchAudioSource -a -t input

# 既定の入力を BlackHole に設定
SwitchAudioSource -t input -s "BlackHole 2ch"

# 設定確認
SwitchAudioSource -c -t input
```

これで、既定の入力デバイスを使うアプリに BlackHole を選ばせられます。アプリ独自のデバイス選択がある場合は、そちらでも BlackHole を指定してください。 [github](https://github.com/existentialaudio/blackhole)

## 実際の音声を使ってテストする場合

**デバイスが存在すること**と、そこからテストに必要な音が入ることは別です。BlackHole の入力へ音声を渡すには、再生側の出力先も BlackHole にします。 [github](https://github.com/existentialaudio/blackhole)

CLI 中心なら、次の構成が簡単です。

```bash
# 既定の出力も BlackHole にする
SwitchAudioSource -t output -s "BlackHole 2ch"

# 既定の入出力を確認
SwitchAudioSource -c -t input
SwitchAudioSource -c -t output
```

この設定では、システムの既定出力を使って再生した音を、BlackHole を入力にしたアプリで取得できます。再生アプリが独自に出力デバイスを指定している場合は、その設定も合わせます。 [github](https://github.com/existentialaudio/blackhole)

Claude Code に実装させるテストは、次の順序にすると明確です。

1. 対象アプリで BlackHole の入力ストリームを開く。
2. 録音開始・準備完了を確認する。
3. 別プロセスで、既知の WAV ファイルを BlackHole へ再生する。
4. 録音データの長さ・音量・認識結果などを検査する。
5. プロセスを停止し、結果を保存する。

これは BlackHole のアプリ間ルーティングを利用したテスト設計です。単なる「入力デバイスが列挙できる」確認だけでなく、実際の入力経路まで検証できます。 [github](https://github.com/existentialaudio/blackhole)

ただし、対象アプリ自身の再生音も同じ BlackHole へ送ると、その音も入力に戻ります。通話アプリなどでは、テスト音声の注入先と対象アプリの再生先を区別する設計にしてください。 [github](https://github.com/existentialaudio/blackhole)

## サーバー運用で残る注意点

### マイク権限は別途必要

**マイク権限**は、デバイスの有無とは別問題です。macOS はマイクだけでなくオーディオ入力デバイスへのアクセスにも許可を求めます。BlackHole を入れたからといって、開発アプリの入力権限まで自動的に解決するわけではありません。 [support.apple](https://support.apple.com/en-jo/guide/mac-help/mchl7fa8e3cc/mac)

初回は画面共有などで GUI に入り、実際のテストを起動して、必要な許可を済ませておくのがよいです。確認先は「システム設定 → プライバシーとセキュリティ → マイク」です。 [support.apple](https://support.apple.com/en-jo/guide/mac-help/mchl7fa8e3cc/mac)

SSH やバックグラウンド実行まで含めた無人運用は、普段使う起動経路で入力ストリームを開けるか確認してから移行してください。デバイス一覧の確認だけで完了扱いにせず、実際の録音成功を初期セットアップの合格条件にする、ということです。

### テスト環境の到達範囲

今回の構成で狙うべき検証範囲は、次のように分けると明確です。

| 検証項目 | 扱い |
|---|---|
| 入力デバイスの列挙・選択 | BlackHole を対象に確認 |
| 入力ストリームの開始・停止 | 実際のアプリから開いて確認 |
| PCM 取得・VAD・音声認識 | 既知の音声ファイルを注入して確認 |
| 物理マイクの音質・環境雑音・実機固有の挙動 | 物理デバイスを使う別テストに分離 |

BlackHole はアプリ間の音声転送を提供するもので、物理マイクの音響特性を再現するものではありません。 [github](https://github.com/existentialaudio/blackhole)

今回なら、まず「BlackHole 2ch を導入して既定入力に設定」。その上で Claude Code のテスト手順に「既知の WAV を注入し、実際に録音できることを検査する」を組み込む構成が適しています。
