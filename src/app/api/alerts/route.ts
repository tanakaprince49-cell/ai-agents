export const dynamic = "force-dynamic";

import { apiError, ok } from "@/lib/api";
import { getAlertsPageData } from "@/lib/queries";
import { ensureDefaultWorkspace } from "@/lib/workspace";

export async function GET() {
  try {
    const ws = await ensureDefaultWorkspace();
    const alerts = await getAlertsPageData(ws.id);
    return ok({ alerts });
  } catch (err) {
    return apiError(err);
  }
}
