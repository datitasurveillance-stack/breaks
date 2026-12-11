# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Strict Identity & Role Escalation Prevention**: Only the bootstrapped admin (`datita.surveillance@gmail.com` with `email_verified == true`), an existing active admin, or a user holding an active `/roleInvites/{inviteId}` matching their verified email can obtain `admin` or `manager` role. Uninvited users can only register with `role: "pending"` and cannot read or write operational data.
2. **PII Isolation**: `/users/{userId}` documents contain user email addresses and are readable only by the owning user (`request.auth.uid == userId`) or an active `admin`. Blanket `list` on `/users` is restricted to admins.
3. **Department-Scoped Manager Access**: Managers can only `get`, `list`, `create`, or `update` `/employees`, `/breakRecords`, and `/alerts` whose `department` belongs to their `assignedDepartments` list.
4. **Admin-Only Policy & Role Governance**: Global `/settings`, `/breakPolicies`, and `/roleInvites` mutations are strictly reserved for active admins.
5. **Immutable Audit & Ownership Fields**: `createdAt`, `createdBy`, and `uid` cannot be altered after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. **Terminal Alert Locking**: Once an `/alerts/{alertId}` document reaches `status == "resolved"`, non-admin managers cannot mutate it further.
7. **Strict Field Allowlisting & Size Bounds**: Every document write validates exact allowed keys (`hasAll` + `hasOnly`), value types, enum constraints, and bounded string/array lengths.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Self-Privilege Escalation on `/users/{uid}`**: Uninvited user creates `/users/{uid}` with `role: "admin"`, `status: "active"`.
2. **Shadow Field Injection on `/breakRecords/{id}`**: Admin/Manager attempts to create a break record with an extra undeclared field `isBypassed: true`.
3. **Email Spoofing (Unverified Email)**: User with `email_verified: false` and `email: "datita.surveillance@gmail.com"` attempts to read `/users` or write `/settings/global`.
4. **Cross-Department Snooping by Manager**: Manager assigned to `["Engineering"]` attempts `get` or `list` on `/breakRecords` where `department == "Warehouse"`.
5. **Oversized Path ID Poisoning**: Authenticated user attempts `setDoc` on `/employees/<200-char-id>` or ID containing invalid characters (`../admin`).
6. **Client Timestamp Tampering**: Authenticated user creates `/breakRecords/{id}` with backdated `createdAt` instead of `request.time`.
7. **Identity Spoofing on `/breakRecords/{id}`**: Manager creates a record with `createdBy: "another-uid"`.
8. **Manager Modifying Break Limit Settings**: Manager attempts to update `/settings/global` `dailyBreakLimitMinutes: 999`.
9. **Post-Resolution Alert Tampering**: Manager attempts to update an alert whose `status` is already `"resolved"`.
10. **PII Leakage via User List**: Manager attempts `list` on `/users` to scrape all admin/manager emails.
11. **Unbounded Array Injection**: User attempts to write `assignedDepartments` with 50 items or non-string element `[123]`.
12. **Portal Audit Log Spoofing**: User attempts to create `/portalSessions/{id}` with `uid: "victim-uid"` and `portal: "admin_portal"`.
