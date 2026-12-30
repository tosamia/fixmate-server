import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";
import Stripe from "stripe";

// Exercise the compiled service without contacting Stripe or a database.
const secret = () => randomBytes(32).toString("hex");
Object.assign(process.env, {
  NODE_ENV: "test",
  MONGODB_URI: "mongodb://unused.invalid/fixmate",
  JWT_SECRET: secret(),
  BETTER_AUTH_SECRET: secret(),
  STRIPE_WEBHOOK_SECRET: secret(),
});
const { createCheckoutSession, verifyCheckoutSession, handleStripeWebhook } =
  await import("../dist/services/payment.service.js");

test("checkout retries, delayed settlement, ownership and duplicate delivery", async (t) => {
  const customer = { id: new ObjectId().toString() };
  const booking = {
    _id: new ObjectId(), customerId: customer.id, customerEmail: "demo@example.invalid",
    status: "completed", paymentStatus: "unpaid", finalAmount: 45, serviceTitle: "Repair",
  };
  const id = booking._id.toString();
  const payments = [];
  const update = async (_, changes) => {
    Object.assign(booking, changes.$set);
    for (const key of Object.keys(changes.$unset ?? {})) delete booking[key];
    return { ...booking, matchedCount: 1 };
  };
  const collections = {
    bookings: { findOne: async () => booking, findOneAndUpdate: update, updateOne: update },
    payments: {
      createIndex: async () => {},
      findOne: async () => payments[0],
      insertOne: async (doc) => {
        const insertedId = new ObjectId();
        payments.push({ ...doc, _id: insertedId });
        return { insertedId };
      },
    },
  };
  t.mock.method(MongoClient.prototype, "db", () => ({ collection: name => collections[name] }));
  const keys = [];
  let session;
  const stripe = { checkout: { sessions: {
    retrieve: async () => session,
    create: async (params, options) => {
      assert.equal(params.integration_identifier, "ph0011");
      assert.equal(params.metadata.userId, customer.id);
      keys.push(options.idempotencyKey);
      session = {
        ...params, id: "session_" + keys.length, url: "https://example.invalid",
        status: "open", payment_status: "unpaid", amount_total: 4500, currency: "usd",
      };
      return session;
    },
  } } };
  const checkout = () => createCheckoutSession(customer, id, stripe);
  const webhook = (type) => {
    const payload = JSON.stringify({ type, data: { object: session } });
    const signature = Stripe.webhooks.generateTestHeaderString({
      payload, secret: process.env.STRIPE_WEBHOOK_SECRET,
    });
    return handleStripeWebhook(Buffer.from(payload), signature);
  };
  await checkout();
  assert.equal((await checkout()).reused, true);
  delete booking.stripeCheckoutSessionId; // Simulate losing the first DB acknowledgement.
  await checkout();
  assert.ok(keys[0]);
  assert.equal(keys[0], keys[1]);
  session.status = "complete";
  booking.stripeCheckoutExpiresAt = new Date(0);
  await assert.rejects(checkout, { code: "PAYMENT_PROCESSING" });
  await webhook("checkout.session.async_payment_failed");
  await checkout();
  assert.notEqual(keys[1], keys[2]);
  const verify = () => verifyCheckoutSession(customer, session.id, stripe);
  session.payment_status = "paid";
  assert.equal((await verify()).paid, false);
  session.status = "complete";
  session.metadata.userId = "other";
  await assert.rejects(verify, { statusCode: 403 });
  session.metadata.userId = customer.id;
  session.amount_total++;
  await assert.rejects(verify);
  session.amount_total--;
  assert.equal(payments.length, 0);
  assert.equal((await verify()).paid, true);
  await webhook("checkout.session.completed");
  assert.equal(payments.length, 1);
  assert.equal(booking.paymentStatus, "paid");
});
