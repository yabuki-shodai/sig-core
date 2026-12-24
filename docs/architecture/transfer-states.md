# 送金申請の状態遷移

[送金申請](bitcoin-2-of-2.md#送金申請)は `pending` から始まる。既存の申請も同じ状態として扱う。wallet-server は申請と送金案を照合し、[遷移表](../../apps/wallet-server/src/services/transfer-states.ts)に従って状態を更新する。権限や各操作の条件は更新前に検証する。

| 現在 | 実行者と操作 | 次の状態 |
| --- | --- | --- |
| 新規 | 管理者が送金を申請する | `pending` |
| `pending` | 管理者の指示で wallet-server が送金案と入力予約を保存する | `prepared` |
| `prepared` | wallet-server が同じ送金案の承認依頼の受付を確認する | `awaiting_approval` |
| `awaiting_approval` | 承認者の判断が approval-server で確定し、wallet-server が承認結果を照合する | `approved` |
| `awaiting_approval` | 同じ手順で却下を確認し、wallet-server が入力予約を解放する | `rejected` |
| `approved` | wallet-server が承認済みの案について Signer A・B への署名依頼を開始する | `signing` |
| `signing` | wallet-server が両署名を検証し、承認内容と一致する取引を確定する | `signed` |
| `signed` | wallet-server が確定済み取引と txid を保存し、送信を開始する | `broadcasting` |
| `broadcasting` | wallet-server が応答消失や再起動で受理の有無を判定できない | `broadcast_unknown` |
| `broadcast_unknown` | wallet-server が txid を照会したうえで同一の確定済み取引を再送する | `broadcasting` |
| `broadcasting`、`broadcast_unknown` | wallet-server が応答または txid の照会で受理を確認する | `broadcast` |
| `broadcast` | wallet-server がブロックへの取り込みを確認する | `confirmed` |
| `confirmed` | wallet-server がチェーン再編成で同じ取引の承認数がゼロに戻ったことを確認する | `broadcast` |
| `signing`、`broadcasting`、`broadcast_unknown`、`broadcast` | wallet-server が同じ案で続行できない恒久的な失敗を確認する | `failed` |

## 再試行と終了

- 一時的な障害では状態を維持する。承認依頼の応答が途切れた場合は同じ依頼を照会し、署名の一部を取得済みなら不足分だけを再試行する。
- 送信結果が不明な間は入力予約を維持する。照会障害や一時的な未検出だけで失敗を確定したり、別の取引を作成したりしない。
- `rejected` と `failed` は終了状態とする。使用済みの入力は再利用しない。
