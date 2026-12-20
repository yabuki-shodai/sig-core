import AuthenticatedPage from "@/components/common/layout/authenticated-page";
import UserTable from "@/components/users/user-table";

export const metadata = { title: "ユーザー管理 | SigCore" };

export default function Page() {
  return (
    <AuthenticatedPage title="ユーザー管理">
      <UserTable />
    </AuthenticatedPage>
  );
}
