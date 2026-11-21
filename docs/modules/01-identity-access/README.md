# 01 · Identity & access

The local Super Admin workspace has passed the [local acceptance checks](local-verification.md). The [college operating flow](college-operation.md) explains provisioning, dynamic roles, approvals and module handoffs. A separate OIDC and PostgreSQL production foundation awaits staging sign-off. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns identities, institution memberships, scoped grants, session references and access audit. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: None. This is the first production build.

Directly required by: [02 Institution masters](../02-institution-masters/README.md), [03 Public website & content](../03-public-website/README.md), [04 Admissions & CRM](../04-admissions-crm/README.md), [05 Student information system](../05-student-records/README.md), [06 Academic structure](../06-academic-structure/README.md), [10 Learning & LMS](../10-learning-lms/README.md), [14 HR & payroll](../14-hr-payroll/README.md), [20 Student services](../20-student-services/README.md), [21 Communication](../21-communications/README.md), [23 Alumni & engagement](../23-alumni/README.md).

## Workflow and state

The registrar invites a staff member; they redeem an invite, pass SSO/MFA, and receive Faculty scoped to their campus and assigned sections. Suspending the membership revokes active access.

**Lifecycle:** Invited → Active → Suspended or Expired. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Staff admin invites within institution; security admin grants privileged roles via second approval; faculty/student can view own identity; service identities have explicit scopes. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Invitations
- members
- roles
- scope inspector
- session history

## Service interface and module handoff

Commands and queries for initial design: inviteMember, grantRole, revokeMembership, resolvePrincipal. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `access.membership.changed.v1` published through the outbox. Payload fields: `membershipId`, `principalId`, `scopeVersion`. Consumers: [21 Communication](../21-communications/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: `hr.employee.changed.v1` Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Expired invites fail.
- Cross-campus role grants and self-approval fail.
- Suspended sessions cannot make API requests.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
