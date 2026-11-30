import { NextResponse } from "next/server";
import { db, dbEnvStatus } from "@/lib/db";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const platformVars = dbEnvStatus();
  try {
    await db.$queryRaw`SELECT 1`;
    // Report the REAL provider chain — primary first. Never leak key values,
    // only which engines are configured.
    const chain = [
      ...(env.groqApiKey ? [{ engine: "groq", model: env.groqModel, role: "primary" }] : []),
      ...(env.geminiApiKey ? [{ engine: "gemini", model: env.geminiModel, role: env.groqApiKey ? "backup" : "primary" }] : []),
    ];
    return NextResponse.json({
      ok: true,
      service: "gdeck-ai",
      aiProvider: chain[0]?.engine ?? "none",
      aiModel: chain[0]?.model ?? null,
      aiChain: chain,
      aiConfigured: chain.length > 0,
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
