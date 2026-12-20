import { Inbox, type LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon = Inbox,
  title = "データはありません",
  description,
}: {
  icon?: LucideIcon;
  title?: string;
  description?: string;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-8 text-center">
      <Icon className="text-muted" aria-hidden />
      <p className="font-medium">{title}</p>
      {description && <p className="text-muted">{description}</p>}
    </div>
  );
}
