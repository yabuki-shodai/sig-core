# 016 送金案を承認待ちにする

[タスク一覧](README.md) · 前提タスク　[014](014-approval-auth.md)、[015](015-approval-storage.md)

## 対象

- [`apps/wallet-server/src/services`](<../apps/wallet-server/src/services>)
- [`apps/approval-server/src`](<../apps/approval-server/src>)

## 作業内容

- 保存済みの送金案を wallet-server から approval-server に渡す。
- 承認依頼の受付と申請状態を同期し、通信が途切れても同一の依頼を照会できるようにする。

## 完了条件

- [ ] 申請に対応する承認依頼が1件だけ作成される。
- [ ] 受付失敗や応答消失後の再試行で重複依頼を作らない。
