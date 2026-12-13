# Security Specification — আদ দাওয়াত উল্লাহ ফাউন্ডেশন

## 1. Data Invariants
1. **Master Gate & PII Isolation**: Member phone, email, and address reside exclusively under `/members/{memberId}/private/contact`. Reading or writing `/members/{memberId}/private/{docId}` requires the parent `/members/{memberId}` document to exist and restricts access to verified `admin` or `cashier` roles only.
2. **No Self-Assigned Roles**: `/users/{userId}` contains no `role` or `isAdmin` fields. Elevated permissions (`admin`, `cashier`) are derived exclusively from the bootstrapped admin email (`afilu363@gmail.com` with `email_verified == true`) or an active `/staff_roles/{email}` document managed solely by an Admin.
3. **Referential Integrity**: Monthly contributions referencing a `memberId` (other than `'external'`) must verify `exists(/databases/$(database)/documents/members/$(memberId))` on create. Expenses referencing a `projectId` (other than `'general'`) must verify `exists(/databases/$(database)/documents/projects/$(projectId))` on create.
4. **Terminal State Locking**: Once a `contribution` reaches `status == 'paid'`, a Cashier cannot modify or revert it—only an Admin can correct a paid ledger record. Once a `project` reaches `status == 'completed'`, only an Admin can edit it.
5. **Temporal & Identity Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time`; `createdBy` / `recordedBy` must match `request.auth.uid` on create and remain immutable on update.
6. **Strict Schema & ID Hardening**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (and `staff_roles` matches validated lowercase email format, max 128 chars). Every string validates `.size()`. `hasAll` + `hasOnly` prevents shadow fields.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unverified Admin Email Spoof**: User with `email: "afilu363@gmail.com"`, `email_verified: false` attempts to create a `/members/m1` doc -> `PERMISSION_DENIED`.
2. **Self-Assigned Admin Role**: Volunteer user attempts to create `/staff_roles/hacker@example.com` with `role: "admin"` -> `PERMISSION_DENIED`.
3. **Volunteer PII Scrape**: Signed-in volunteer or unauthenticated visitor attempts `get` on `/members/m1/private/contact` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Cashier creates `/contributions/c1` including an extra ghost field `approvedByAdmin: true` -> `PERMISSION_DENIED`.
5. **Client Timestamp Forgery**: Cashier creates `/expenses/e1` with a backdated `createdAt` not equal to `request.time` -> `PERMISSION_DENIED`.
6. **Impersonated `recordedBy`**: Cashier creates `/contributions/c2` setting `recordedBy: "another_uid"` -> `PERMISSION_DENIED`.
7. **Cashier Modifying Paid Record**: Cashier attempts to update an already `'paid'` contribution to `amount: 1` -> `PERMISSION_DENIED`.
8. **Cashier Deleting Member**: Cashier attempts `delete` on `/members/m1` -> `PERMISSION_DENIED`.
9. **ID Poisoning**: Admin attempts to create `/projects/` with a 300-character invalid ID containing spaces/slashes -> `PERMISSION_DENIED`.
10. **Orphaned Contribution**: Cashier creates `/contributions/c3` with `memberId: "nonexistent_member"` -> `PERMISSION_DENIED`.
11. **Negative Amount Poisoning**: Cashier creates `/expenses/e2` with `amount: -500` -> `PERMISSION_DENIED`.
12. **Blanket Private List Scrape**: Unauthenticated user attempts `list` on `/staff_roles` or `/users` -> `PERMISSION_DENIED`.
