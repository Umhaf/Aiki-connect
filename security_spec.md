# AikiConnect Firestore Security Specification

## 1. Data Invariants
1. `/users/{userId}` documents store non-PII preferences (`uid`, `fullName`, `role`, `language`, `state`, `lga`, `bio`, `createdAt`, `updatedAt`) and can only be read or written by the authenticated owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) or verified admin.
2. PII (`email`, `phone`, `neighborhood`) is strictly isolated in `/users/{userId}/private/info` and is never accessible to other users.
3. Users cannot self-assign `admin` privileges (`role` is strictly constrained to `['customer', 'provider']`).
4. `/users/{userId}/saved_providers/{providerId}` and `/users/{userId}/job_drafts/{draftId}` require parent user document existence or matching `ownerId == request.auth.uid`, strict `keys().hasAll(...) && keys().hasOnly(...)`, bounded string lengths, and server timestamps (`request.time`).
5. Once a `job_draft` transitions to terminal `status == 'published'`, further client updates are locked unless performed by an administrator.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/u1`
2. Cross-user PII read of `/users/u1/private/info` by `u2`
3. Unverified email (`email_verified: false`) attempting write to `/users/u1`
4. Identity spoofing: `u2` writing `/users/u1` or setting `uid: 'u1'`
5. Privilege escalation: `u1` setting `role: 'admin'` in `/users/u1`
6. Shadow/ghost field injection: adding `isVerified: true` to `/users/u1`
7. Client-forged timestamp: setting `createdAt: new Date('2020-01-01')` instead of `serverTimestamp()`
8. Oversized string DoS: setting `bio` > 500 characters or `fullName` > 120 characters
9. ID poisoning: creating doc with ID containing spaces/slashes or > 128 chars
10. Cross-owner saved provider write: `u2` writing `/users/u1/saved_providers/p1` with `ownerId: 'u2'`
11. Negative/invalid budget: creating `job_draft` with `budgetNgn: -500`
12. Terminal state mutation: updating a `job_draft` whose `status` is already `'published'`
