# 作業記録

- 起点は develop の a83b277。作業ブランチは feature/transfer-workflow。
- 001・004 の差分をレビューし、状態遷移と5形式の宛先変換をコミット。WSL で wallet-server 単体49件とE2E20件、signer-server 9件、wallet-admin 2件が成功。3アプリの型チェックとLint、wallet-server と wallet-admin のビルドも成功。
- 入力は txid と vout で識別し、導出位置と satoshi 金額を保持する。
- 002・003・005 をレビューしてコミット。旧DBからの移行、状態競合、残高照会の失敗、署名済み取引とのサイズ比較を確認した。wallet-server 単体59件、E2E20件、signer-server 9件、wallet-admin 2件と、上記と同じ型チェック・Lint・ビルドが成功した。
- 013 で申請者以外の異なる承認者2人の承認または1人の却下で確定する要件を基本設計に反映した。
- 006・007 の入力選択と予約を確認。wallet-server 単体71件、E2E20件、型チェック、Lint、ビルド成功。手数料1 sat不足、競合、再起動、却下後の再利用、応答消失後の保持を検証した。
- 014 は approval-server 単体1件、E2E6件、型チェック、Lint、ビルド成功。Cognito はモックであり実接続は未検証。
- 008・009 を完了。採番の巻き戻しと混在入力のPSBT復元を確認。bitcoin 3件、wallet-server 74件とE2E20件、signer-server 9件、wallet-admin 2件、3アプリの型チェック、Lint、ビルド成功。
- 019 の試験終了時に残っていた開発サーバーを子プロセスとして終了するよう修正。approval-admin 6件、型チェック、Lint、ビルド成功。Cognito実接続とブラウザ履歴復元は未検証。
- 036 は[入金照合手順](../infra/testnet-transfer.md)を準備した。隔離環境の接続先と実施範囲の指定待ちで、実入金・送金は未検証。
- 010 の申請からの送金案作成を実装中。[進捗表](TASKS.md) と履歴・差分を照合し、完了後は011と015を並行する。
