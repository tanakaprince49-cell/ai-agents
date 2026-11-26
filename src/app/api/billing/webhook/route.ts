import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { db } from "@/lib/db";

/**
 * Stripe webhook placeholder.
 * - Verifies the signature when STRIPE_WEBHOOK_SECRET is set.
 * - On checkout.session.completed (or a demo payload), upgrades the workspace
 *   to STARTER_29 and raises the monthly lead quota.
 */
export async function POST(req: Request) {
  const raw = await req.text();

  // Real Stripe signature verification
  if (env.stripe.webhookSecret) {
    const signature = req.headers.get("stripe-signature") ?? "";
    const parts = Object.fromEntries(
      signature.split(",").map((kv) => kv.split("=") as [string, string]),
    );
    const timestamp = parts["t"];
    const v1 = parts["v1"];
    if (!timestamp || !v1) {
      return NextResponse.json({ ok: false, error: "Missing stripe-signature parts" }, { status: 400 });
    }
    const expected = crypto
      .createHmac("sha256", env.stripe.webhookSecret)
      .update(`${timestamp}.${raw}`)
      .digest("hex");
    if (expected !== v1) {
      return NextResponse.json({ ok: false, error: "Invalid signature" }, { status: 400 });
    }
  }

  let event: {
    type?: string;
    data?: { object?: { customer?: string; subscription?: string; metadata?: { workspaceId?: string } } };
    demo?: boolean;
    workspaceId?: string;
  };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const isUpgrade =
    event.demo === true || event.type === "checkout.session.completed" || event.type === "customer.subscription.created";
  if (!isUpgrade) {
    return NextResponse.json({ received: true, ignored: event.type ?? "unknown" });
  }

  const workspaceId =
    event.workspaceId ?? event.data?.object?.metadata?.workspaceId ?? (await firstWorkspaceId());
  if (!workspaceId) {
    return NextResponse.json({ ok: false, error: "No workspace to upgrade" }, { status: 404 });
  }

  await db.workspace.update({
    where: { id: workspaceId },
    data: {
      planTier: "STARTER_29",
      monthlyLeadQuota: 500,
      stripeCustomerId: event.data?.object?.customer ?? null,
      stripeSubscriptionId: event.data?.object?.subscription ?? null,
    },
  });

  return NextResponse.json({ ok: true, upgraded: workspaceId, plan: "STARTER_29", quota: 500 });
}

async function firstWorkspaceId(): Promise<string | null> {
  const ws = await db.workspace.findFirst({ orderBy: { createdAt: "asc" } });
  return ws?.id ?? null;
}
