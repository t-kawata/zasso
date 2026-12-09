# 送信プロンプトリスト — GUI統合用 /amend-rfc-up

各プロンプトはコピペで実行できる。必ずパッケージディレクトリへ cd してから /amend-rfc-up を実行する。Wave 1 → Wave 2 → Wave 3 の順で送信する。

## 対象外

- 各システムの REST / WebSocket / CLI / gRPC / MCP / A2A アダプタは改修しない。GUI は in-process の native dispatcher を呼ぶため、transport RFC は変更しない。
- conformance / testkit は実装チケットで扱い、独立した RFC amendment にはしない。
- GUI / UOG / AEF / app-workspace は5リポジトリの外側なので、この /amend-rfc-up の対象外。
- gaia-store-seaorm / crystal-store-seaorm などの新規 store パッケージは、gaia-ports / gaia-core / crystal-core / crystal-bootstrap の amendment 内で Dirs-Tree と Tickets に追加する。

---

## Wave 1 — contract surfaces

### 1. gaia-operation

```text
cd /Users/kawata/shyme/gaia/crates/protocol/gaia-operation
/amend-rfc-up ~/shyme/gaia/docs/amend-rfc-up/gaia-operation.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add a machine-readable OperationDescriptor for every CoreOperation: operationId, nativeOperationId, kind, surface, inputSchemaRef, outputSchemaRef, errorSchemaRef, streaming, auth, effect, idempotencyScope, approvalRequired, evidenceRequired and capability.
3. Add a machine-readable OperationEvent registry: eventType with the .vN suffix, payloadSchemaRef, retentionClass, visibilityDefault and redactionProfile.
4. Add an in-process discovery function that returns the descriptor and event registry for the Unified Operation Gateway; do not require a transport listener.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 2. gaia-ports

```text
cd /Users/kawata/shyme/gaia/crates/ports/gaia-ports
/amend-rfc-up ~/shyme/gaia/docs/amend-rfc-up/gaia-ports.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add a LocalProjectionStorePort that accepts the shared DatabaseConnection and uses only its assigned table prefix or schema; do not collide with another owner.
3. Add an OperationEventSourcePort with a durable source cursor and idempotent append.
4. Forbid a port implementation that opens its own database path, pool or migration runner.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 3. gaia-soul

```text
cd /Users/kawata/shyme/gaia/crates/protocol/gaia-soul
/amend-rfc-up ~/shyme/gaia/docs/amend-rfc-up/gaia-soul.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add a `GaiaSubjectRef` value that carries SoulId, incarnationId, lease identity and trust epoch for a bound subject, and an explicit unbound variant for ExternalUnbound.
3. Expose current lease and trust-epoch freshness checks that the application binder can call before disclosure, send, resume or an irreversible operation.
4. Keep Soul as the only personality root; the value is a reference, not a new identity.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 4. gaia-certificates

```text
cd /Users/kawata/shyme/gaia/crates/protocol/gaia-certificates
/amend-rfc-up ~/shyme/gaia/docs/amend-rfc-up/gaia-certificates.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Expose an in-process proof verification function that returns the SoulId, incarnationId, trust epoch, device identity and revocation state needed by the application binder.
3. Reject a proof with a missing identity public key, an invalid authority-soul binding, a stale lease or a revoked incarnation.
4. Keep the verification result typed and separate from current authorization; a valid historical proof is not current authority.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 5. crystal-operation

```text
cd /Users/kawata/shyme/crystal/crates/crystal-operation
/amend-rfc-up ~/shyme/crystal/docs/amend-rfc-up/crystal-operation.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add OperationDescriptor metadata for every operation and for the seven facade functions open, submit, attach, inspect_task, request_cancel, export_seed and import_seed.
3. Add an OutputFrame event registry with dot-suffixed event types, payload schema references, retention classes and visibility.
4. Expose an in-process discovery function for the Unified Operation Gateway.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 6. doors-operation

```text
cd /Users/kawata/shyme/doors/crates/doors-operation
/amend-rfc-up ~/shyme/doors/docs/amend-rfc-up/doors-operation.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add OperationDescriptor metadata for all 105 operations: ID, kind, surface, schemas, streaming, auth, effect, idempotency, approval, evidence and capability.
3. Add an event catalog for call, media, job and runtime events with dot-suffixed types, payload schemas and retention classes.
4. Expose an in-process discovery function for the Unified Operation Gateway.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 7. doors-store-port

