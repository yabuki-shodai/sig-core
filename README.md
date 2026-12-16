# SigCore

SigCoreは、複数の暗号資産に対応するマルチシグウォレット管理システムです。

## フォルダー構成

```
SigCore/
├── apps/
│   ├── wallet-admin/      # TypeScript
│   ├── wallet-server/     # TypeScript
│   ├── approval-admin/    # TypeScript
│   ├── approval-server/   # TypeScript
│   └── signer-server/     # TypeScript (AWS Lambda)
│
├── packages/
│   ├── bitcoin/
│   └── types/
│
├── docs/
├── pnpm-workspace.yaml
├── package.json
└── README.md
```