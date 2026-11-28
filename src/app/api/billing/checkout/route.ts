import { apiError, ok } from "@/lib/api";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { ensureDefaultWorkspace } from "@/lib/workspace";

/**
 * Stripe Checkout.
 * - With STRIPE_SECRET_KEY + STRIPE_PRICE_ID set, creates a real Checkout session
 *   via the Stripe REST API.
 * - Without keys, returns a graceful message — billing is never simulated.
 */
export async function POST() {
  try {
    const ws = await ensureDefaultWorkspace();

    if (env.stripe.secretKey && env.stripe.priceId) {
      const origin = env.appUrl;
      const params = new URLSearchParams({
        mode: "subscription",
        "line_items[0][price]": env.stripe.priceId,
        "line_items[0][quantity]": "1",
        success_url: `${origin}/settings?checkout=success`,
        cancel_url: `${origin}/settings?checkout=cancelled`,
        customer_email: "founder@gdeck.org",
        "metadata[workspaceId]": ws.id,
      });
      const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.stripe.secretKey}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Stripe checkout failed: ${text.slice(0, 200)}`);
      }
      const session = (await res.json()) as { url: string };
      return ok({ mode: "stripe", url: session.url });
    }

    return ok({
      mode: "unconfigured",
      url: null,
      message:
        "Stripe billing is not configured yet — add STRIPE_SECRET_KEY and STRIPE_PRICE_ID to enable checkout.",
    });
  } catch (err) {
    return apiError(err);
  }
}