```text
cd /Users/kawata/shyme/doors/crates/doors-store-port
/amend-rfc-up ~/shyme/doors/docs/amend-rfc-up/doors-store-port.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add a constructor or port method that accepts the shared DatabaseConnection and tenant/client scope.
3. Forbid an implementation that opens its own database path, pool or migration runner.
4. Keep the tenant, client_key and db_id mapping inside the shared scope.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 8. rtx-contract

```text
cd /Users/kawata/shyme/rtx/crates/rtx-contract
/amend-rfc-up ~/shyme/rtx/docs/amend-rfc-up/rtx-contract.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add typed descriptor fields for surface, streaming, auth, effect, idempotency, approval, evidence and capability to the operation contract metadata.
3. Keep the existing OperationDefinition and compatibility judgment unchanged in meaning.
4. Provide a lossless projection from the contract metadata to the Unified Operation Gateway descriptor.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 9. rtx-operation

```text
cd /Users/kawata/shyme/rtx/crates/rtx-operation
/amend-rfc-up ~/shyme/rtx/docs/amend-rfc-up/rtx-operation.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add OperationDescriptor metadata for the L0-L9 catalogue: ID, kind, surface, schemas, streaming, auth, effect, idempotency, approval, evidence and capability.
3. Expose an in-process discovery function for the Unified Operation Gateway.
4. Keep the five-step Prepare, Validate, Approve, Commit and Reconcile semantics unchanged.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 10. rtx-identity

```text
cd /Users/kawata/shyme/rtx/crates/rtx-identity
/amend-rfc-up ~/shyme/rtx/docs/amend-rfc-up/rtx-identity.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add a `GaiaSubjectRef` and controller reference to the business principal model; a human principal is bound to a gaia Soul, while service and agent principals carry their controller reference.
3. Add a `bind_reference` operation or function that accepts a verified gaia proof and records the binding; automatic binding from a name, phone number or account is prohibited.
4. Revalidate lease, trust epoch and revocation before an operation that depends on the principal; a stale reference fails closed.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 11. rtx-tenant

```text
cd /Users/kawata/shyme/rtx/crates/rtx-tenant
/amend-rfc-up ~/shyme/rtx/docs/amend-rfc-up/rtx-tenant.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add a `GaiaControllerRef` to LegalEntity and OrgUnit; the reference identifies the controlling gaia subject or legal entity and is not a new personality.
3. Revalidate the controller reference and trust epoch when a tenant-scoped operation is authorized; a stale reference fails closed.
4. Keep cross-tenant access impossible without an active bilateral grant and evidence.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 12. rtx-store-port

```text
cd /Users/kawata/shyme/rtx/crates/rtx-store-port
/amend-rfc-up ~/shyme/rtx/docs/amend-rfc-up/rtx-store-port.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add a constructor or port method that accepts the shared DatabaseConnection and tenant scope.
3. Forbid a private database path, pool or migration runner.
4. Keep TenantScopedConnection and idempotency behavior.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 13. loom-operation

```text
cd /Users/kawata/shyme/loom/crates/loom-operation
/amend-rfc-up ~/shyme/loom/docs/amend-rfc-up/loom-operation.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add OperationDescriptor metadata for all 154 operations: ID, kind, surface, schemas, streaming, auth, effect, idempotency, approval, evidence and capability.
3. Expose an in-process discovery function for the Unified Operation Gateway.
4. Keep the operation envelope and error vocabulary unchanged.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 14. loom-store

```text
cd /Users/kawata/shyme/loom/crates/loom-store
/amend-rfc-up ~/shyme/loom/docs/amend-rfc-up/loom-store.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add a constructor or port method that accepts the shared DatabaseConnection and tenant scope.
3. Forbid a private database path, pool or migration runner.
4. Keep the StorePort semantics and evidence chain.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 15. loom-identity

