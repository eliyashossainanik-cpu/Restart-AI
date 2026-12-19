# RESTART AI — Security Specification (Phase 0 TDD)

## Data Invariants
1. Default-deny catch-all at `/databases/{database}/documents/{document=**}`.
2. Admin access requires `request.auth.token.email_verified == true` AND either membership in `/admins/{request.auth.uid}` or the bootstrapped owner email (`eliyashossainanik2007@gmail.com`) during initial `/admins/{uid}` creation.
3. Students cannot assign themselves `role: 'admin'`, modify `dailyLimit`, change `status`, or mutate another student's profile, notes, or logs.
4. User PII (`email`) is strictly isolated inside `/users/{uid}/private/info` — readable only by the owner or verified admin.
5. `usage_logs` are strictly append-only (no client `update` or `delete` by non-admins) and `createdAt`/`updatedAt` must equal `request.time`.
6. Every document ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars) on single-doc operations, and every string/array field enforces strict `.size()` caps.

## Dirty Dozen Adversarial Payloads (all MUST yield PERMISSION_DENIED)
1. **Self-Admin Escalation**: Student writes `{ role: "admin" }` to `/users/{studentUid}` on create.
2. **Quota Tampering**: Student updates `/users/{studentUid}` with `{ dailyLimit: 99999 }`.
3. **Ghost/Shadow Field**: Student creates `/saved_lessons/{id}` with extra `{ isVerified: true }`.
4. **Email Spoofing**: Unverified account (`email_verified: false`) matching owner email attempts to create `/admins/{uid}`.
5. **Cross-User PII Read**: Student A calls `get` on `/users/{studentB}/private/info`.
6. **Blanket List Scrape**: Student calls `list` on `/users` or `/usage_logs` without `ownerId == uid` constraint.
7. **ID Poisoning**: Attacker writes `/saved_lessons/` + `'a'.repeat(200)` or `'bad$id!'`.
8. **Timestamp Forgery**: Student creates `/usage_logs/{id}` with client-supplied past `createdAt`.
9. **Suspended Account Bypass**: Suspended student (`status: 'suspended'`) attempts to increment `dailyUsed`.
10. **Log Tampering**: Student attempts `update` or `delete` on their own `/usage_logs/{id}`.
11. **Non-Admin Settings Write**: Student updates `/platform_settings/global` (`defaultDailyLimit: 9999`).
12. **Oversized Note DoS**: Student sets `noteText` to 50,000 characters (> 4,000 limit).
