import Link from "next/link";
import type { Review } from "@/clients/approval";
import { decide } from "@/app/(dashboard)/actions";

const sats = (value: number) => value.toLocaleString("ja-JP") + " sat";
const labels = { pending: "承認待ち", approved: "承認済み", rejected: "却下" };

export function ApprovalList({ records }: { records: Review[] }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 font-semibold">承認待ち（{records.length}件）</h2>
      {!records.length && <p>承認待ちの依頼はありません。</p>}
      <ul className="divide-y divide-slate-200 rounded-lg bg-white">
        {records.map((r) => (
          <li key={r.plan.id}>
            <Link
              prefetch={false}
              className="block p-4 hover:bg-slate-50"
              href={`/?request=${r.request_id}&plan=${r.plan.id}`}
            >
              <div className="flex flex-wrap justify-between gap-2">
                <strong>{sats(r.amount_sats)}</strong>
                <span>
                  {r.plan.network} ／ {r.requested_by} ／ 承認{" "}
                  {r.decisions.length}/2
                </span>
              </div>
              <p className="mt-2 break-all font-mono text-sm text-blue-800">
                {r.destination}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ApprovalDetail({
  record: r,
  username,
  error,
}: {
  record: Review;
  username: string;
  error?: string;
}) {
  const { plan } = r;
  const own = r.requested_by === username;
  const voted = r.decisions.some((entry) => entry.username === username);
  const fields = [
    ["ネットワーク", plan.network],
    ["申請者", r.requested_by],
    ["送金先", r.destination],
    ["送金額", sats(r.amount_sats)],
    ["手数料率", r.fee_rate_sat_vb + " sat/vB"],
    ["手数料", sats(plan.fee_sats)],
    [
      "お釣り",
      plan.change
        ? sats(plan.change.value_sats) + " ／ " + plan.change.address
        : "なし",
    ],
    ["ウォレットID", r.wallet_id],
    ["申請ID", r.request_id],
    ["送金案ID", plan.id],
  ];
  return (
    <section className="mt-6">
      <Link prefetch={false} href="/" className="text-blue-800 underline">
        承認待ち一覧へ
      </Link>
      {error === "conflict" && (
        <p role="alert" className="mt-4 text-red-800">
          すでに判断済みです。最新の履歴を確認してください。
        </p>
      )}
      {error === "unknown" && (
        <p role="alert" className="mt-4 text-red-800">
          操作結果を確認できませんでした。最新の履歴を確認してください。
        </p>
      )}
      <div className="mt-4 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">
          送金内容 ／ {labels[r.status]}
        </h2>
        <dl className="my-4 divide-y divide-slate-100">
          {fields.map(([key, value]) => (
            <div key={key} className="grid gap-1 py-2 sm:grid-cols-[9rem_1fr]">
              <dt className="text-slate-600">{key}</dt>
              <dd className="break-all">{value}</dd>
            </div>
          ))}
        </dl>
        <h3 className="mb-2 font-semibold">判断履歴</h3>
        {!r.decisions.length && <p>まだ判断されていません。</p>}
        <ul>
          {r.decisions.map((entry) => (
            <li key={entry.username}>
              {entry.username} ／{" "}
              {entry.decision === "approve" ? "承認" : "却下"} ／{" "}
              {new Date(entry.decided_at).toLocaleString("ja-JP", {
                timeZone: "Asia/Tokyo",
              })}
              （日本時間）
            </li>
          ))}
        </ul>
        {r.status === "pending" &&
          (own || voted ? (
            <p className="mt-4">
              {own
                ? "申請者本人は判断できません。"
                : "判断済みです。もう1人の承認を待っています。"}
            </p>
          ) : (
            <form action={decide} className="mt-6 flex gap-4">
              <input type="hidden" name="request" value={r.request_id} />
              <input type="hidden" name="plan" value={plan.id} />
              <button
                className="rounded-lg bg-blue-800 px-6 py-3 text-white"
                name="decision"
                value="approve"
              >
                承認する
              </button>
              <button
                className="rounded-lg border border-red-700 px-6 py-3 text-red-800"
                name="decision"
                value="reject"
              >
                却下する
              </button>
            </form>
          ))}
      </div>
    </section>
  );
}