```text
cd /Users/kawata/shyme/loom/crates/loom-identity
/amend-rfc-up ~/shyme/loom/docs/amend-rfc-up/loom-identity.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add the gaia subject reference to PartyQualification and expose the current lease and trust-epoch check.
3. Add bind_reference support for external parties and business actors; keep ExternalUnbound distinct from GaiaBound.
4. Forbid automatic binding from a telephone number, SIP account, email, display name or voice.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

## Wave 2 — core, stores and event sources

### 16. gaia-core

```text
cd /Users/kawata/shyme/gaia/crates/core/gaia-core
/amend-rfc-up ~/shyme/gaia/docs/amend-rfc-up/gaia-core.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add a local projection store contract that accepts the application host shared DatabaseConnection; gaia must not create a second pool or a second database.
3. Add an OperationEvent append/tap in the same transaction that commits the operation; expose a source cursor for replay.
4. Expose identity proof verification types and current lease/trust-epoch checks needed by the application identity binder.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 17. crystal-core

```text
cd /Users/kawata/shyme/crystal/crates/crystal-core
/amend-rfc-up ~/shyme/crystal/docs/amend-rfc-up/crystal-core.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add a durable OutputFrame sink in the commit or publish path so every frame is appended before it can be lost; expose a source cursor.
3. Add a crystal RDB store contract that accepts the shared DatabaseConnection and uses only its assigned table prefix or schema; the LadyBugDB remains the per-individual graph store.
4. Add an Individual binding reference to a gaia subject and controller; do not create a new personality.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 18. crystal-bootstrap

```text
cd /Users/kawata/shyme/crystal/crates/crystal-bootstrap
/amend-rfc-up ~/shyme/crystal/docs/amend-rfc-up/crystal-bootstrap.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Accept the application host shared store, event sink and identity binder during startup; do not create a private database.
3. Initialize the RDB store, LadyBugDB manager and OutputFrame sink in a deterministic order.
4. Expose the startup result and health state to the application host.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 19. doors-store-sqlite

```text
cd /Users/kawata/shyme/doors/crates/doors-store-sqlite
/amend-rfc-up ~/shyme/doors/docs/amend-rfc-up/doors-store-sqlite.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Accept the shared SeaORM connection and tenant scope; do not open ~/.doors/data.db when the host injects a store.
3. Keep WAL, foreign keys, busy timeout and schema checksum behavior.
4. Use the assigned table prefix or a dedicated schema; do not collide with another owner.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 20. doors-store-postgres

```text
cd /Users/kawata/shyme/doors/crates/doors-store-postgres
/amend-rfc-up ~/shyme/doors/docs/amend-rfc-up/doors-store-postgres.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Accept the shared SeaORM connection and tenant scope; do not create a private pool.
3. Use the assigned table prefix or a dedicated schema; do not collide with another owner.
4. Keep schema checksum and migration behavior.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 21. doors-store-mysql

```text
cd /Users/kawata/shyme/doors/crates/doors-store-mysql
/amend-rfc-up ~/shyme/doors/docs/amend-rfc-up/doors-store-mysql.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Accept the shared SeaORM connection and tenant scope; do not create a private pool.
3. Use the assigned table prefix or a dedicated schema; do not collide with another owner.
4. Keep schema checksum and migration behavior.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 22. doors-core

```text
cd /Users/kawata/shyme/doors/crates/doors-core
/amend-rfc-up ~/shyme/doors/docs/amend-rfc-up/doors-core.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add a durable event append at the commit or reducer boundary, before the lossy broadcast; the broadcast is not the capture source.
3. Accept the application host shared DatabaseConnection; remove the assumption of a private ~/.doors/data.db when the host injects a store.
4. Add an Account binding reference to a gaia subject; the account remains a channel account, not a person.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 23. rtx-store-seaorm

