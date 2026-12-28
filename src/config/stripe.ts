import Stripe from "stripe";
import { env } from "./env.js";

let stripeClient: Stripe | null = null;

export function isStripeConfigured(): boolean {
  return Boolean(env.STRIPE_SECRET_KEY);
}

/**
 * Lazily instantiates the Stripe SDK client so the API server can boot and pass
 * health checks in environments where Stripe is not configured yet.
 * Stripe checkout/payment flows are intentionally NOT implemented in Phase 1.
 */
export function getStripe(): Stripe {
  if (!env.STRIPE_SECRET_KEY) {
    throw new Error(
      "Stripe is not configured. Set STRIPE_SECRET_KEY before using payment endpoints.",
    );
  }

  if (!stripeClient) {
    stripeClient = new Stripe(env.STRIPE_SECRET_KEY);
  }

  return stripeClient;
}
