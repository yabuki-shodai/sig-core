"use client";

import Link from "next/link";
import { DataTable } from "@/components/common/table/data-table";
import { EmptyState } from "@/components/common/state/empty-state";

type Row = { id: string; [key: string]: string | number };
type Column = {
  key: string;
  label: string;
  align?: "left" | "center" | "right";
  mono?: boolean;
  hrefKey?: string;
};

export function ListPanel({
  title,
  columns,
  rows,
  emptyState = <EmptyState />,
}: {
  title: string;
  columns: Column[];
  rows: Row[] | null;
  emptyState?: React.ReactNode;
}) {
  return (
    <section className="min-w-0">
      <h2 className="mb-4">{title}</h2>
      <DataTable<Row>
        label={title}
        rows={rows ?? []}
        className={rows?.length ? undefined : "[&_tbody]:hidden"}
        columns={columns.map(({ key, label, align, mono, hrefKey }) => ({
          key,
          label,
          align,
          value: (row) => row[key],
          render: hrefKey
            ? (row) =>
                row[hrefKey] ? (
                  <Link href={String(row[hrefKey])} className="font-medium underline">
                    {row[key]}
                  </Link>
                ) : (
                  row[key]
                )
            : mono
              ? (row) => <code>{row[key]}</code>
              : undefined,
        }))}
      />
      {rows?.length === 0 && emptyState}
    </section>
  );
}
