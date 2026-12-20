import { CircleHelp } from "lucide-react";
import AuthenticatedPage from "@/components/common/layout/authenticated-page";
import ServiceTable from "@/components/system-status/service-table";

export const metadata = { title: "システム状態 | SigCore" };

export default function Page() {
  return (
    <AuthenticatedPage title="システム状態">
      <p className="mb-4 flex items-center gap-2 text-muted">
        <CircleHelp size={18} aria-hidden />
        システム状態は未確認です
      </p>
      <ServiceTable />
    </AuthenticatedPage>
  );
}
