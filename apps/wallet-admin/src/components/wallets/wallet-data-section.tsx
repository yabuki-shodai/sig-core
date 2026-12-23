import type { ReactNode } from "react";
import { ErrorState } from "@/components/common";
import AutoRefresh from "@/components/common/auto-refresh";
import { japanTime } from "@/utils/date-time";

export default function WalletDataSection({
  checkedAt,
  autoRefresh = true,
  children,
}: {
  checkedAt?: string;
  autoRefresh?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="mt-6 grid min-w-0 gap-4" aria-live="polite">
      {autoRefresh && <AutoRefresh />}
      {children}
      {checkedAt ? (
        <p className="text-sm text-muted">
          最終照会 {japanTime.format(Date.parse(checkedAt))}（日本時間）
          {autoRefresh && " · 60秒ごとに自動更新"}
        </p>
      ) : (
        <ErrorState
          title="入出金情報を取得できません"
          message="Bitcoin の照会先設定と接続状況を確認し、再読み込みしてください。"
        />
      )}
    </section>
  );
}
