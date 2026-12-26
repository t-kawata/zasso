# 全ターゲットはファイルを生成しない。`test` は特に重要で、このリポジトリには
# 同名の実行ファイル ./test が存在するため、宣言が無いと make はターゲットを
# 「最新」と判断して何も実行しない（実際に無言で何もしなかった）。
.PHONY: list-tickets list-px-tickets list-active-tickets \
        build-conver typecheck run-conver \
        test-conver test test-all test-rfc-graph test-tickets-reverse test-grill-reverse \
        test-workspacify-reverse test-workspacify test-crystalize-readme \
        test-drill-rfc-down test-stub-resolution test-educe-sequences \
        check-conventions check-bundle-fresh check-path-emission test-coverage \
        deploy stubs crimes install-to-projects push-all

# The deployment repository that receives the prepared VERSION.json and the
# verification script. Override CONVER_DEPLOY_DIR to deploy elsewhere.
CONVER_DEPLOY_DIR ?= $(HOME)/shyme/conver
export CONVER_DEPLOY_DIR

# list-tickets: チケット一覧を表示する（私用ヘルパー）
list-tickets:
	node .claude/scripts/tickets/list-phases-and-tickets.js Tickets.json

list-px-tickets:
	node .claude/scripts/tickets/list-phases-and-tickets.js Tickets.json | grep PX

list-active-tickets:
	node .claude/scripts/tickets/list-phases-and-tickets.js Tickets.json | grep -v "\[x\]"  | grep -v "\[R\d*\]"

# build-conver: VERSION.json を1つ進め、その版を埋め込んだ conver.js をビルドする。
#   進めた VERSION.json はデプロイ先にも上書きコピーする。2段以上先へ進む場合は
#   scripts/build-conver.mjs が書き込み前に中止する。
build-conver:
		node scripts/build-conver.mjs --increment --outfile=dist/conver.js && \
		mkdir -p .claude/scripts/conver && \
		cp dist/conver.js dist/meta-proxy.js dist/advisor.js dist/scope-request.js .claude/scripts/conver/

# typecheck: TypeScript の型チェックのみ
typecheck:
		npm run typecheck

# run-conver: conver.js を実行する。ARGS で引数を渡す
run-conver:
		node dist/conver.js $(ARGS)

# test-conver: 全ユニットテストを実行する（テストファイルは tsc でコンパイル）
test-conver:
		npx tsc && node --experimental-test-module-mocks --test dist/error.test.js dist/stage-plan.test.js dist/stage-engine.test.js dist/cli.test.js dist/tickets.test.js dist/notifier.test.js dist/session.test.js dist/session-window.test.js dist/line-writer.test.js dist/runner.test.js dist/conver.test.js dist/session-ledger.test.js dist/locks.test.js dist/checkpoint-push.test.js dist/stage-notifier.test.js dist/watcher.test.js dist/time-window.test.js dist/cron-scheduler.test.js dist/check-and-start-loop.test.js dist/step-timer.test.js dist/workspace.test.js dist/package-selection.test.js dist/package-scope.test.js dist/boundary-state.test.js dist/next-action.test.js dist/command-history.test.js dist/stage-counters.test.js dist/pipeline-snapshot.test.js dist/pipeline-action.test.js dist/stage-progress.test.js dist/pickup-at-boundary.test.js dist/runtime-dependencies.test.js dist/display/events.test.js dist/display/terminal-text.test.js dist/display/thought-line.test.js dist/display/lifecycle.test.js dist/display/renderer.test.js dist/progress/model.test.js dist/progress/short-name.test.js dist/progress/layout.test.js dist/progress/dashboard.test.js dist/progress/workspace-source.test.js dist/progress/stage-progress.test.js dist/list-plan.test.js dist/command-registry.test.js dist/directory-scope.test.js dist/command-execution.test.js dist/list-completion-oracles.test.js dist/list-session.test.js dist/list-mode.test.js dist/px531-defaults.test.js dist/px532-regressions.test.js dist/meta-proxy.test.js dist/crystal-convergence-replay.test.js

