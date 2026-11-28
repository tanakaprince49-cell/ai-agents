import { apiError, ok, readJson } from "@/lib/api";
import { db } from "@/lib/db";
import { ensureDefaultWorkspace, getWorkspaceSettings } from "@/lib/workspace";

type Body = {
  name?: string;
  role?: string;
  industry?: string;
  sellingTo?: string;
  useCase?: string;
  teamSize?: string;
};

/** First-time /welcome onboarding: stores who the user is and what industry
 *  they build in, then marks onboarding complete so future sign-ins go
 *  straight to the dashboard. */
export async function POST(req: Request) {
  try {
    const ws = await ensureDefaultWorkspace();
    const body = await readJson<Body>(req);

    if (!body.name?.trim()) throw new Error("Your name is required.");
    if (!body.industry?.trim()) throw new Error("Your industry is required.");

    const settings = getWorkspaceSettings(ws);
    const profile = {
      ...(settings.profile ?? {}),
      name: body.name.trim(),
      role: body.role ?? "",
      industry: body.industry.trim(),
      sellingTo: body.sellingTo?.trim() ?? "",
      useCase: body.useCase ?? "",
      teamSize: body.teamSize ?? "",
      onboardedAt: new Date().toISOString(),
    };

    await db.workspace.update({
      where: { id: ws.id },
      data: { settings: JSON.stringify({ ...settings, profile }) },
    });
    await db.user
      .update({ where: { id: ws.ownerUserId }, data: { name: profile.name } })
      .catch(() => undefined);

    return ok({ profile, next: "/onboarding" });
  } catch (err) {
    return apiError(err);
  }
}
