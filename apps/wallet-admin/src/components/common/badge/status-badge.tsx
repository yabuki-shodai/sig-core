const badgeColors = {
  primary: "bg-blue-50 text-blue-800 [&>span]:bg-primary",
  success: "bg-green-50 text-green-800 [&>span]:bg-success",
  warning: "bg-amber-50 text-amber-800 [&>span]:bg-warning",
  danger: "bg-red-50 text-red-800 [&>span]:bg-danger",
  neutral: "bg-slate-100 text-slate-600 [&>span]:bg-muted",
};

export function StatusBadge({
  tone,
  children,
}: {
  tone: keyof typeof badgeColors;
  children: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-2 text-xs leading-6 font-medium whitespace-nowrap ${badgeColors[tone]}`}
    >
      <span className="size-1.5 rounded-full" />
      {children}
    </span>
  );
}