# test: リポジトリのテストを1コマンドで実行する（3面の合併）
#   PX-204: 集約器が discovery を行い、面ごとに実行して欠落を照合する。
#   既知の .claude/tests の14失敗はベースラインとして報告され、失敗にはしない。
#   重い計測スイートは TEST_EXCLUDES で外す。外したファイルはレポートに
#   Deferred として名前つきで出るため、黙って消えることはない。
#   実測（2026-09-14）: workspacify-reverse/integration は単独 156 秒、
#   それ以外の全ディレクトリは 18 秒以下。
#
#   日常実行から外すパスは DEFERRED_TEST_PATH の1箇所が持つ。除外を指定する
#   ターゲットは必ずこの変数を参照する。以前は test-coverage が
#   tests/workspacify-reverse を除外引数なしで集めており、test の隣で
#   20ファイルを黙って走らせていた。どちらのターゲットも相手を知らなかったため、
#   食い違いを報告するものは無かった。
#   規約テスト tests/conventions/makefile-test-runs.test.mjs が、このパスに
#   到達する全ターゲットのレシピを宣言と突き合わせる。
DEFERRED_TEST_PATH := tests/workspacify-reverse/integration
TEST_EXCLUDES := --exclude=$(DEFERRED_TEST_PATH)

# 重い計測スイートを意図的に全部走らせるターゲット。ここに名前が無いターゲットは
# 除外を参照しなければならず、その逆も同じ。除外の有無はコメントではなくデータで決まる。
HEAVY_TEST_TARGETS := test-all test-workspacify-reverse

test:
		node tests/run-all-surfaces.mjs $(TEST_EXCLUDES)

# test-all: 除外なしで全サーフェス・全ファイルを実行する（夜間・リリース前）
test-all:
		node tests/run-all-surfaces.mjs

