# 作業記録

- 起点は develop の a83b277。作業ブランチは feature/transfer-workflow。
- 001・004 の差分をレビューし、状態遷移と5形式の宛先変換をコミット。WSL で wallet-server 単体49件とE2E20件、signer-server 9件、wallet-admin 2件が成功。3アプリの型チェックとLint、wallet-server と wallet-admin のビルドも成功。
- 002 の保存、003 の承認済みUTXO抽出、005 の手数料計算を並行作業中。入力は txid と vout で識別し、導出位置と satoshi 金額を保持する。
- 013 は業務承認条件の確認待ち。036 は隔離環境とテスト資金が未確認。ローカルには環境変数のサンプルのみで、実入金や送金は未検証。
- 再開時は [進捗表](TASKS.md) と Git の履歴・差分を照合し、002・003・005 の検証後に006へ進む。
