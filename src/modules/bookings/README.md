# Bookings Module (Planned — Phase 2+)

Owns booking lifecycle logic for the `bookings` collection.

Confirmed status rules (enforced via `src/constants/business.constants.ts`):
- Pipeline: `requested -> accepted -> in-progress -> completed`
- Alternatives: `requested -> rejected`, `requested -> cancelled`
- Customers can request and cancel (`requested -> cancelled`) bookings, and track status.
- Technicians accept/reject requests, advance job status, and set the final repair amount.

Planned files: `booking.controller.ts`, `booking.service.ts`, `booking.routes.ts`, `booking.validation.ts`.