# test-coverage: 逆回転ライブラリの分岐カバレッジを測り、閾値を下回れば失敗させる。
#   閾値 80 はプロジェクト規則（rules/common/testing.md）の最低線であり、実測値ではない。
#   実測（2026-09-15、50モジュール、DEFERRED_TEST_PATH を除外した日常の基盤）:
#     branch 84.5%（2回の実測で 84.55 / 84.54）/ line 94.20% / funcs 95.27%、
#     所要 33 秒。閾値 80 を満たし、exit 0 を確認済み。
#   以前ここに記録していた 88.19% は統合スイートを含む基盤の値である。その基盤は
#   日常実行から外してあり、ゲートの基準は日常実行の側なので、記録も日常の側に合わせた。
#   実測値を閾値にすると些細な変更で赤くなるため、規則の下限をゲートに置き、実測値は記録に残す。
#   c8 は devDependencies に無く、使うには依存の追加が要る。Node の組み込みカバレッジが
#   同じ閾値ゲート（--test-coverage-branches）を持つため、依存は足さない。
COVERAGE_LIBRARY := .claude/scripts/workspacify-reverse/lib/**

test-coverage:
		node --test --experimental-test-coverage \
		  "--test-coverage-include=$(COVERAGE_LIBRARY)" \
		  --test-coverage-branches=80 \
		  $$(node -e 'import("./tests/lib/test-discovery.mjs").then((m) => process.stdout.write(m.collectTestFilesUnder("tests/workspacify-reverse").filter((file) => !file.includes("$(DEFERRED_TEST_PATH)")).join(" ")))')

# check-conventions: 各スクリプトディレクトリが宣言どおりのモジュール方式を使っているか、
#   および .claude/rules/node.md の表がファイルシステムと一致しているかを検査する。
#   権威はファイルシステム側であり、不一致は文書の欠陥として報告される。
check-conventions:
		node tests/check-conventions.mjs

# check-bundle-fresh: コミット済み .claude/scripts/conver/conver.js が src/ からの
#   再ビルドとバイト一致するかを検査する。esbuild が解決できない場合は
#   「古い」ではなく「利用不可」として報告するため、規約検査とは分けてある。
check-bundle-fresh:
		node tests/check-bundle-fresh.mjs

# check-path-emission: プロセスを出る絶対パスが、このマシンのホームディレクトリを
#   名乗っていないかを検査する。コミット済みの成果物にホームの文字列が残っていないこと
#   （規則そのもの。厳密）と、出力先へ届く補間が変換関数を通っていること（規則の一段手前。
#   厳密だが網羅ではない）の2つを見る。規約検査と分けてあるのは失敗の理由が違うためで、
#   どちらの検査が動いたかが読者に分かる必要がある。網羅でない理由は
#   tests/lib/path-emission.mjs が述べている。
check-path-emission:
		node tests/check-path-emission.mjs

# test-rfc-graph: rfc-graph 全スクリプトのテスト（CommonJS、tsc 不要）
#   注意: グロブは shell の * が / を跨がないため、reverse/ は明示的に列挙する。
test-rfc-graph:
		node --test "tests/rfc-graph/*.test.cjs" "tests/rfc-graph/schema/*.test.cjs" "tests/rfc-graph/reverse/*.test.cjs"

# test-tickets-reverse: /split-to-tickets 逆対応（S1-S6）のテスト
test-tickets-reverse:
		node --test "tests/tickets/reverse/*.test.cjs"

# test-grill-reverse: /grill-me-for-rfc 逆対応（G1-G5）のテスト
test-grill-reverse:
		node --test "tests/grill-me-for-rfc/reverse/*.test.cjs"

# test-workspacify-reverse: 逆回転の解析パイプライン本体
test-workspacify-reverse:
		node tests/workspacify-reverse/run-tests.mjs

# test-workspacify: 順回転の2ステージ（回帰ゲートの対象）
test-workspacify:
		node tests/workspacify-tree/run-tests.mjs
		node tests/workspacify-allocate/run-tests.mjs

# test-crystalize-readme: crystalize-readme 全スクリプトのテスト（CommonJS、tsc 不要）
test-crystalize-readme:
		node --test "tests/crystalize-readme/*.test.cjs"

# test-drill-rfc-down: drill-rfc-down 全スクリプトのテスト（CommonJS、tsc 不要）
test-drill-rfc-down:
		node --test "tests/drill-rfc-down/*.test.cjs"

# test-stub-resolution: batch-create-resolving-tickets の動作保証テスト（PX-1）
test-stub-resolution:
		node --test tests/batch-create-resolving-tickets.test.cjs

# test-educe-sequences: /educe-sequences の rail ライブラリと、その凍結フィクスチャの規約検査。
#   レシピは tests/workspacify-reverse を参照しないため HEAVY_TEST_TARGETS への登録は
#   不要である（規約テスト makefile-test-runs.test.mjs はそのパスに到達するターゲット
#   だけを拘束する）。ただし .PHONY への追加は必須で、このリポジトリには同名の実行
#   ファイル ./test が存在するため、宣言が無いと make はターゲットを「最新」と判断する。
test-educe-sequences:
		node --test "tests/educe-sequences/*.test.mjs" tests/conventions/educe-sequences-fixture.test.mjs tests/conventions/educe-sequences-command.test.mjs

# deploy: esbuild バンドルをビルドし、ターゲットディレクトリに配置する
#   使い方: make deploy TARGET=~/shyme/star/
deploy:
		npm run build && cp dist/conver.js $(TARGET)

stubs:
	node .claude/scripts/tickets/review/find-all-stubs.js "."

crimes:
	.claude/scripts/tickets/scan-crimes.sh

install-to-projects:
	node install.js -y -t ~/shyme/zasso/.claude
	node install.js -y -t ~/shyme/zasso/crates/siprs/.claude
	node install.js -y -t ~/shyme/gaia/.claude
	node install.js -y -t $(CONVER_DEPLOY_DIR)/.claude
	node install.js -y -t ~/shyme/crystal/.claude
	node install.js -y -t ~/shyme/doors/.claude
	node install.js -y -t ~/shyme/rtx/.claude
	node install.js -y -t ~/shyme/loom/.claude
	node install.js -y -t ~/shyme/p2pbx/.claude
	node install.js -y -t ~/shyme/lowma/.claude
	node install.js -y -t ~/shyme/nanca/.claude
	cp README.md $(CONVER_DEPLOY_DIR)/README.md
	cp scripts/version.mjs $(CONVER_DEPLOY_DIR)/version.mjs
	cp scripts/verify-release.mjs $(CONVER_DEPLOY_DIR)/verify-release.mjs

# push-all: prepare one release, distribute that build into every project, then
#   commit and push each repository in dependency order. build-conver is a
#   prerequisite so the deployed conver.js and VERSION.json are always the pair
#   the deployment's push verifier expects.
push-all: build-conver
	$(MAKE) -C ~/shyme/zasso/tools/conver install-to-projects
	$(MAKE) -C $(CONVER_DEPLOY_DIR) push
	$(MAKE) -C ~/shyme/zasso push
	$(MAKE) -C ~/shyme/gaia push
	$(MAKE) -C ~/shyme/crystal push
	$(MAKE) -C ~/shyme/doors push
	$(MAKE) -C ~/shyme/rtx push
	$(MAKE) -C ~/shyme/loom push
	$(MAKE) -C ~/shyme/p2pbx push
	$(MAKE) -C ~/shyme/lowma push
	$(MAKE) -C ~/shyme/nanca push
