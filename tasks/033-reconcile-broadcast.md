# 033 送信結果が不明な取引を照会する

[タスク一覧](README.md) · 前提タスク　[032](032-broadcast-transfer.md)

## 対象

- [`apps/wallet-server/src/clients/esplora-client.ts`](<../apps/wallet-server/src/clients/esplora-client.ts>)
- [`apps/wallet-server/src/services`](<../apps/wallet-server/src/services>)

## 作業内容

- 応答消失時は保存済みのtxidを使って照会し、結果が判明するまで入力予約を維持する。
- 再送する場合は同じ確定済み取引を利用する。

## 完了条件

- [ ] 送信直後の停止から復帰しても、既に受理された取引を識別できる。
- [ ] 一時的な未検出だけで別の送金を作成したり予約を解除したりしない。
