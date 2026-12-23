# 029 両署名を検証して取引を確定する

[タスク一覧](README.md) · 前提タスク　[028](028-collect-signatures.md)

## 対象

- [`packages/bitcoin/src`](<../packages/bitcoin/src>)
- [`apps/wallet-server/src/services`](<../apps/wallet-server/src/services>)

## 作業内容

- 各入力で異なる2署名を検証し、PSBTを結合して送信用の取引とtxidを取得する。
- 確定した入力・出力と承認済み送金案を最終照合して保存する。

## 完了条件

- [ ] 複数入力を含む固定データで送信用取引を再現できる。
- [ ] 署名の欠落・誤り・別の送金案との混在では確定しない。
