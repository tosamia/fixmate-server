# Services Module (Planned — Phase 2+)

Owns business logic for the `services` collection only (no Mongoose models; native MongoDB driver via `getDb().collection(APP_COLLECTIONS.SERVICES)`).

Planned responsibilities:
- Technician CRUD for repair services (create, update, delete own services).
- ImgBB-hosted image URLs on service documents.
- Technician availability management (`isAvailable`).
- Admin approval/rejection of services.
- Public listing limited to **approved and available** services.

Planned files: `service.controller.ts`, `service.service.ts`, `service.routes.ts`, `service.validation.ts`.