```text
cd /Users/kawata/shyme/rtx/crates/rtx-store-seaorm
/amend-rfc-up ~/shyme/rtx/docs/amend-rfc-up/rtx-store-seaorm.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Accept the shared SeaORM connection and tenant scope; do not create a private pool.
3. Use the assigned table prefix or a dedicated schema; do not collide with another owner.
4. Keep migration checksums and optimistic concurrency.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 24. rtx-store-sqlite

```text
cd /Users/kawata/shyme/rtx/crates/rtx-store-sqlite
/amend-rfc-up ~/shyme/rtx/docs/amend-rfc-up/rtx-store-sqlite.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Accept the shared SeaORM connection and tenant scope; do not create a private pool.
3. Use the assigned table prefix or a dedicated schema; do not collide with another owner.
4. Keep WAL, busy timeout and migration checksum behavior.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 25. rtx-store-postgres

```text
cd /Users/kawata/shyme/rtx/crates/rtx-store-postgres
/amend-rfc-up ~/shyme/rtx/docs/amend-rfc-up/rtx-store-postgres.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Accept the shared SeaORM connection and tenant scope; do not create a private pool.
3. Use the assigned table prefix or a dedicated schema; do not collide with another owner.
4. Keep migration checksums and optimistic concurrency.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 26. rtx-store-mysql

```text
cd /Users/kawata/shyme/rtx/crates/rtx-store-mysql
/amend-rfc-up ~/shyme/rtx/docs/amend-rfc-up/rtx-store-mysql.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Accept the shared SeaORM connection and tenant scope; do not create a private pool.
3. Use the assigned table prefix or a dedicated schema; do not collide with another owner.
4. Keep migration checksums and optimistic concurrency.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 27. rtx-eventbus

```text
cd /Users/kawata/shyme/rtx/crates/rtx-eventbus
/amend-rfc-up ~/shyme/rtx/docs/amend-rfc-up/rtx-eventbus.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Accept the shared DatabaseConnection; append the event in the same transaction that commits the source state.
3. Add a durable source cursor for the application event collector.
4. Add dot-suffixed event type metadata and retention class to the envelope projection.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 28. rtx-core

```text
cd /Users/kawata/shyme/rtx/crates/rtx-core
/amend-rfc-up ~/shyme/rtx/docs/amend-rfc-up/rtx-core.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Accept the shared store and event bus during startup; do not create a private database.
3. Initialize the operation registry, store and event bus in a deterministic order.
4. Expose health and startup state to the application host.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 29. rtx-sdk-rust

```text
cd /Users/kawata/shyme/rtx/crates/rtx-sdk-rust
/amend-rfc-up ~/shyme/rtx/docs/amend-rfc-up/rtx-sdk-rust.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Adapt the SDK to the amended rtx operation descriptors, identity and tenant references and event bus.
3. Expose a typed in-process call path for the loom binding; do not define a second wire, error or event shape.
4. Preserve approval, commit, reconcile and evidence semantics and the native error mapping.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 30. loom-upstream-contract

```text
cd /Users/kawata/shyme/loom/crates/loom-upstream-contract
/amend-rfc-up ~/shyme/loom/docs/amend-rfc-up/loom-upstream-contract.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add the gaia subject and controller references, shared store and event source references and descriptor metadata needed by the binding crates.
3. Preserve upstream ownership, error mapping and canonical types; do not create a second identity or event vocabulary.
4. Keep the DTOs upstream-neutral and serializable without secrets.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 31. loom-store-seaorm-shared

```text
cd /Users/kawata/shyme/loom/crates/loom-store-seaorm-shared
/amend-rfc-up ~/shyme/loom/docs/amend-rfc-up/loom-store-seaorm-shared.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Accept the shared SeaORM connection and tenant scope; do not create a private pool.
3. Contribute loom migrations to the single ordered migration runner.
4. Use the assigned table prefix or a dedicated schema; do not collide with another owner.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 32. loom-sqlite

```text
cd /Users/kawata/shyme/loom/crates/loom-sqlite
/amend-rfc-up ~/shyme/loom/docs/amend-rfc-up/loom-sqlite.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Accept the shared SeaORM connection and tenant scope; do not create a private pool.
3. Use the assigned table prefix or a dedicated schema; do not collide with another owner.
4. Keep WAL, busy timeout and migration checksum behavior.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 33. loom-postgres

