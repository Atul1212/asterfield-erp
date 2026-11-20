# 15 · Library

Current delivery: **Specified**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns catalogue records, copies, holds, loans and library clearances. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [02 Institution masters](../02-institution-masters/README.md), [05 Student information system](../05-student-records/README.md)

No hard downstream build prerequisite. Event consumers are listed below.

## Workflow and state

Import catalogue and assign barcodes. Issue a copy to an eligible student, reserve when unavailable and close a loan on return. Fines go to Fees only via an explicit assessment.

**Lifecycle:** Copy Available → Reserved or On loan → Available, Lost or Retired. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Librarian manages circulation for branch; student reads own loans and requests holds; student services reads clearance only. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Catalogue
- circulation desk
- holds
- overdue
- clearance

## Service interface and module handoff

Commands and queries for initial design: issueCopy, placeHold, returnCopy, getLibraryClearance. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `library.loan.closed.v1` published through the outbox. Payload fields: `loanId`, `studentId`, `copyId`. Consumers: [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: None declared for this iteration. Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Concurrent issue of one copy creates one loan.
- Closed loan cannot be returned twice.
- Borrowing details excluded from other modules.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
