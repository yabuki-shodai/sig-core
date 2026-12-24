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
- 010〜012、016a を完了。送金案作成、詳細取得、管理画面からの承認依頼を追加。wallet-admin 6件、型チェック、Lint、ビルド成功。模擬APIとNext.jsで権限差、エラー時の再試行、再表示を確認した。
- 015〜018 は承認対象と履歴、重複を防ぐ受付、一覧と詳細、判断の確定を実装。approval-server 単体13件、E2E14件、wallet-server 単体74件、E2E27件と両サーバーの型チェック、Lint、ビルド成功。競合では先に確定した一方だけを採用する。
- 022・023 は署名契約と鍵の一時利用を実装。signer-server 22件、型チェック、Lint、ビルド、Terraform書式確認が成功した。AWSの実権限は未検証。署名関数への権限設定は027で接続する。
- 020・021 を完了。模擬APIで承認・却下の判断履歴と競合時の再表示、承認同期に失敗した後の再試行を確認。approval-admin 9件、wallet-admin 7件、wallet-server 単体74件とE2E29件、各型チェック・Lint・ビルド成功。
- 024・025 は承認記録と親出力を各Signerが照合する。テストの型エラーを修正して signer-server 38件、型チェック、Lint、ビルド成功。Esplora はモックを使用した。
- 039 の[復旧手順](../infra/recovery.md)を確認した。実際の復旧とTestnet検証は未実施。
- 026 の部分署名に着手。[進捗表](TASKS.md) と履歴・差分を照合し、完了後は027の署名APIと権限設定を接続する。
