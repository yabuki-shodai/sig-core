# 013 業務上の承認条件を決める

[タスク一覧](README.md) · 前提タスク　[001](001-transfer-states.md)

## 対象

- [`docs/architecture/bitcoin-2-of-2.md`](<../docs/architecture/bitcoin-2-of-2.md>)
- [`apps/approval-server`](<../apps/approval-server>)

## 作業内容

- 必要な承認人数、承認者の権限、申請者本人の承認可否を決める。
- 誰が承認・却下したときに状態が確定するかを具体例で記録する。

## 完了条件

- [ ] 承認条件とSigner A・Bの2署名が独立した要件として記載されている。
- [ ] 本人による操作、同じ人の再操作、承認と却下の競合に対する期待結果が決まっている。
