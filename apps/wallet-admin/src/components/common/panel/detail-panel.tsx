import { SectionPanel } from "./section-panel";

export function DetailPanel({
  title,
  rows,
}: {
  title: React.ReactNode;
  rows: [string, React.ReactNode][];
}) {
  return (
    <SectionPanel title={title}>
      <dl className="mt-4 divide-y divide-line">
        {rows.map(
          ([label, value]) =>
            value != null && (
              <div
                key={label}
                className="grid grid-cols-[min(44%,144px)_minmax(0,1fr)] gap-4 py-3 last:pb-0"
              >
                <dt className="text-muted">{label}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
    </SectionPanel>
  );
}