```text
cd /Users/kawata/shyme/loom/crates/loom-postgres
/amend-rfc-up ~/shyme/loom/docs/amend-rfc-up/loom-postgres.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Accept the shared SeaORM connection and tenant scope; do not create a private pool.
3. Use the assigned table prefix or a dedicated schema; do not collide with another owner.
4. Keep migration checksums and evidence chain behavior.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 34. loom-mysql

```text
cd /Users/kawata/shyme/loom/crates/loom-mysql
/amend-rfc-up ~/shyme/loom/docs/amend-rfc-up/loom-mysql.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Accept the shared SeaORM connection and tenant scope; do not create a private pool.
3. Use the assigned table prefix or a dedicated schema; do not collide with another owner.
4. Keep migration checksums and evidence chain behavior.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 35. loom-core

```text
cd /Users/kawata/shyme/loom/crates/loom-core
/amend-rfc-up ~/shyme/loom/docs/amend-rfc-up/loom-core.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Add a durable event tap for the application event collector with a source cursor; keep subscription.open, ack and resume with ReplayGap.
3. Accept the shared store and injected event sink; do not create a private database.
4. Expose the event bus and operation dispatcher to the application host in process.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

## Wave 3 — loom upstream bindings

### 36. loom-binding-gaia

```text
cd /Users/kawata/shyme/loom/crates/loom-binding-gaia
/amend-rfc-up ~/shyme/loom/docs/amend-rfc-up/loom-binding-gaia.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Adapt to the amended gaia operation descriptors, OperationEvent tap and local projection store.
3. Use the shared store and event source; do not create a second database.
4. Keep gaia as the only personality authority and preserve the upstream error mapping.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 37. loom-binding-crystal

```text
cd /Users/kawata/shyme/loom/crates/loom-binding-crystal
/amend-rfc-up ~/shyme/loom/docs/amend-rfc-up/loom-binding-crystal.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Adapt to the amended crystal operation descriptors, OutputFrame sink and RDB store contract.
3. Use the shared store and event source; do not create a second database.
4. Keep crystal as the non-routine execution owner and preserve the upstream error mapping.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 38. loom-binding-rtx

```text
cd /Users/kawata/shyme/loom/crates/loom-binding-rtx
/amend-rfc-up ~/shyme/loom/docs/amend-rfc-up/loom-binding-rtx.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Adapt to the amended rtx operation descriptors, shared store and event bus.
3. Use the shared store and event source; do not create a second database.
4. Keep rtx as the strict routine owner and preserve approval, commit and evidence semantics.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```

### 39. loom-binding-doors

```text
cd /Users/kawata/shyme/loom/crates/loom-binding-doors
/amend-rfc-up ~/shyme/loom/docs/amend-rfc-up/loom-binding-doors.md

1. Read this material and the referenced GUI specification sections before changing anything.
2. Adapt to the amended doors operation descriptors, commit-time event sink and shared store contract.
3. Use the shared store and event source; do not create a second database.
4. Keep doors as the VoIP engine and preserve session and media semantics.
5. Add the acceptance tests in the material.
6. Change only this package and same-repository Cross-package impacts. app-* and other repositories are reference only.
7. Do not implement GUI/UOG/AEF; do not create a second database or migration runner; do not change upstream semantic ownership, finality, approval or evidence rules.
8. Create the implementation tickets named in the amendment and drive them with conver.js.

この amend は、gaia, crystal, doors, rtx を loom にて束ねた共有バックエンドに対して無数のフロントエンドアプリケーション層を共通規則で安全に実装するために定められた `~/shyme/zasso/tools/conver/docs/ai_gui_en_exact.md` に対して gaia, crystal, doors, rtx, loom の各パッケージの設計及び実装計画等が、その条件を満たしていないか契約を成立させられない可能性がある箇所に対してアプリケーション層の実装を規則通りに成立させられるものに更新するための amend である。

十分な情報を与えた。他のパッケージとの間で漏れ・矛盾・不足・危険を発生させる、またはその可能性のあるものは、他のパッケージに跨って漏れ・矛盾・不足・危険を解消し、この amend を完了させよ。。人間に意見・作業を求めるな。十分な調査を行い、全て自分で判断し自走完走。実装には入るな。amend 完了まで。
```
