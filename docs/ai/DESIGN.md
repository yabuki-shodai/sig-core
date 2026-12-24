# 送金処理の設計

[基本設計](../architecture/bitcoin-2-of-2.md)、[エラー設計](../architecture/error-handling.md)、[画面設計](../architecture/frontend.md)を適用する。

| 担当 | 責務 |
| --- | --- |
| wallet-admin / wallet-server | Next.js の管理画面と NestJS API。権限を検査し、申請、送金案、予約、署名、送信状況を SQLite で管理する |
| approval-admin / approval-server | 承認者を認証し、申請と送金案を特定して判断履歴を保存する |
| signer-server A・B | Lambda ごとに承認結果と全入出力を検証し、DynamoDB と KMS を使い自分の鍵で部分署名する |
| packages/types / bitcoin | サービス間の契約とアプリ非依存の Bitcoin 処理を分ける |

申請IDと送金案の識別子で承認から署名までを結び付ける。照会が一部でも失敗した場合は入力を選択しない。DB内では更新前の状態と一意制約で競合を検出し、外部通信を長時間の書き込みトランザクションに含めない。送信先から応答がない場合は新しい取引を作らない。

## 送金案と承認の契約

- wallet-server の基点は `/wallets/:id/transfer-requests/:requestId`。管理者の `POST /prepare` はネットワークを照合し、保存済みなら同じ案を返す。管理者と閲覧者の `GET` は申請に network と plan を付けて返す。未作成は null とする。
- 送金案は一意な id、network、inputs、fee_sats、change、psbt を持つ。入力は txid、vout、value_sats、chain、address_index を保持する。change はお釣りなしなら null、それ以外は address、address_index、value_sats を持つ。psbt は Base64 で保存する。
- 承認側で申請者、申請ID、ウォレットID、宛先、金額、手数料率と送金案を一緒に保存する。判断時は表示した案のIDを再確認し、別の内容に対して以前の判断を使わない。
- approval-server は既定で承認者のアクセストークンを検証する。内部APIでは wallet、signer-a、signer-b の資格情報を分け、各操作の許可先を限定する。認証設定が不足するときは許可しない。

## 承認API

承認対象（ApprovalTarget）は request_id、wallet_id、requested_by、destination、amount_sats、fee_rate_sat_vb、plan を持つ。plan は未署名PSBTを含む保存済みの TransferPlan とする。承認記録（ApprovalRecord）は対象に status（pending、approved、rejected）と decisions を加える。各判断は username、decision（approve、reject）、decided_at を持つ。

| 操作 | 経路 | 利用者 |
| --- | --- | --- |
| 送金案を提出 | `POST /internal/approvals` | wallet |
| 現在の対象と結果を照合 | `GET /internal/approvals/:requestId/:planId` | wallet、signer-a、signer-b |
| 未確定の対象を一覧取得 | `GET /approvals` | approver |
| 内容と判断履歴を取得 | `GET /approvals/:requestId/:planId` | approver |
| 判断を記録 | `POST /approvals/:requestId/:planId/decisions` | 申請者以外の approver |

判断リクエストの本文は decision のみ。判断者は検証済みの認証情報から得る。1申請に対して有効な案は1件。同じIDで内容が変わった場合は拒否し、過去の案の再送で現在の案を置き換えない。

承認者への応答は plan のうち id、network、fee_sats、change だけを含める。内部照合に使うPSBTと入力はブラウザに返さない。ウォレット側は申請詳細に対する `POST /submit` で同じ案を再提出できる。

## 署名の境界

各Signerは申請情報と送金案を含む target、両者の公開情報を含む signers を受け取る。認証した承認APIに自ら問い合わせ、同じ対象への承認を確認する。署名専用の実行ロールに自分のテーブルの読み取りと自分のKMS鍵での復号を限定する。署名応答には申請ID、送金案ID、署名者IDと各入力の位置、圧縮公開鍵、署名だけを含める。

## 署名収集から送信まで

- 申請詳細の `POST /sign` で最新の承認を照合する。未取得の署名だけを要求し、応答の申請、案、署名者、入力を確認して保存する。全入力の2署名を検証した後に取引と txid を保存し、状態を signed にする。
- 署名操作は送信を伴わない。別の管理者操作 `POST /broadcast` は保存した取引だけを送信する。送信前に状態を比較更新し、別の操作による二重送信を防ぐ。
- `POST /refresh` は保存済み txid で照会する。未検出や障害を根拠に再送しない。送信の応答消失とプロセス停止からの復帰も同じ照会経路を使う。
- 更新操作には管理者権限とネットワークの一致を要求する。画面が受け取る進捗は署名者ごとの状態、txid、送信日時、承認数とする。署名済みの取引データは送信処理の内部にとどめる。

一覧と詳細の signatures.A と signatures.B は pending、signed、failed のいずれかとする。片方の失敗後も署名に成功した側は signed を維持する。txid は取引確定で初めて設定し、broadcast_at は受理を確認した時点で記録する。未設定の両項目は null、confirmations の初期値は 0 とする。txid の存在だけで送信済みとは判定しない。

## 送信後の照会

管理者が申請詳細から照会する。照会中に申請状態や承認数が変わっていれば、遅れて届いた結果で上書きしない。承認数は再編成で減少することもある。未検出であっても、別の取引が同じ入力を使用してブロックに取り込まれた証拠がなければ、最後の状態を維持する。状態別の扱いは[遷移表](../architecture/transfer-states.md)に従う。
