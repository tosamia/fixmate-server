# Payments Module (Planned — Payments Phase, NOT Phase 1)

Owns payment records in the `payments` collection and Stripe integration via `getStripe()`.

Confirmed rules:
- Payment is allowed only for **completed and unpaid** bookings (`isBookingPayable`).
- Customers pay after repair completion and can view payment history.
- Admin monitors transactions and revenue.

Planned files: `payment.controller.ts`, `payment.service.ts`, `payment.routes.ts`, `payment.validation.ts`, Stripe webhook handler (raw body required).
