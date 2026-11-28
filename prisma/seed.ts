/**
 * Bootstraps the default workspace so the app is ready on first run.
 * Production-safe: creates NO sample campaigns, leads, or mailboxes.
 *
 *   npm run db:seed
 */
import "dotenv/config";
import { db } from "../src/lib/db";
import { ensureDefaultWorkspace } from "../src/lib/workspace";

async function main() {
  console.log("Bootstrapping gdeck workspace…");
  const ws = await ensureDefaultWorkspace();
  console.log(`Workspace ready: ${ws.name} (${ws.slug}) — plan ${ws.planTier}`);
  console.log(
    "No demo data created. Complete the 5-step onboarding at /onboarding to launch your first real campaign.",
  );
  console.log("Seed complete ✓");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
