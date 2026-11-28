# Security Specification & Payload-First Security TDD — OS MAIS MAIS

## Data Invariants
1. **PII Isolation**: Email addresses and private preferences live exclusively in `/users_private/{userId}` and are readable only by the owner or verified admins. `/users_public/{userId}` contains zero PII.
2. **Privilege Escalation Guard**: Regular members cannot create `/admins/{uid}`, cannot set `role: 'admin'` or `status: 'suspended'` on `/users_public/{uid}`, and cannot write `/club_config/*` or `/invites/*`.
3. **Invite-Only Registration**: Non-bootstrap users must atomically redeem an `'active'` invite code when creating `/users_public/{uid}`. Unverified email tokens (`email_verified == false`) cannot perform standard writes.
4. **Master Gate & Atomicity**: Post likes/comments require the parent `/posts/{postId}` to exist and must atomically update `likesCount`/`commentsCount` in the same batch (`getAfter`). DM messages require the sender to belong to `participants` on the parent conversation and atomically update `lastMessageAt`/`lastMessageText`.
5. **Private Scope Isolation**: Friendships, private conversations, messages, notifications, and reports are strictly scoped to their participants/recipients or admins—never readable via blanket `isSignedIn()` rules.

## The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Escalation**: `POST /users_public/attacker` with `role: "admin"` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection**: `PATCH /users_public/user1` adding ghost field `{ isVerifiedVip: true }` -> `PERMISSION_DENIED`.
3. **PII Snooping**: `GET /users_private/victimUid` as another authenticated member -> `PERMISSION_DENIED`.
4. **Email Spoofing**: Token with `email: "carlosgabriel00007@gmail.com"` and `email_verified: false` accessing `/admins` -> `PERMISSION_DENIED`.
5. **Blanket List Scraping**: `LIST /notifications` or `LIST /conversations` without `where` scoping to `request.auth.uid` -> `PERMISSION_DENIED`.
6. **Orphaned Like Desync**: `CREATE /posts/p1/likes/u1` without updating `posts/p1.likesCount` in the same batch -> `PERMISSION_DENIED`.
7. **ID Poisoning**: `CREATE /posts/aaaa...2000chars` -> `PERMISSION_DENIED`.
8. **Type/Size Poisoning**: `CREATE /posts/p1` with `text` > 2000 chars or `authorId != request.auth.uid` -> `PERMISSION_DENIED`.
9. **DM Eavesdropping**: `CREATE /conversations/u1_u2/messages/m1` by `u3` not in `participants` -> `PERMISSION_DENIED`.
10. **Invite Reuse Attack**: `UPDATE /invites/CODE1` where `existing.status == "used"` -> `PERMISSION_DENIED`.
11. **Terminal State Bypass on Reports**: Non-admin attempting `UPDATE /reports/r1` from `"resolved"` back to `"open"` -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: `CREATE /posts/p1` with forged past `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
