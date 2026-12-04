#!/bin/bash
# Japanese catalog for the manual intervention steps.
#
# Keyed by the stable English titles passed to mip_wait. The predicate and
# timeout remain in manual.sh; only the explanation changes language.

mip_translate_ja() {
  MIP_TITLE_JA=""
  case "$1" in
    "Download VMware Fusion")
      MIP_TITLE_JA="VMware Fusion をダウンロード"
      MIP_WHY="この Mac にはまだ VMware Fusion がありません。Broadcom アカウントの作成とライセンス同意は、スクリプトが代行できません。"
      MIP_ACTION="1. https://support.broadcom.com/group/ecx/downloads を開く
2. サインインし、VMware Cloud Foundation > Free Software Downloads を選ぶ
3. VMware Fusion Pro（現行は 26H1u1）をダウンロード
4. .dmg を次の名前で保存する:
   ${home:-$HOME/.fiveos}/cache/downloads/VMware-Fusion.dmg
別の場所を使う場合は FIVEOS_FUSION_DMG を設定して再実行してください。"
      MIP_IMPACT="Broadcom アカウントが必要です。Fusion Pro は個人・教育・商用で無料、ライセンスキーは不要です。"
      MIP_CHECK_DESC="管理ダウンロードフォルダに .dmg があり、内含アプリの codesign 検証に通るか、Fusion が導入済みであること。"
      ;;
    "Launch and license VMware Fusion")
      MIP_TITLE_JA="VMware Fusion を初回起動し、ライセンスに同意"
      MIP_WHY="Fusion の初回起動と法的なライセンス同意が残っています。管理者認証があればアプリの導入自体はスクリプトが行います。"
      MIP_ACTION="1. /Applications から VMware Fusion を開く
2. ライセンス条項に同意する
3. macOS が起動をブロックしたら、システム設定 > プライバシーとセキュリティ で「このまま開く」を選ぶ
4. ここに戻る。自動で続行します。"
      MIP_IMPACT="ライセンス同意は法的行為なので、あなたが行う必要があります。導入作業は sudo があれば自動化されます。"
      MIP_CHECK_DESC="Fusion アプリが存在し、バージョンが読め、vmrun が Fusion に問い合わせできること。"
      ;;
    "Allow VMware's system software")
      MIP_TITLE_JA="VMware のシステムソフトウェアを許可"
      MIP_WHY="macOS が VMware のネットワークコンポーネントをブロックしています。許可しないと仮想ネットワークが作られず、どちらの VM にも到達できません。"
      MIP_ACTION="1. 「開発元 VMware のシステムソフトウェアがブロックされました」と出たら「セキュリティ環境設定を開く」を押す
2. システム設定 > 一般 > ログイン項目と機能拡張 > システム機能拡張（または プライバシーとセキュリティ > セキュリティ）を開く
3. VMware, Inc. のソフトウェアを許可する
4. VMware の項目が無い場合は Fusion を終了して開き直す
5. 再起動を求められたら再起動する
6. ここに戻る。vmnet1 と vmrun を自動確認します。"
      MIP_IMPACT="macOS 全体の保護は無効化しません。署名済みの VMware コンポーネントだけを許可します。再起動が必要な場合があります。"
      MIP_CHECK_DESC="vmnet1 にアドレスがあり、vmrun が Fusion に問い合わせできること。"
      ;;
    "Reduced Security for VMware's kernel extension")
      MIP_TITLE_JA="VMware カーネル拡張のためのセキュリティ低減"
      MIP_WHY="Fusion がまだ仮想ネットワークを作れません。Apple Silicon の構成によっては、VMware のカーネル拡張に「低減セキュリティ」が必要です。"
      MIP_ACTION="この操作は Mac 全体の起動セキュリティを変更します。範囲を理解した場合だけ続けてください。
1. Mac をシャットダウンする
2. 電源ボタンを「起動オプションを読み込み中」が出るまで押し続ける
3. オプション > 続ける を選び、認証する
4. ユーティリティ > 起動セキュリティユーティリティ
5. 起動ディスク > セキュリティポリシー > 低減セキュリティ
6. 「識別された開発元によるカーネル拡張のユーザー管理を許可」を有効にし、OK の後に再起動
7. 同じコマンドを再実行する"
      MIP_IMPACT="低減セキュリティは macOS 全体の保護を弱めます。拒否しても構いませんが、この構成では Fusion のネットワークが動きません。"
      MIP_CHECK_DESC="再起動後に vmnet1 が存在し、vmrun が動作すること。"
      ;;
    "Install Windows 11 ARM64")
      MIP_TITLE_JA="Windows 11 ARM64 をインストール"
      MIP_WHY="Windows の2つのターゲットには1台の Windows VM が必要です。Microsoft アカウント、PIN、OOBE は対話設計のため、この導入だけは人による操作が必要です。"
      MIP_ACTION="1. Fusion > ファイル > 新規。「Microsoft から Windows を取得」を選び、続ける
