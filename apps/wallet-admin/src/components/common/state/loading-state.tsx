import { Clock3 } from "lucide-react";

export function LoadingState() {
  return (
    <p role="status" className="flex items-center justify-center gap-2 py-12 text-muted">
      <Clock3 size={18} />
      読み込み中…
    </p>
  );
}
