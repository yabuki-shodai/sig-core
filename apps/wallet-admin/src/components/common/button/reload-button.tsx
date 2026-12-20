import { RefreshCw } from "lucide-react";

export function ReloadButton() {
  return (
    <form method="get">
      <button className="secondary">
        <RefreshCw size={16} />
        再読み込み
      </button>
    </form>
  );
}
