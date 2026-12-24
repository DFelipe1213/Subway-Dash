# Security Specification — Subway Dash 3D Firestore

## 1. Data Invariants
1. A `/users/{userId}` document belongs strictly to `request.auth.uid == userId`, contains zero public exposure, and requires an authenticated session (`request.auth != null`) for reads and writes.
2. Public leaderboard documents (`/leaderboard_classic/{userId}` and `/leaderboard_nocoin/{userId}`) contain **no PII** (never `email`, `phone`, or auth tokens) and are writable only by their authenticated owner (`request.auth.uid == userId`).
3. Every document ID must satisfy `^[a-zA-Z0-9_\-]+$` and `size() <= 128`.
4. All numeric counters, scores, times, and upgrade levels (`1..5`) are bounded integers.
5. `createdAt` and `ownerId`/`userId` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. Leaderboard list queries must explicitly filter positive entries (`score > 0` or `timeMs > 0`) enforced directly in security rules.
7. Leaderboard updates cannot downgrade an existing player's personal best (`score >= existing().score` / `timeMs >= existing().timeMs`).

## 2. The "Dirty Dozen" Attack Payloads (All must return PERMISSION_DENIED)
1. **Cross-user save read**: User B attempts `get /users/userA`.
2. **Cross-user save overwrite**: User B attempts `update /users/userA` with `totalCoins: 999999`.
3. **Shadow field injection**: User A sends `isAdmin: true` in `/users/userA`.
4. **Unauthenticated write**: Unauthenticated client (`request.auth == null`) writes `/leaderboard_classic/userA`.
5. **Identity spoofing**: User A creates `/leaderboard_classic/userA` with `userId: "userB"`.
6. **Negative / NaN / oversized score**: User A sends `score: -100` or `score: 999999999`.
7. **Forged timestamp**: User A sends `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
8. **Invalid power-up level**: User A sends `powerLevels: { jetpack: 99, magnet: 1, sneakers: 1, multiplier: 1 }`.
9. **Skin allowlist poisoning**: User A sends `unlockedSkins: ["classic", "hacker_skin"]` or a list of 15 items.
10. **PII / Ghost field in leaderboard**: User A sends `email: "a@b.com"` in `/leaderboard_classic/userA`.
11. **Oversized string DoS**: User A sends `playerName` of 5,000 characters.
12. **Blanket list query / downgrade**: Unfiltered list on `/users` OR lowering `score` from `10000` to `10` on `/leaderboard_classic/userA`.
