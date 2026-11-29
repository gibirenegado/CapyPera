# CapyPera Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`accounts`, `creditCards`, `shopAccounts`, `installments`, `transactions`, `recurringBills`, `pautang`, `borrowedDebts`) belongs strictly to `userId` where `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. Every subcollection document requires the parent `/users/{userId}` workspace document to exist before writes or single-document reads succeed.
3. No `list` query may inspect other users' collections (`resource.data.userId == request.auth.uid` is enforced on all `allow list` rules).
4. Document IDs are strictly bounded (`1..128` chars matching `^[a-zA-Z0-9_-]+$`) to prevent path/resource poisoning.
5. `userId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. Once a `Pautang` or `BorrowedDebt` record reaches terminal status `'paid'`, further updates are rejected.
7. `Installment.cardId` must reference an existing card under `/users/{userId}/creditCards/{cardId}` (when `billingSourceType` is `'card'` or omitted) or an existing shop billing profile under `/users/{userId}/shopAccounts/{shopId}` (when `billingSourceType` is `'shop'`).
8. Optional numeric boundaries (`madnessLimit`, `fee` `0..100000000`), bounded `allowedInstallmentTerms` lists (max 10 integers `1..60`), `limitScope` (`'regular' | 'madness'`), `firstPaymentDate` (`<=10` chars), and `transfer` transaction metadata (`targetLabel <= 80` chars) are strictly validated in Firestore rules.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Cross-User Read/List**: User B attempts `get` or `list` on `/users/userA/accounts`.
2. **Identity Spoofing on Create**: User A writes to `/users/userA/accounts/acc1` with `userId: "userB"`.
3. **Unverified Email Write**: User A with `email_verified: false` attempts to create `/users/userA`.
4. **Shadow / Ghost Field Injection**: User A creates an account with an extra field `{ isAdmin: true }`.
5. **Client Timestamp Forgery**: User A creates a transaction with `createdAt: new Date("2020-01-01")` instead of `serverTimestamp()`.
6. **Immutable Field Mutation**: User A updates an account trying to change `createdAt` or `userId`.
7. **ID Poisoning**: User A attempts to write `/users/userA/transactions/${"x".repeat(300)}`.
8. **Type / Boundary Poisoning**: User A updates `UserWorkspace.customBgHex` with `"javascript:alert(1)"` or `name` with a 500-char string.
9. **Unbounded Array Injection**: User A updates `UserWorkspace.customPlatforms` with 25 elements (exceeding limit of 10).
10. **Orphaned Installment**: User A creates an `Installment` referencing a non-existent `cardId`.
11. **Terminal State Violation**: User A attempts to update a `Pautang` document whose `status` is already `'paid'`.
12. **Blanket Unauthenticated Access**: Unauthenticated caller (`auth == null`) reads or writes any path.
