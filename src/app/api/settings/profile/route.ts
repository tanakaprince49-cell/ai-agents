import { apiError, ok, readJson } from "@/lib/api";
import { db } from "@/lib/db";
import { ensureDefaultWorkspace, getWorkspaceSettings } from "@/lib/workspace";

type Body = {
  name?: string;
  email?: string;
  image?: string;
};

const IMAGE_RE = /^data:image\/(png|jpe?g|webp);base64,/;
const MAX_IMAGE_CHARS = 700_000; // ~500KB of base64 — resized client-side to 256px

/** Settings → Profile: update name / email / photo. Stored in the workspace
 *  settings JSON (no schema migration) and synced onto the owner user record. */
export async function POST(req: Request) {
  try {
    const ws = await ensureDefaultWorkspace();
    const body = await readJson<Body>(req);

    const name = body.name?.trim();
    const email = body.email?.trim().toLowerCase();
    const image = body.image;

    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      throw new Error("That email address does not look valid.");
    }
    if (image && (!IMAGE_RE.test(image) || image.length > MAX_IMAGE_CHARS)) {
      throw new Error("Photo must be a PNG/JPEG/WebP under ~500KB (it is resized automatically).");
    }

    const settings = getWorkspaceSettings(ws);
    const profile = {
      ...(settings.profile ?? {}),
      ...(name !== undefined ? { name } : {}),
      ...(email !== undefined && email !== "" ? { email } : {}),
      ...(image !== undefined ? { image } : {}),
    };

    await db.workspace.update({
      where: { id: ws.id },
      data: { settings: JSON.stringify({ ...settings, profile }) },
    });

    // Sync the owner user record (email is unique — surface conflicts clearly).
    if (name || email) {
      try {
        await db.user.update({
          where: { id: ws.ownerUserId },
          data: {
            ...(name ? { name } : {}),
            ...(email ? { email } : {}),
          },
        });
      } catch {
        throw new Error("That email is already in use by another account.");
      }
    }

    return ok({ profile });
  } catch (err) {
    return apiError(err);
  }
}
