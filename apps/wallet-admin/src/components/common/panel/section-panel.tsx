export function SectionPanel({
  title,
  children,
}: {
  title: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="panel flex flex-col">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
