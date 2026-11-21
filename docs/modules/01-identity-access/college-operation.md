# College identity and access operating flow

## Who creates an account

The Super Admin is the initial authority. An applicant may submit a request, but that request does not grant access. A registrar or delegated identity administrator can be introduced later through an institution-scoped grant. Student accounts should be provisioned only after Admissions confirms enrolment in Module 04 and Student Records creates a stable student ID in Module 05. Faculty and staff accounts should follow an active HR record in Module 14. A student, employee, and login identity are separate records linked by immutable internal IDs. Display names, emails, and login IDs can change.

## Account lifecycle

```mermaid
flowchart LR
  A[Request or HR/admissions event] --> B[Verify identity and college relationship]
  B --> C[Choose campus and data scope]
  C --> D[Assign one or more roles]
  D --> E[Approve and activate]
  E --> F[Sign in and complete MFA]
  F --> G[Use permitted modules]
  G --> H[Role or scope change]
  H --> G
  G --> I[Suspend or expire]
  I --> J[Revoke sessions and record audit event]
```

Every access decision must check the account status, institution and campus membership, assigned role, action, and relationship to the requested record. A menu item does not authorize an API request. Suspensions take effect for existing sessions. Privileged role grants, grade publication, refunds, and large exports require a different approver from the initiator and an audit reason.

## Permission model

Create roles from named capabilities. A person can hold several roles. Grants are scoped to institution, campus, department, course section, queue, or owned record as appropriate. A role grants the union of its capabilities within its scope. An explicit denial or inactive membership takes precedence. Avoid relying on job titles alone, since a lecturer may also coordinate admissions or act as a department head.

| Actor | Typical scope | Typical actions |
|---|---|---|
| Super Admin | Institution | Configure identity, roles, masters and oversight. Protected recovery account. |
| Registrar | Campus and intake | Review admissions and approve enrolment. |
| Faculty | Assigned course sections | Read roster, mark attendance, enter assessed work. |
| Student | Own student ID | Read timetable, attendance, fees and published results. |
| Finance operator | Assigned finance unit | Prepare bills and receipts. |
| Finance approver | Assigned finance unit | Approve controlled adjustments and refunds created by another person. |
| Service desk | Assigned queue | Resolve requests without seeing unrelated academic or finance records. |
| Auditor | Approved campus and period | Read audit and approved reports, with exports logged. |

The role list is an example, not a fixed enum. New roles can be created without schema changes. Permission checks for list, detail, aggregate, export and mutation endpoints must apply the same scope rules.

## Login ID and credential flow

AD, STU, FACT and EMP series generate readable login IDs. A series change affects future allocations. Existing IDs can be renamed only by an authorized administrator, and previously issued IDs stay reserved. The internal account ID stays stable and linked student or HR records retain their own IDs. Show a new temporary password once, require a password change, and expire the temporary credential after 24 hours. The local OTP 112233 is for local verification. Production sign-in uses the configured OIDC provider and MFA.

## Module handoffs

| Source or consumer | Identity link or event |
|---|---|
| Module 02 Institution masters | Defines institution, campus and department scope references. |
| Module 04 Admissions | Confirmed enrolment requests student account provisioning. |
| Module 05 Student Records | Owns student ID and relationship to the account. |
| Modules 06–11 Academics | Resolve faculty assignments and student ownership before reads or writes. |
| Modules 12–13 Finance | Resolve student account ownership, finance duties and dual approval. |
| Module 14 HR | Hire, transfer and exit events request staff access changes. |
| Modules 15–20 Campus services | Use assigned queue, resource or student relationship. |
| Modules 21–23 Communication and reporting | Respect audience scope and log sensitive exports. |

The current local module workspaces contain linked demo records. Their authoritative business APIs and per-record scopes are delivered with each module. Production identity currently establishes OIDC sessions and campus memberships. Delegated role administration, invitation redemption, MFA policy and scope checks for each business API remain implementation work.

## Recovery and verification

Keep at least one protected Super Admin account. Never let a user grant themselves a privileged role or approve their own grant. An administrator verifies a reset request through the college's approved channel before issuing temporary credentials. Log creation, activation, role change, login ID change, reset, suspension and exports with actor, target, time and reason.

Verify a happy path and denial path for every grant. Test revoked sessions, wrong campus, inactive relationship, replayed invitation, expired credential and simultaneous allocation of IDs. Reconcile audit records and downstream access after a role or status change.
