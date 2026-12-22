/amend-rfc-up 実行用の最新コピペ可能リスト（全 69 パッケージ、~ 表記）と、loom-binding-p2pbx 作成用の /workspacify-expand material 文書を提出する。

AI は /amend-rfc-up も /workspacify-expand も実行していない。

1. /workspacify-expand 用 material 文書
作成済み:

~/shyme/nanca/docs/amend-packets/loom/new-packages/loom-binding-p2pbx-workspacify-expand.md

内容:


• subject root: ~/shyme/loom（WORKSPACIFY-TREE-MANIFEST.json, packageCount 40）.
• request identity: PX-1-loom-binding-p2pbx.
• package seed: loom-binding-p2pbx / crates/loom-binding-p2pbx / layer adapters / kind adapter.
• responsibilities、consumes、boundaries.
• 3 つの既存 anchor への append 内容:.
◦ 0.2 Workspace ....
◦ 6.0 Common binding law.
◦ 6.1 Integration Contract Registry (\IC-*`)`.
• additions-only、既存 package/id/heading/boundary 不変、禁止事項、検証・受入条件.
• ~ 表記使用、/Users/sh01 なし.

run.mjs material 事前検証済み:


• ok: true.
• findings: なし.
• sha256: 34a414aff782df1e4a35018791867ecb703ea5927b3722779c88ab06e70c66a1.

コミット: 106f551 docs(PX-1): add workspacify-expand material for loom-binding-p2pbx

実行コマンド（手動）:

cd ~/shyme/loom && /workspacify-expand ~/shyme/nanca/docs/amend-packets/loom/new-packages/loom-binding-p2pbx-workspacify-expand.md

2. /amend-rfc-up 手動実行プロンプト一覧（69 パッケージ）
同一内容は ~/shyme/nanca/docs/amend-packets/EXECUTION-PROMPTS.md に保存済み。

gaia（5）

cd ~/shyme/gaia/crates/protocol/gaia-operation && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/gaia/gaia-operation.md
cd ~/shyme/gaia/crates/core/gaia-core && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/gaia/gaia-core.md
cd ~/shyme/gaia/crates/ports/gaia-ports && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/gaia/gaia-ports.md
cd ~/shyme/gaia/crates/network/gaia-network && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/gaia/gaia-network.md
cd ~/shyme/gaia/crates/foundation/gaia-foundation && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/gaia/gaia-foundation.md

p2pbx（18）

cd ~/shyme/p2pbx/crates/p2pbx-core && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-core.md
cd ~/shyme/p2pbx/crates/p2pbx-operation && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-operation.md
cd ~/shyme/p2pbx/crates/p2pbx-store && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-store.md
cd ~/shyme/p2pbx/crates/p2pbx-sqlite && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-sqlite.md
cd ~/shyme/p2pbx/crates/p2pbx-memory && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-memory.md
cd ~/shyme/p2pbx/crates/p2pbx-postgres && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-postgres.md
cd ~/shyme/p2pbx/crates/p2pbx-mysql && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-mysql.md
cd ~/shyme/p2pbx/crates/p2pbx-cluster && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-cluster.md
cd ~/shyme/p2pbx/crates/p2pbx-gaia && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-gaia.md
cd ~/shyme/p2pbx/crates/p2pbx-signaling && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-signaling.md
cd ~/shyme/p2pbx/crates/p2pbx-messaging && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-messaging.md
cd ~/shyme/p2pbx/crates/p2pbx-control && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-control.md
cd ~/shyme/p2pbx/crates/p2pbx-conformance && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-conformance.md
cd ~/shyme/p2pbx/crates/p2pbx-store-conformance && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-store-conformance.md
cd ~/shyme/p2pbx/bin/p2pbx && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-bin.md
cd ~/shyme/p2pbx/crates/p2pbx-media && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-media.md
cd ~/shyme/p2pbx/crates/p2pbx-video && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-video.md
cd ~/shyme/p2pbx/crates/p2pbx-webrtc && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/p2pbx/p2pbx-webrtc.md

crystal（4）

cd ~/shyme/crystal/crates/crystal-core && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/crystal/crystal-core.md
cd ~/shyme/crystal/crates/crystal-operation && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/crystal/crystal-operation.md
cd ~/shyme/crystal/crates/crystal-protocol-types && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/crystal/crystal-protocol-types.md
cd ~/shyme/crystal/crates/crystal-protocol-execution && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/crystal/crystal-protocol-execution.md

rtx（6）

cd ~/shyme/rtx/crates/rtx-sdk-rust && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/rtx/rtx-sdk-rust.md
cd ~/shyme/rtx/crates/rtx-operation && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/rtx/rtx-operation.md
cd ~/shyme/rtx/crates/rtx-core && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/rtx/rtx-core.md
cd ~/shyme/rtx/crates/rtx-store-seaorm && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/rtx/rtx-store-seaorm.md
cd ~/shyme/rtx/crates/rtx-authz && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/rtx/rtx-authz.md
cd ~/shyme/rtx/crates/rtx-approval && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/rtx/rtx-approval.md

doors（3）

cd ~/shyme/doors/crates/doors-core && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/doors/doors-core.md
cd ~/shyme/doors/crates/doors-operation && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/doors/doors-operation.md
cd ~/shyme/doors/crates/doors-conformance && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/doors/doors-conformance.md

loom（33）

cd ~/shyme/loom/crates/loom-types && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-types.md
cd ~/shyme/loom/crates/loom-contract && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-contract.md
cd ~/shyme/loom/crates/loom-operation && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-operation.md
cd ~/shyme/loom/crates/loom-policy && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-policy.md
cd ~/shyme/loom/crates/loom-identity && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-identity.md
cd ~/shyme/loom/crates/loom-execution && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-execution.md
cd ~/shyme/loom/crates/loom-evidence && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-evidence.md
cd ~/shyme/loom/crates/loom-ports && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-ports.md
cd ~/shyme/loom/crates/loom-upstream-contract && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-upstream-contract.md
cd ~/shyme/loom/crates/loom-core && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-core.md
cd ~/shyme/loom/crates/loom && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom.md
cd ~/shyme/loom/crates/loom-bin && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-bin.md
cd ~/shyme/loom/crates/loom-codegen && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-codegen.md
cd ~/shyme/loom/crates/loom-store && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-store.md
cd ~/shyme/loom/crates/loom-store-seaorm-shared && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-store-seaorm-shared.md
cd ~/shyme/loom/crates/loom-memory && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-memory.md
cd ~/shyme/loom/crates/loom-sqlite && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-sqlite.md
cd ~/shyme/loom/crates/loom-postgres && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-postgres.md
cd ~/shyme/loom/crates/loom-mysql && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-mysql.md
cd ~/shyme/loom/crates/loom-telemetry && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-telemetry.md
cd ~/shyme/loom/crates/loom-media && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-media.md
cd ~/shyme/loom/crates/loom-websocket && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-websocket.md
cd ~/shyme/loom/crates/loom-grpc && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-grpc.md
cd ~/shyme/loom/crates/loom-rest && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-rest.md
cd ~/shyme/loom/crates/loom-mcp && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-mcp.md
cd ~/shyme/loom/crates/loom-cli && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-cli.md
cd ~/shyme/loom/crates/loom-a2a && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-a2a.md
cd ~/shyme/loom/crates/loom-binding-gaia && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-binding-gaia.md
cd ~/shyme/loom/crates/loom-binding-crystal && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-binding-crystal.md
cd ~/shyme/loom/crates/loom-binding-rtx && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-binding-rtx.md
cd ~/shyme/loom/crates/loom-binding-doors && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-binding-doors.md
cd ~/shyme/loom/crates/loom-binding-legacy && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-binding-legacy.md
cd ~/shyme/loom/crates/loom-conformance && /amend-rfc-up ~/shyme/nanca/docs/amend-packets/loom/loom-conformance.md

/amend-rfc-up 対象外（新規パッケージ作成）
• loom/crates/loom-binding-p2pbx：上記 /workspacify-expand material で作成.
• loom/crates/loom-client：~/shyme/nanca/docs/amend-packets/loom/new-packages/loom-client.md を基に別途新規作成.
• nanca：NANCA-GUI.md 直接改修済み.
