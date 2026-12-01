# HesapDefteri Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`accounts`, `products`, `transactions`, `orders`, `quotes`) belongs strictly to the authenticated and email-verified user matching `{userId}` (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. Every subcollection document must include `ownerId == request.auth.uid`, immutable after creation.
3. All document IDs (`userId`, `accountId`, `productId`, `txId`, `orderId`, `quoteId`) must match `^[a-zA-Z0-9_-]+$` and `size() <= 128`.
4. All `createdAt` and `updatedAt` timestamps must equal `request.time`.
5. No unknown ("shadow") fields are allowed on create (`keys().hasOnly(...)`) or update (`affectedKeys().hasOnly(...)`).
6. Bounded arrays: `items` (`size() <= 50`) and `paymentLines` (`size() <= 20`) are strictly capped.
7. Cross-collection references: `transactions`, `orders`, and `quotes` must reference an `accountId` that exists under `/users/$(userId)/accounts/$(accountId)`.
8. Terminal states: An order with `status == 'tamamlandi'` or `'iptal'` cannot revert; a quote with `status == 'onaylandi'` or `'reddedildi'` cannot revert.

## 2. Dirty Dozen Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated read on `/users/uid1/accounts/acc-1`.
2. Unverified email user (`email_verified: false`) writing `/users/uid1`.
3. Cross-user read: `uid2` reading `/users/uid1/accounts/acc-1` (PII leak test).
4. Cross-user list: `uid2` listing `/users/uid1/transactions`.
5. Identity spoofing: `uid1` creating `/users/uid1/accounts/acc-1` with `ownerId: "uid2"`.
6. Ghost/shadow field injection: `uid1` creating `/users/uid1` with extra `isAdmin: true`.
7. Malicious 1.5KB document ID poisoning on `/users/uid1/accounts/{1500_char_id}`.
8. Client timestamp tampering: `createdAt` set to past string instead of `request.time`.
9. Oversized `logoDataUrl` (> 300,000 chars) on `/users/uid1`.
10. Unbounded array injection: `items` array of length 51 on `/users/uid1/orders/ord-1`.
11. Orphaned transaction: creating `/users/uid1/transactions/tx-1` referencing non-existent `accountId`.
12. Terminal state bypass: updating an order already in `status: "tamamlandi"` back to `"bekliyor"`.
