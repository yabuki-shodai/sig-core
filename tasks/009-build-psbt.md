# 009 未署名PSBTを生成する

[タスク一覧](README.md) · 前提タスク　[004](004-output-scripts.md)、[008](008-bind-change.md)

## 対象

- [`packages/bitcoin/src`](<../packages/bitcoin/src>)
- [`packages/types/src`](<../packages/types/src>)

## 作業内容

- 選択した各入力に使用する出力の金額、スクリプト、両Signerの鍵の導出情報を設定する。
- 送金先と必要なお釣り出力を組み立て、PSBTをシリアライズする。

## 完了条件

- [ ] テスト用デコーダーで読み戻した入力・出力・手数料が送金案と一致する。
- [ ] 受取用とお釣り用の入力が混在する場合も両Signerの導出位置を復元できる。
