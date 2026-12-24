# Bitcoin 2-of-2 送金の残タスク

[基本設計](../docs/architecture/bitcoin-2-of-2.md) · 基準は [PR #9](https://github.com/yabuki-shodai/sig-core/pull/9) の送金申請登録まで。完了したタスクにチェックを入れます。

## 送金案とPSBT

- [x] [001 送金申請の状態遷移を定義する](001-transfer-states.md)
- [x] [002 送金案と状態を保存する](002-transfer-storage.md)
- [x] [003 送金に使えるUTXOを抽出する](003-spendable-utxos.md)
- [x] [004 送金先とお釣りの出力スクリプトを作る](004-output-scripts.md)
- [x] [005 手数料率から手数料総額を見積もる](005-fee-estimation.md)
- [x] [006 送金額と手数料を満たす入力を選択する](006-coin-selection.md)
- [x] [007 複数申請によるUTXOの二重使用を防ぐ](007-reserve-inputs.md)
- [x] [008 送金案にお釣りアドレスを割り当てる](008-bind-change.md)
- [x] [009 未署名PSBTを生成する](009-build-psbt.md)
- [x] [010 申請から送金案を作成して保存する](010-prepare-transfer.md)
- [x] [011 送金申請の詳細取得APIを作る](011-transfer-detail.md)
- [x] [012 管理画面で送金案を作成・確認する](012-review-transfer.md)

## 承認

- [x] [013 業務上の承認条件を決める](013-approval-rules.md)
- [x] [014 承認APIに認証と権限確認を実装する](014-approval-auth.md)
- [x] [015 承認対象と判断履歴を保存する](015-approval-storage.md)
- [x] [016 送金案を承認待ちにする](016-submit-approval.md)
- [x] [017 承認待ち一覧と詳細のAPIを作る](017-approval-read.md)
- [x] [018 承認・却下を記録して結果を確定する](018-approval-decision.md)
- [x] [019 承認管理画面にログイン機能を追加する](019-approval-login.md)
- [x] [020 承認管理画面から承認・却下する](020-approval-review.md)
- [x] [021 承認結果を送金申請に反映する](021-sync-approval.md)

## 2-of-2署名

- [x] [022 Signerへの署名依頼と応答の型を決める](022-signer-contract.md)
- [x] [023 署名時に自分の鍵を利用できるようにする](023-signer-key-access.md)
- [x] [024 Signer自身が承認結果を照合する](024-signer-approval.md)
- [x] [025 SignerでPSBTと送金案の一致を確認する](025-signer-transaction.md)
- [x] [026 Signerごとに部分署名を作成する](026-partial-signature.md)
- [x] [027 Signer A・Bの署名APIを公開する](027-signer-api.md)
- [x] [028 承認済み送金案の署名を収集する](028-collect-signatures.md)
- [x] [029 両署名を検証して取引を確定する](029-finalize-transaction.md)
- [x] [030 管理画面に実際の署名進捗を表示する](030-signature-view.md)

## 送信と状態管理

- [x] [031 Bitcoinネットワークへの送信処理を作る](031-broadcast-client.md)
- [ ] [032 送金申請から確定済み取引を送信する](032-broadcast-transfer.md)
- [ ] [033 送信結果が不明な取引を照会する](033-reconcile-broadcast.md)
- [ ] [034 送信後の承認数と失敗を追跡する](034-confirmation-tracking.md)
- [ ] [035 申請画面で送金結果を確認する](035-transfer-status-ui.md)

## 結合確認と復旧

- [ ] [036 Testnetで実入金と残高反映を確認する](036-verify-deposit.md)
- [ ] [037 Testnetで申請から着金確認まで通す](037-transfer-e2e.md)
- [ ] [038 異常時に送金が成立しないことを確認する](038-transfer-failures.md)
- [x] [039 復旧に必要なデータと手順を整理する](039-recovery-procedure.md)
- [ ] [040 本番入金前に復旧試験を実施する](040-recovery-drill.md)
