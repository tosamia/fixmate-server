# Users Module (Planned — Phase 2+)

Admin user and role management built **directly on BetterAuth's `user` collection** (`APP_COLLECTIONS.USER` = `"user"`).

Security & schema rule:
- **Never create a duplicate `users` collection.**
- User identity, credentials, sessions, and accounts belong to BetterAuth.
- This module only manages role assignment / admin user listing against the existing `user` collection once role configuration is finalized in the authentication phase.

Planned files: `user.controller.ts`, `user.service.ts`, `user.routes.ts`, `user.validation.ts`.
