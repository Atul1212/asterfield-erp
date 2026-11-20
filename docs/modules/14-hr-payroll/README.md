# 14 · HR & payroll

Current delivery: **Specified**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns employee record, contracts, leave, pay runs and payslips. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [01 Identity & access](../01-identity-access/README.md), [02 Institution masters](../02-institution-masters/README.md)

No hard downstream build prerequisite. Event consumers are listed below.

## Workflow and state

Create employee and link identity membership. Approve leave and calculate payroll from a frozen pay period. Human approval releases payslip and sends posting request to Finance when enabled.

**Lifecycle:** Employee Active → On leave or Separated; pay run Draft → Calculated → Approved → Released. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

HR editor manages assignment; payroll is a separate privileged role; staff sees own payslip; heads approve leave for assigned staff. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Employee directory
- leave desk
- payroll preview
- release
- payslip

## Service interface and module handoff

Commands and queries for initial design: onboardEmployee, approveLeave, releasePayRun. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `hr.employee.changed.v1` published through the outbox. Payload fields: `employeeId`, `employmentStatus`. Consumers: [01 Identity & access](../01-identity-access/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).
- `hr.payroll.released.v1` published through the outbox. Payload fields: `payRunId`, `periodId`. Consumers: [13 Finance & accounting](../13-finance-accounting/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: None declared for this iteration. Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- No payroll numbers in domain events.
- Draft payslips remain hidden.
- Re-run uses locked inputs and one release per version.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
