import Stripe from "stripe";
import { env } from "./env.js";
import { ApiError } from "../utils/ApiError.js";

let stripeClient: Stripe | null = null;
let stripeClientOverride: Stripe | null = null;

export function isStripeConfigured(): boolean {
  return Boolean(
    env.STRIPE_SECRET_KEY && env.STRIPE_SECRET_KEY.startsWith("sk_test_"),
  );
}

/**
 * Test-only seam for injecting a mocked Stripe client in automated tests.
 * Production code always uses the real SDK client created from env.
 */
export function setStripeClientForTests(client: Stripe | null): void {
  stripeClientOverride = client;
}

/**
 * Lazily instantiates the Stripe SDK client so the API server can boot and pass
 * health checks in environments where Stripe is not configured yet.
 *
 * FixMate intentionally supports Stripe test mode only. Missing keys or live
 * mode keys return a clear configuration error instead of attempting a charge.
 */
export function getStripe(): Stripe {
  if (stripeClientOverride) {
    return stripeClientOverride;
  }

  if (!env.STRIPE_SECRET_KEY) {
    throw new ApiError(
      503,
      "Stripe is not configured. Set STRIPE_SECRET_KEY to a Stripe test-mode secret key (sk_test_...).",
      { code: "STRIPE_NOT_CONFIGURED" },
    );
  }

  if (!env.STRIPE_SECRET_KEY.startsWith("sk_test_")) {
    throw new ApiError(
      503,
      "Only Stripe test mode is supported. Set STRIPE_SECRET_KEY to a test-mode secret key starting with sk_test_.",
      { code: "STRIPE_TEST_MODE_REQUIRED" },
    );
  }

  if (!stripeClient) {
    stripeClient = new Stripe(env.STRIPE_SECRET_KEY);
  }

  return stripeClient;
}

export function getStripeWebhookSecret(): string {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    throw new ApiError(
      503,
      "Stripe webhook signing secret is not configured. Set STRIPE_WEBHOOK_SECRET.",
      { code: "STRIPE_WEBHOOK_NOT_CONFIGURED" },
    );
  }
  return env.STRIPE_WEBHOOK_SECRET;
}
