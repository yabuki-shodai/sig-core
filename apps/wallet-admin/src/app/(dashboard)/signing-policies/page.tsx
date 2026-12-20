import AuthenticatedPage from "@/components/common/layout/authenticated-page";
import { SectionPanel } from "@/components/common";

export const metadata = { title: "署名ポリシー | SigCore" };

const sections = [
  { title: "送金上限", fields: ["1回あたり（BTC）", "1日あたり（BTC）"] },
  { title: "承認条件", fields: ["必要な承認数", "承認者の条件"] },
  { title: "送金先制限", fields: ["アドレス制限", "許可アドレス"] },
];

export default function Page() {
  return (
    <AuthenticatedPage title="署名ポリシー">
      <div className="grid gap-6 xl:grid-cols-3">
        {sections.map(({ title, fields }) => (
          <SectionPanel key={title} title={title}>
            <ul className="mt-4 divide-y divide-line text-muted">
              {fields.map((field) => (
                <li key={field} className="py-3 last:pb-0">
                  {field}
                </li>
              ))}
            </ul>
          </SectionPanel>
        ))}
      </div>
    </AuthenticatedPage>
  );
}
