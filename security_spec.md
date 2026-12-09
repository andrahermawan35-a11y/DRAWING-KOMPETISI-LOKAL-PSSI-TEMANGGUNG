# Security Specification — Drawing PSSI Kabupaten Temanggung

## 1. Data Invariants
1. **Admin-Only Mutation**: Unauthenticated visitors and non-admin signed-in users can never create, update, or delete `teams`, `venues`, `matches`, `tournament_meta`, or `activity_logs`.
2. **Email Verification Enforcement**: Admin privileges require `request.auth != null && request.auth.token.email_verified == true`.
3. **PII Isolation**: The `admins/{uid}` collection stores admin email/UID and is strictly readable only by the owner (`uid == request.auth.uid`) or verified admin; no unauthenticated read or blanket list is allowed.
4. **Path ID Hardening**: All document IDs (`teamId`, `venueId`, `matchId`, `metaId`, `logId`, `uid`) must match `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
5. **Temporal & Identity Integrity**: `createdAt` and `updatedAt` must equal `request.time`; `actorUid` in `activity_logs` must equal `request.auth.uid`.
6. **Strict Schema & Bounds**: No extra shadow fields (`hasOnly`), bounded string sizes, bounded `scheduleDates` array (`<= 30`), and valid enum checks.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Team Creation**: Anonymous client attempts `create` on `/teams/t_999` -> `PERMISSION_DENIED`.
2. **Non-Admin Signed-In Mutation**: Verified Google user outside admin allowlist attempts `update` on `/matches/liga1_R16_A` -> `PERMISSION_DENIED`.
3. **Unverified Email Admin Spoof**: Token with admin email string but `email_verified: false` attempts `write` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Team**: Admin attempts `create` on `/teams/t_shadow` with extra `{ isSuperAdmin: true }` -> `PERMISSION_DENIED`.
5. **Path ID Poisoning**: Attempt to `create` `/teams/bad$id..with..chars` or 500-char ID -> `PERMISSION_DENIED`.
6. **Client Timestamp Forgery**: Admin attempts `create` on `/teams/t_fake_time` with client-supplied `updatedAt` instead of `request.time` -> `PERMISSION_DENIED`.
7. **PII Blanket Read on Admins**: Non-admin user attempts `get` or `list` on `/admins` -> `PERMISSION_DENIED`.
8. **Self-Assigned Admin Escalation**: Non-admin user attempts `create` on `/admins/{ownUid}` -> `PERMISSION_DENIED`.
9. **Oversized String Resource Exhaustion**: Attempt to write 10,000-char `name` on `/venues/v_big` -> `PERMISSION_DENIED`.
10. **Unbounded Array Injection**: Attempt to write 100 items in `tournament_meta.scheduleDates` -> `PERMISSION_DENIED`.
11. **Invalid Enum Status / League**: Attempt to write `leagueId: "liga99"` on `/matches/m_bad` -> `PERMISSION_DENIED`.
12. **Actor UID Spoofing in Activity Log**: Admin attempts `create` on `/activity_logs/log1` with `actorUid: "someone_else"` -> `PERMISSION_DENIED`.
