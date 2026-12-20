import { StatusBadge } from "./status-badge";

export function RegistrationBadge({ registered }: { registered: boolean }) {
  return (
    <StatusBadge tone={registered ? "success" : "neutral"}>
      {registered ? "登録済み" : "未登録"}
    </StatusBadge>
  );
}
