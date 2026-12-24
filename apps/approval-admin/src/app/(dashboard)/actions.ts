"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { approvalRequest, isId } from "@/clients/approval";
import { sessionCookie } from "@/clients/cognito";

export async function decide(form: FormData) {
  const request = form.get("request");
  const plan = form.get("plan");
  const decision = form.get("decision");
  if (
    !isId(request) ||
    !isId(plan) ||
    (decision !== "approve" && decision !== "reject")
  )
    redirect("/?error=invalid");
  const store = await cookies();
  const token = store.get(sessionCookie)?.value;
  if (!token) redirect("/");
  const response = await approvalRequest(
    "/approvals/" + request + "/" + plan + "/decisions",
    token,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    },
  ).catch(() => null);
  if (response?.status === 401) {
    store.delete(sessionCookie);
    redirect("/?error=login");
  }
  const query = new URLSearchParams({ request, plan });
  if (response?.status === 409) query.set("error", "conflict");
  else if (!response?.ok) query.set("error", "unknown");
  // 応答だけでは成功と表示せず、保存された判断履歴を再取得する。
  revalidatePath("/");
  redirect("/?" + query);
}
