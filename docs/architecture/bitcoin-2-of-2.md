# Bitcoin 2-of-2 ウォレットの基本設計

**決定事項**　送金には Signer A と Signer B の両方の署名を必要とする。第三の鍵や片方だけで送金できる経路は設けない。

**対象範囲**　Bitcoin Mainnet と Testnet で、それぞれ固定の Signer ペアに 1 つのウォレットを登録する。[ウォレット管理画面](../../apps/wallet-admin/README.md)から残高・履歴を照会し、送金案を作成する。[承認画面](../../apps/approval-admin/README.md)で判断が確定した案だけを署名対象とする。wallet-server は承認結果の照合、両署名の検証、取引確定、送信、着金確認を[申請ごとの状態](transfer-states.md)で管理する。

## ローカルでの起動

Node.js 24.13 以降と pnpm 10.34.5 を使用する。下記はリポジトリのルートから実行する。テストは AWS への接続不要。

```sh
pnpm --filter wallet-server... --filter signer-server... install --frozen-lockfile
pnpm --filter signer-server test
pnpm --filter wallet-server test
pnpm --filter wallet-server test:e2e
pnpm --filter wallet-server build
```

実際の登録には対象ネットワークで初期化した独立した Signer が 2 台必要。Testnet は [dev デプロイ手順](../infra/deploy.md) を参照。登録には各 Signer の `wallet_key_info_invoke_arn` に対する `execute-api:Invoke` を使う。署名には[承認サービスの接続設定](../../apps/approval-server/README.md)と[署名 API の有効化](../infra/deploy.md#署名apiの有効化)が必要で、許可した呼び出し元に限り `wallet_sign_invoke_arn` を呼び出せる。

1. [設定例](../../apps/wallet-server/.env.example) を同じディレクトリの `.env` にコピーする。各 URL に Terraform の `invoke_url`、ID に初期化時のウォレット ID を設定する。`BITCOIN_NETWORK` を両 Signer と管理画面に合わせる。Mainnet では `SIGNER_A_XPUB` と `SIGNER_B_XPUB`、Testnet では `SIGNER_A_TPUB` と `SIGNER_B_TPUB` に各 Signer の管理者が初期化時に確認した `account_extended_public_key` を設定する。マスター拡張公開鍵とは異なる。AWS の認証情報は SDK の標準プロバイダーから取得する。
2. [Cognito の設定](../../apps/wallet-server/COGNITO.md) に従い、ユーザープール、アプリクライアントとサーバー間の共有キー `WALLET_SERVER_API_KEY` を設定する。DB パスは起動時の作業ディレクトリ基準。機密情報を含むためファイルへのアクセスを制限する。
3. `cd apps/wallet-server` の後、`node --env-file=.env dist/main.js` で起動。ローカル開発用のため外部に公開しない。
4. wallet-admin はすべてのリクエストに `X-API-Key` を付ける。登録時は `X-Bitcoin-Network` に `mainnet` または `testnet` を指定する。省略時は従来どおり `testnet` として扱い、サーバー設定と異なる場合は 409 を返す。さらに `Authorization: Bearer <wallet-admin グループのアクセストークン>` を付けて `POST /wallets` を呼ぶ。応答の ID を使い、管理者または閲覧者のアクセストークンで `GET /wallets/{id}` を呼ぶ。DB に保存した最初のアドレスを返す。照会だけでは新しいアドレスを発行しない。

## 責務

| コンポーネント | 担当 |
| --- | --- |
| wallet-admin | 登録状態・受取先・残高の表示、送金申請、承認依頼、署名と送信の進捗確認 |
| wallet-server | 公開鍵の照合、登録、アドレス管理、送金案作成、入力予約、承認照合、両署名の収集、取引の確定と送信 |
| approval-admin / approval-server | 送金内容の確認、承認・却下と履歴の管理。業務上の承認人数は署名数と独立して決める |
| signer-server A / B | それぞれ自分の鍵を管理し、承認内容、全入力と出力を独立に検証して部分署名を返す |
| packages/bitcoin | 公開鍵の検証、アドレス導出、スクリプト生成、手数料計算、PSBT 作成、署名検証と取引確定 |
| packages/types | サービス間で共有する API の型を定義する |

Signer ごとに実行権限、KMS 鍵、DynamoDB テーブルを分離する。wallet-server と approval-server にはシードの読み取り・復号権限を与えない。

## 現行 Signer との接続

[現行のリポジトリ実装](../../apps/signer-server/src/repositories/wallet-repository.ts) はテーブルごとに固定キー `WALLET` を使う。運用担当者が各 Signer を個別に初期化する。

| 現行 API | 動作 |
| --- | --- |
| POST /wallet | IAM 認証で作成。成功時 200、作成済みなら 409 |
| GET /wallet | id、extended_public_key、created_at を返す。未作成なら 404 |
| HEAD /wallet | GET と同じステータスを本文なしで返す |

[現行の鍵導出](../../apps/signer-server/src/blockchain/bitcoin/keys.ts) が返すのはマスター拡張公開鍵。[BIP32](https://bips.dev/32/) では拡張公開鍵から強化導出できないため、[BIP48](https://bips.dev/48/) の P2WSH 用の階層までは各 Signer 内で導出する。

### Signer の公開情報と署名

- 既存の `extended_public_key` の意味を維持し、IAM 認証付きの `GET /wallet/key-info` でアカウントの公開情報を返す。
- 応答は `id`、`network`、`master_fingerprint`、`derivation_path`、`account_extended_public_key`。最後の項目には [BIP48](https://github.com/bitcoin/bips/blob/master/bip-0048.mediawiki) の Mainnet `m/48'/0'/0'/2'` または Testnet `m/48'/1'/0'/2'` に対応する拡張公開鍵を返す。
- dev では旧形式の鍵を引き継がず、[新しい Signer A・B を初期化する](../infra/deploy.md)。旧レコードの移行・削除は行わない。公開情報が不足する旧レコードへの `GET /wallet/key-info` は 409 を返す。
- 署名用の `POST /wallet/sign` は承認サービスに申請 ID と案 ID を照会し、承認済みの同一案であることを確認する。各 Signer は自分の署名だけを返し、秘密鍵を外部に渡さない。

## wallet-server の登録 API

1. 管理権限のある利用者が本文なしで `POST /wallets` を呼ぶ。接続先、ウォレット ID、アカウント拡張公開鍵は事前に設定し、登録時の応答から自動設定しない。
2. wallet-server が A・B の公開情報を取得する。片方が未初期化でも自動で鍵を作らない。
3. 各 ID、ネットワーク、導出パス、拡張公開鍵の形式・深さを検証する。同一 ID、同一公開鍵、設定との不一致は拒否する。
4. 両方の拡張公開鍵から受取用の `0/0` を導出し、圧縮公開鍵を [BIP67](https://bips.dev/67/) に従ってバイト順に並べる。2-of-2 のスクリプトから P2WSH アドレスを生成する。順序はアドレスごとに決める。お釣り用は `1/index` を使う。
5. ウォレット、鍵情報 2 件、受取アドレスを単一トランザクションで保存する。応答は `id`、`network`、`threshold`、`signer_count`、`first_receive_address` とする。

| 結果 | HTTP | 保存処理 |
| --- | --- | --- |
| 初回登録 | 201 | まとめて作成 |
| 同じペア・同じ鍵情報で再試行 | 200 | 同じ ID とアドレスを返す |
| 未初期化、鍵の変更、検証失敗 | 409 | 登録・上書きをしない |
| Signer の設定不足、タイムアウトや障害 | 503 | 部分保存しない |

`GET /wallets/{id}` は保存済みの ID と公開鍵を設定値と照合し、受取アドレスと発行済みのお釣りアドレスを再計算する。鍵やアドレスに不整合があれば 409 を返し、アドレスを表示しない。未登録なら 404。取得時に Signer への通信は行わない。

### お釣りアドレスの発行

`POST /wallets/{id}/change-addresses` は管理者用。登録と同じ認証ヘッダーと `X-Bitcoin-Network` を使い、本文は不要。検証済みの公開鍵ペアから [BIP48](https://github.com/bitcoin/bips/blob/master/bip-0048.mediawiki) の内部チェーン `1/0`、`1/1` の順で導出する。採番と保存を SQLite の同一トランザクションで行い、201 で `chain`、`address_index`、`address` を返す。成功するたびに新しい番号を使う。送金や署名は行わない。

### 残高と履歴

`GET /wallets/{id}/balance` と `GET /wallets/{id}/transactions` は管理者と閲覧者が利用できる。照合済みの受取アドレスと発行済みのお釣りアドレスを [設定済みの Esplora](../../apps/wallet-admin/README.md) に問い合わせる。金額の単位は satoshi。

- `/balance` では、`confirmed_sats` は承認済み残高、`pending_sats` は未承認の純増減、`total_sats` は両者の合計。UTXO ごとに `address`、`chain`、`address_index` を付ける。アドレス別の集計と UTXO が一致しない場合や、一部でも照会に失敗した場合は 503 を返す。
- `/transactions` の履歴では複数アドレスに共通する取引 ID をまとめ、全保有アドレスの受取額から使用額を引く。初回は未承認分と最新の承認済み最大25件。`next` があれば `?after={next}` で古い承認済み取引を取得できる。

`GET /wallets` は管理者または閲覧者のアクセストークンで固定ペアを検索する。未登録なら空配列、登録済みなら ID 指定と同じ照合を行って 1 件の配列を返す。不整合時は 409 を返す。

## 送金申請

- `POST /wallets/{id}/transfer-requests` は管理者用。`X-Bitcoin-Network` にウォレットと同じネットワークを指定する。本文は送金先 `destination`、送金額 `amount_sats`（satoshi）、手数料率 `fee_rate_sat_vb`（sat/vB）。金額と手数料率は正の整数とする。申請者には認証済みのユーザー名を使い、申請を保存して HTTP 201 を返す。
- `GET /wallets/{id}/transfer-requests` は管理者と閲覧者用。対象ウォレットの申請を新しい順に返す。
- 申請時点の状態は `pending`（申請済み）。UTXO の選択・残高確認、手数料総額の計算、お釣りアドレスの発行は送金案を作成する段階で行う。

### 送金案の作成から着金確認まで

基点は `/wallets/{id}/transfer-requests/{requestId}`。管理者と閲覧者が `GET` で詳細を取得できる。更新は管理者に限定し、毎回 `X-Bitcoin-Network` を照合する。

| 操作 | 条件と結果 |
| --- | --- |
| `POST /prepare` | 承認数が 1 以上で未予約の入力から選び、手数料・必要なお釣り・未署名 PSBT を案 ID とともに保存する。再試行では同じ案を返す |
| `POST /submit`、`POST /sync` | 保存した案を承認依頼し、同じ対象の判断履歴を照合する。却下時は予約を解放する |
| `POST /sign` | 最新の承認を再確認し、未取得の署名を集める。全入力の両署名を検証して取引と txid を保存する。送信は行わない |
| `POST /broadcast` | 保存済みの確定取引を送信する。並行した二重送信を防ぎ、受理を確認した時点で送信日時を記録する |
| `POST /refresh` | 保存済み txid を照会する。送信結果が不明な間は予約を保持し、未検出や障害だけで再送しない |

## 業務承認

wallet-server と approval-server は同じ Cognito ユーザープールを使う。承認・却下できるのは `approver` グループの利用者に限る。検証済みアクセストークンの `username` を申請の `requested_by` と照合し、申請者本人の判断を拒否する。

同じ送金案に対して各承認者が判断できるのは一度だけ。異なる2人が承認すると承認済み、1人が却下すると即時に却下となる。送金案を変更した場合は改めて承認を求める。業務承認の確定後も、送金には Signer A・B 両方の署名が別途必要となる。

| 申請者が田中の場合の操作 | 結果 |
| --- | --- |
| 田中が承認または却下 | 本人のため拒否 |
| 佐藤が承認後、再度承認または却下 | 再操作を拒否し、承認1人のまま |
| 佐藤の承認後、鈴木が承認 | 2人の承認で確定 |
| 佐藤の承認後、鈴木の承認と高橋の却下が競合 | 先にDBで確定した判断を採用し、後の操作を拒否 |

## データモデル

| テーブル | 主な列 | 制約 |
| --- | --- | --- |
| wallets | id, network, signer_pair_id, threshold, script_type, created_at | network と設定上の固定ペア ID で一意。threshold は 2、script_type は p2wsh |
| transfer_requests | id, wallet_id, destination, amount_sats, fee_rate_sat_vb, requested_by, created_at, status | wallet_id は wallets を参照。申請ごとに ID を発行 |
| transfer_plans | request_id, id, plan | 申請ごとに 1 案。案 ID は一意 |
| reserved_inputs | network, txid, vout, request_id | 同一ネットワークの出力は 1 申請だけが予約できる |
| transfer_signatures | plan_id, slot, response | 送金案ごとに A・B 各 1 件。失敗した側だけ再試行できる |
| transfer_transactions | plan_id, txid, raw_tx, broadcast_at, confirmations | 案 ID と txid はそれぞれ一意。署名済み取引は内部でのみ扱う |
| wallet_signers | wallet_id, slot, signer_wallet_id, master_fingerprint, derivation_path, account_extended_public_key | wallet_id ごとに A・B 各 1 件。鍵情報は登録後に上書きしない |
| wallet_addresses | wallet_id, chain, address_index, address | wallet_id、chain、address_index の組で一意 |

同時登録で一意制約に抵触した場合は既存レコードを再読込し、両方の鍵情報が一致した場合だけ再試行成功とする。

## 障害時と復旧

停止から再開判定までの手順は[ウォレットの復旧手順](../infra/recovery.md)に従う。

片方が停止すると新たな送金はできない。片方の鍵を復元できなければ既存資金を動かせない。新しい鍵を登録しても復旧できない。

- 障害や鍵の不一致を検出したら新規アドレス発行と送金を停止し、既存情報の閲覧のみ許可する。
- 各 Signer の暗号化済みシード、対応する KMS 鍵の利用可能性、ウォレットの公開情報と導出位置を復旧対象とする。暗号化済みシードだけでは復元できない。
- 本番入金前に、隔離した検証環境で A・B を個別に復旧し、既存アドレスの再現と両署名によるテスト送金を確認する。

## 初期実装の受け入れ条件

- 固定したテスト鍵で期待する testnet アドレスと一致し、A・B の取得順を反転しても変わらない。
- マスター拡張公開鍵の誤用、鍵の重複、ネットワーク違い、片方の取得失敗では登録されない。
- 再試行と同時リクエストでウォレットやアドレスが重複しない。登録後に片方の鍵が変わっても既存情報が維持される。
- 片方の署名だけでは取引を確定できず、両署名の取得後も明示的な送信操作まで送信されない。
