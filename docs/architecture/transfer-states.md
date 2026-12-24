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
| `broadcasting`、`broadcast_unknown` | wallet-server が応答または txid の照会で受理を確認する | `broadcast` |
| `broadcasting`、`broadcast_unknown`、`broadcast` | wallet-server がブロックへの取り込みを確認する | `confirmed` |
| `confirmed` | wallet-server がチェーン再編成で同じ取引の承認数がゼロに戻ったことを確認する | `broadcast` |
| `signing`、`broadcasting` | wallet-server が同じ案で続行できない恒久的な失敗を確認する | `failed` |
| `broadcasting`、`broadcast_unknown`、`broadcast`、`confirmed` | 対象 txid が未検出で、同じ入力を使う別取引がブロックに取り込まれたことを確認する | `failed` |

## 送信後の照会

管理者が `POST /refresh` で保存済みの txid を照会する。受理の初回確認日時を保持し、ブロックに取り込まれた時点で承認数を「最新の高さ − 取り込み時の高さ ＋ 1」に更新する。再編成で承認数が減ることもある。未承認に戻るか、競合確定で失敗した場合は 0 に戻す。照会中に別の処理で状態や承認数が変わった場合は、後から届いた結果で上書きしない。

一時的な未検出や照会障害では直前の状態と承認数を維持する。送信結果が判明するまで照会を続ける。再送用の API や自動再送処理は提供しない。

## 再試行と終了

- 一時的な障害では状態を維持する。承認依頼の応答が途切れた場合は同じ依頼を照会し、署名の一部を取得済みなら不足分だけを再試行する。
- 送信結果が不明な間は入力予約を維持する。照会障害や一時的な未検出だけで失敗を確定したり、別の取引を作成したりしない。
- `rejected` と `failed` は終了状態とする。使用済みの入力は再利用しない。
