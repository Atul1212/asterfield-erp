# 16 · Hostel & mess

Current delivery: **Specified**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns residence buildings, rooms, beds, occupancy, allotments and meal plans. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [02 Institution masters](../02-institution-masters/README.md), [05 Student information system](../05-student-records/README.md)

No hard downstream build prerequisite. Event consumers are listed below.

## Workflow and state

Student requests housing; warden checks eligibility and availability, assigns a bed for a range and confirms check-in. Checkout frees bed and updates clearance; Fees owns charge collection.

**Lifecycle:** Requested → Waitlisted or Allocated → Checked in → Checked out. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Student applies or reads own allotment; warden controls assigned buildings; fees staff sees charge/clearance references only. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Housing requests
- bed grid
- check-in
- transfers
- occupancy and mess plan

## Service interface and module handoff

Commands and queries for initial design: allocateBed, checkIn, transferBed, closeAllotment. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `hostel.allotment.changed.v1` published through the outbox. Payload fields: `allotmentId`, `studentId`, `status`. Consumers: [21 Communication](../21-communications/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: None declared for this iteration. Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- No overlapping bed assignments.
- Transfer releases/assigns together.
- Student cannot see roommates’ private information.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
