import { NextResponse } from "next/server";
import { db, dbEnvStatus } from "@/lib/db";
import { env, resolveAiProviderName } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const platformVars = dbEnvStatus();
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({
      ok: true,
      service: "leadpulse-ai",
      demoMode: env.demoMode,
      aiProvider: resolveAiProviderName(),
      aiModel: resolveAiProviderName() === "gemini" ? env.geminiModel : "mock-1",
      db: "connected",
      dbEnvVars: platformVars,
      time: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        db: "connection failed",
        dbEnvVars: platformVars,
        hint: platformVars.every((v) => !v.set)
          ? "No database env vars visible — the Vercel Neon integration is not connected to this project, or the deployment predates the connection. Connect Storage → neon-amber-engine → Connect Project, then Redeploy."
          : "Database env vars exist but the connection failed — check the URL/credentials.",
        error: err instanceof Error ? err.message.slice(0, 300) : String(err),
      },
      { status: 500 },
    );
  }
}
