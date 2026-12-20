import AuthenticatedPage from "@/components/common/layout/authenticated-page";
import ApprovalTabs from "@/components/approvals/approval-tabs";

export const metadata = { title: "承認管理 | SigCore" };

export default function Page() {
  return (
    <AuthenticatedPage title="承認管理">
      <ApprovalTabs />
    </AuthenticatedPage>
  );
}
