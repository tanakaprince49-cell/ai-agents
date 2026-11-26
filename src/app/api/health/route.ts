export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { env, resolveAiProviderName } from "@/lib/env";

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({
      ok: true,
      service: "leadpulse-ai",
      demoMode: env.demoMode,
      aiProvider: resolveAiProviderName(),
      aiModel: resolveAiProviderName() === "gemini" ? env.geminiModel : "mock-1",
      time: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
