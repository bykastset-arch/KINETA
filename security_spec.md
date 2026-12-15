# Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Owner-Only Profile Isolation**: A document at `/users/{userId}` can only be read, created, or updated by the authenticated, email-verified user whose `request.auth.uid == userId` and whose payload `ownerId == request.auth.uid`.
2. **Master Gate on Subcollection**: A workout log at `/users/{userId}/workouts/{workoutId}` cannot be created unless the parent `/users/{userId}` document exists and belongs to `request.auth.uid`.
3. **Immutable Identity & Creation Timestamps**: `ownerId` and `createdAt` can never be changed after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **Strict Payload Boundaries**: No extra/ghost fields (`hasOnly`), bounded array sizes (`exercises.size() <= 15` on profile, `<= 20` on workout), bounded strings, and valid ID regex (`^[a-zA-Z0-9_\\-]+$`).
5. **No Blanket List Scraping**: `list` on `/users` is denied; `list` on `/users/{userId}/workouts` enforces `resource.data.ownerId == request.auth.uid` and `userId == request.auth.uid`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/uid1`.
2. Reading or writing `/users/otherUid` while signed in as `uid1`.
3. Creating `/users/uid1` with `ownerId: "otherUid"` (Identity Spoofing).
4. Creating `/users/uid1` with an extra ghost field `{ ..., isAdmin: true }` (Shadow Update).
5. Creating `/users/uid1` with `email_verified: false` (Unverified User).
6. Creating `/users/uid1` with `currentWeek: 9999` (Out-of-bounds integer).
7. Creating `/users/uid1` with `exercises: []` or 50 items (Array boundary violation).
8. Updating `/users/uid1` to mutate `ownerId` or `createdAt` (Immortal field mutation).
9. Updating `/users/uid1` with a forged client `updatedAt` != `request.time` (Temporal forgery).
10. Creating `/users/uid1/workouts/bad$id` with invalid characters in document ID (ID Poisoning).
11. Creating `/users/uid1/workouts/w1` when parent `/users/uid1` does not exist (Orphaned write).
12. Listing `/users` collection or `/users/otherUid/workouts` (Unauthorized query scraping).
