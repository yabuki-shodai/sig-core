# 2-of-2 ウォレットの復旧手順

Signer A・B の片方でも停止した場合や鍵、アドレス、ネットワークの不一致を検出した場合は、直ちに新規発行と送金を停止する。元の片方の鍵を復元できなければ、既存資金は動かせない。新しい鍵を作成・登録しても復旧できない。

## 1. 停止と保全

1. 運用担当者は更新 API と自動処理を止め、登録、採番、承認、署名、送信、再送を遮断する。既存記録の閲覧だけに限定し、未照合の受取先は案内しない。
2. 対象ネットワーク、停止時刻（UTC）、最後の正常処理、バックアップ世代と取得時刻を記録する。原本を保全し、隔離した復元先で作業する。本番の接続先や鍵を試験用に切り替えない。
3. SQLite は書き込み停止後に両サービスで整合した時点のバックアップを確保する。WAL 使用時は SQLite のバックアップ機能を使うか、全接続を閉じ、残存する同時点の `-wal` を本体と一緒に保全する。異なる世代を混ぜず、未反映の WAL を削除しない。

## 2. 復旧元と権限

| 対象 | 復旧元 | 必要な権限 |
| --- | --- | --- |
| Signer A | A 専用 DynamoDB の `pk=WALLET` 一式と、A の `encrypted_seed` を暗号化した元の KMS 鍵 | A の署名実行ロールに A のテーブルの `dynamodb:GetItem` と A の鍵の `kms:Decrypt` |
| Signer B | B 専用 DynamoDB の `pk=WALLET` 一式と、B の `encrypted_seed` を暗号化した元の KMS 鍵 | B の署名実行ロールに B のテーブルの `dynamodb:GetItem` と B の鍵の `kms:Decrypt` |
| [wallet-server](../../apps/wallet-server/src/repositories/wallet-repository.ts) | Testnet は `WALLET_DB_PATH`（既定 `wallet.sqlite`）、Mainnet は `MAINNET_WALLET_DB_PATH`（既定 `wallet-mainnet.sqlite`） | 復元担当者のバックアップ読取・隔離先書込。稼働時の DB と親ディレクトリの読書きは当該サービスに限定 |
| [approval-server](../../apps/approval-server/src/repositories/approval-repository.ts) | `APPROVAL_DB_PATH`（既定 `approval.sqlite`）の承認対象・判断履歴 | 同様に当該サービスの DB だけに限定 |

復元担当者は各 Signer の承認済みバックアップを対応する別テーブルに復元できる権限を使う。バックアップの有無と復元可能時点を先に確認する。人や参照用 Lambda にシードの復号権限を付与しない。平文シード、暗号文、拡張鍵、PSBT、認証情報は作業記録やログに出さない。

## 3. 復元と照合

1. A・B を個別に復元し、[署名用の設定](../../infra/signer-server/modules/signer/lambda.tf)で `WALLET_TABLE_NAME`、`WALLET_KMS_KEY_ID`、`BITCOIN_NETWORK` を照合する。鍵は暗号化時の ARN と利用可否を確認する。暗号文だけでは復旧できない。
2. 隔離先の SQLite で `PRAGMA integrity_check` が `ok`、`PRAGMA foreign_key_check` が 0 件であることを確認する。`wallets` と `wallet_signers` の A・B 各 ID、ネットワーク、フィンガープリント、BIP48 導出パス、アカウント拡張公開鍵を元の設定と各 Signer の公開情報に照合する。公開情報だけでは復号の成功を確認できない。[署名処理内の再導出検査](../../apps/signer-server/src/services/with-signing-key.ts)も確認する。
3. [基本設計](../architecture/bitcoin-2-of-2.md)どおりに両公開鍵で P2WSH の受取 `0/0` と全お釣り `1/index` を再現し、`wallet_addresses` と照合する。障害直前の最大発行番号まで欠落や再利用がないこと、対象チェーンで残高・UTXO・履歴が一致することを確認する。
4. `transfer_requests`、`transfer_plans`、`approvals` をネットワーク、申請 ID、案 ID で突き合わせる。宛先・金額・入力・手数料・お釣り・PSBT、承認者と判断履歴、保存済みの両署名・確定取引・送信記録を照合する。古い承認を別の案へ転用しない。
5. [申請状態](../architecture/transfer-states.md)と `reserved_inputs` を照合し、却下分の解放と使用済み入力の再選択防止を確認する。送信中や結果不明の取引は予約を維持し、保存済み txid で同じチェーンを照会する。応答消失や一時的な未検出だけでは解放・再送しない。受理済みなら再送せず承認数を照合する。

## 4. 再開判定

欠落、不一致、復号不能、未解決の送信結果があれば停止を維持する。記録を推測で補わない。復旧担当者は各照合結果、未解決事項、再開判断と判断時刻を記録する。本番入金前には隔離した試験環境で片方の署名だけでは送金できず、両署名で送金できることを[復旧試験](../../tasks/040-recovery-drill.md)で確認する。
