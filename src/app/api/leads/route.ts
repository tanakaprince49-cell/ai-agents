export const dynamic = "force-dynamic";

import { apiError, ok } from "@/lib/api";
import { getLeadsPageData } from "@/lib/queries";
import { ensureDefaultWorkspace } from "@/lib/workspace";

export async function GET(req: Request) {
  try {
    const ws = await ensureDefaultWorkspace();
    const status = new URL(req.url).searchParams.get("status") ?? undefined;
    const data = await getLeadsPageData(ws.id, status ?? undefined);
    return ok(data);
  } catch (err) {
    return apiError(err);
  }
}