2. Microsoft Windows 11、エディション Professional、言語 日本語 (ja-jp) を選ぶ。続けて ISO のダウンロードを待つ
3. ファームウェア: UEFI。続ける
4. VM のパスワードを入力する。仮想 TPM を保護するためで、以後の vmrun は Fusion の Keychain 項目を使います
5. 「新規仮想ディスクを作成」を選び、続けて保存
6. ウインドウ > 仮想マシンライブラリ。4 プロセッサコア、8192 MB に設定
7. VM を起動する
8. プロダクトキーの画面で「プロダクトキーがありません」を選ぶ。Windows 11 Home でも可、キーがあれば Professional が望ましい
9. ライセンスに同意し、「カスタム: Windows のみをインストール」を選ぶ
10. OOBE を完了する: 地域、キーボード、日本語のデバイス名（例: 雑草太郎）。日本語名はマルチバイトパスの検証を兼ねます
11. デスクトップに到達したら、VMware Tools を導入し、ここに戻る"
      MIP_IMPACT="Windows のライセンスと Microsoft アカウントはあなたのものです。VM は既存のものを採用することもできます。"
      MIP_CHECK_DESC="管理対象の Windows VM が起動し、SSH で到達できること。"
      ;;
    "Run the one-time Windows bootstrap")
      MIP_TITLE_JA="Windows の初回ブートストラップを実行"
      MIP_WHY="Windows 側に OpenSSH、2つのユーザー、ディスパッチャ、SYSTEM broker、音声エージェント、鍵、静的 IP を一度だけ導入する必要があります。"
      MIP_ACTION="1. Windows で管理者として PowerShell を開く
2. 画面に表示された1つのコマンドをコピーして実行する
3. セキュリティ警告が出たら内容を確認して続行する
4. 「FiveOS Windows bootstrap complete.」が出たらここに戻る"
      MIP_IMPACT="この操作は VM 内だけを変更します。ホスト Mac の設定は変えません。"
      MIP_CHECK_DESC="C:\\fiveos\\state\\bootstrap.json が存在し、両方の SSH ユーザーが認証できること。"
      ;;
    "Install Ubuntu 26.04 ARM64")
      MIP_TITLE_JA="Ubuntu 26.04 ARM64 をインストール"
      MIP_WHY="Ubuntu の2つのターゲットには1台の Ubuntu VM が必要です。通常は自動インストールが使われ、この手順は失敗時の代替です。"
      MIP_ACTION="1. Fusion で新しい VM を作り、Ubuntu 26.04 ARM64 ISO を接続する
2. インストーラを進め、ユーザー名を fiveos にする
3. OpenSSH Server を有効にする
4. 画面の指示に従って静的アドレスと鍵を設定する
5. ここに戻る"
      MIP_IMPACT="自動インストールが失敗した場合の代替経路です。ディスクは削除しません。"
      MIP_CHECK_DESC="Ubuntu の SSH エイリアスでコマンドが実行できること。"
      ;;
    "Install the virtual audio loopback")
      MIP_TITLE_JA="仮想オーディオループバックを導入"
      MIP_WHY="この Mac には物理マイクがありません。ホスト保持の仮想ループバックがあると、録音・再生・全二重を正直に検証できます。"
      MIP_ACTION="1. スクリプトが brew install --cask blackhole-2ch を実行します
2. Terminal が管理者パスワードを求めたら入力する
3. 導入後、macOS を一度再起動する"
      MIP_IMPACT="BlackHole は署名済みの仮想オーディオドライバです。ホストの既定オーディオ機器は変更しません。管理者権限と再起動が必要です。"
      MIP_CHECK_DESC="12秒以内の実キャプチャがフレームを返すこと。"
      ;;
    "Allow audio input for the probe")
      MIP_TITLE_JA="音声プローブにマイク入力を許可"
      MIP_WHY="プローブのプロセスに音声入力デバイスへのアクセスが許可されていません。"
      MIP_ACTION="1. システム設定 > プライバシーとセキュリティ > マイク を開く
2. このスクリプトを実行しているアプリ（Terminal、Claude Code、またはプローブ）を有効にする
3. ここに戻る。最初の許可は GUI セッションで行う必要があります。"
      MIP_IMPACT="TCC データベースは編集しません。拒否は blocked として報告します。"
      MIP_CHECK_DESC="短いホスト録音がフレームを返すこと。"
      ;;
    "Select the guest audio input")
      MIP_TITLE_JA="ゲストの音声入力を選択"
      MIP_WHY="選択したゲストが音声入力を開けないか、Fusion がホストの入力を転送していません。"
      MIP_ACTION="1. Fusion: VM > 設定 > リムーバブルデバイス > サウンドカード
2. 「サウンドカードを接続」を有効にする
3. 入力デバイスを BlackHole 2ch（または物理マイク）にする
4. 出力デバイスを聴きたい機器にする
5. VMware Fusion に macOS のマイク許可を与える: システム設定 > プライバシーとセキュリティ > マイク
6. Windows のみ: デスクトップセッションが無ければ VM を一度再起動する（VM > 再起動）。自動ログオンでデスクトップに戻り、音声エージェントが起動します。その後 設定 > プライバシーとセキュリティ > マイク > デスクトップアプリ を許可する
7. ここに戻る"
      MIP_IMPACT="この VM だけの設定です。Mac 全体の既定は変更しません。"
      MIP_CHECK_DESC="ゲスト内の短いキャプチャがフレームを返すこと。"
      ;;
    *)
      return 1
      ;;
  esac
  return 0
}
