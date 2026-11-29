# Security Specification — PT Billiards Chấm Công

## 1. Data Invariants
1. **Sole Admin Invariant**: At most ONE document can exist in `/admins/{uid}`, and `/system_state/admin_lock` is created atomically alongside `/admins/{uid}` using `existsAfter`. Once `/system_state/admin_lock` exists, no other user on any device can create `/admins/{uid}`, create `/system_state/admin_lock`, or create a `/users_public/{uid}` document with `role == 'admin'`.
2. **Self-Assigned Role Prevention**: During `/users_public/{uid}` creation, a user can only set `role: 'admin'` if `!exists(/system_state/admin_lock)` AND `existsAfter(/admins/$(request.auth.uid))`. Otherwise `role` MUST be `'staff'`.
3. **Admin-Only Roster Deletion**: Only the sole Admin (`isAdmin()`) can delete a staff profile (`/users_public/{uid}` or `/users_private/{uid}`), and Admin cannot delete their own profile. Staff users can never delete their own or others' names/profiles.
4. **Shift Record Ownership & Status Integrity**: Staff can only create `shift_records` with `employeeId == request.auth.uid`, `status == 'pending'`, valid `shifts` (`['morning', 'afternoon', 'evening']` subset, size <= 3), valid `overtimeMinutes` (0–180, multiple of 15), and `createdAt == request.time`. Only Admin can transition `status` to `'approved'` or `'rejected'`.
5. **PII Isolation**: User email addresses are stored exclusively in `/users_private/{uid}` and can only be read by the document owner or the sole Admin.
6. **Hourly Rate Integrity**: Every staff profile MUST store `hourlyRate` in `[16000, 17000, 18000, 20000]` (and `0` for admin). Staff cannot modify their own `hourlyRate` after registration; only the sole Admin can update a staff member's `hourlyRate` within `[16000, 17000, 18000, 20000]`.
7. **Shift Registration & Weekly Schedule Integrity**: Staff can only create/delete their own `shift_registrations` while `status == 'pending'`. Only the sole Admin can approve/schedule `shift_registrations` and create, modify, or delete `weekly_assignments`. All signed-in users can read the official `weekly_assignments` schedule for the club and list non-PII `users_public` profiles where `role == 'staff'` to select substitutes.
8. **Shift Swap Request Integrity**: Staff can only create `shift_swap_requests` for an existing `weekly_assignments/{assignmentId}` owned by `request.auth.uid`, targeting an existing active staff member (`substituteId != requesterId`) with `status == 'pending'`. Staff can only delete (cancel) their own `pending` swap requests. Only the sole Admin or a delegated schedule manager (`canManageSchedule == true`) can update `pending` swap requests to `'approved'` (atomically updating `weekly_assignments` via `existsAfter`) or `'rejected'`.
9. **Delegated Schedule Manager Isolation (`Quản lý phân ca, đổi ca làm`)**: Only the sole Admin can grant or revoke `canManageSchedule` on `/users_public/{uid}`. Staff with `canManageSchedule == true` can manage `weekly_assignments`, `shift_registrations`, and `shift_swap_requests`, while remaining strictly blocked from reading `users_private`, reading/reviewing other staff's `shift_records` (payroll), editing `hourlyRate`, deleting accounts, or granting permissions.

## 2. Dirty Dozen Attack Payloads (All MUST fail with PERMISSION_DENIED)
1. **Second Admin Creation**: Authenticated user B attempts to create `/admins/{uidB}` or `/system_state/admin_lock` after Admin A already registered.
2. **Role Escalation on Profile Create**: Staff user B tries to create `/users_public/{uidB}` with `{ role: "admin" }` without creating `/admins/{uidB}`.
3. **Role Escalation on Profile Update**: Staff user B tries to update `/users_public/{uidB}` changing `role` from `"staff"` to `"admin"`.
4. **Shadow Field Injection**: User injects `{ isSuperUser: true }` into `/users_public/{uid}` or `/shift_records/{id}`.
5. **Staff Deleting Own or Peer Profile**: Staff user B attempts `delete` on `/users_public/{uidB}` or `/users_public/{uidC}`.
6. **Admin Self-Deletion**: Admin A attempts `delete` on `/users_public/{uidA}` or `/admins/{uidA}`.
7. **PII Snooping**: Staff user B attempts `get` or `list` on `/users_private/{uidC}` or `/users_private`.
8. **Shift Self-Approval**: Staff user B creates `/shift_records/{id}` with `{ status: "approved" }` or updates their pending record to `{ status: "approved" }`.
9. **Identity Spoofing on Shift**: Staff user B creates `/shift_records/{id}` with `{ employeeId: uidC }`.
10. **Overtime Boundary Poisoning**: Staff user B submits `/shift_records/{id}` with `{ overtimeMinutes: 9999 }` or `{ shifts: ["a","b","c","d"] }`.
11. **Timestamp Forgery**: User submits `createdAt` in the past or future instead of `request.time`.
12. **ID Poisoning**: User attempts to write a document with a 500-character or special-character document ID (`../../etc`).
