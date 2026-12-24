# 送金処理の設計

[基本設計](../architecture/bitcoin-2-of-2.md)、[エラー設計](../architecture/error-handling.md)、[画面設計](../architecture/frontend.md)を適用する。

| 担当 | 責務 |
| --- | --- |
| wallet-admin / wallet-server | Next.js の管理画面と NestJS API。権限を検査し、申請、送金案、予約、署名、送信状況を SQLite で管理する |
| approval-admin / approval-server | 承認者を認証し、申請と送金案を特定して判断履歴を保存する |
| signer-server A・B | Lambda ごとに承認結果と全入出力を検証し、DynamoDB と KMS を使い自分の鍵で部分署名する |
| packages/types / bitcoin | サービス間の契約とアプリ非依存の Bitcoin 処理を分ける |

申請IDと送金案の識別子で承認から署名までを結び付ける。照会が一部でも失敗した場合は入力を選択しない。DB内では更新前の状態と一意制約で競合を検出し、外部通信を長時間の書き込みトランザクションに含めない。送信先から応答がない場合は新しい取引を作らない。
