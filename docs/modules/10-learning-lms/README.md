# 10 · Learning & LMS

Current delivery: **Specified**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns course materials, assignments, submissions and external LMS mapping. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [01 Identity & access](../01-identity-access/README.md), [07 Course registration](../07-course-registration/README.md)

No hard downstream build prerequisite. Event consumers are listed below.

## Workflow and state

Faculty publishes work to their offering; active roster gets access; student uploads and gets a receipt before deadline. Maintain a retryable roster sync if an external LMS is connected.

**Lifecycle:** Assignment Draft → Published → Closed; submission Draft → Submitted → Graded. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Assigned faculty authors and grades; student submits own work; teaching assistant receives explicit scoped actions; attachment access follows course membership. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Course feed
- assignment editor
- upload
- grading queue
- LMS sync log

## Service interface and module handoff

Commands and queries for initial design: publishAssignment, submitWork, pushRosterToLms. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `learning.assignment.published.v1` published through the outbox. Payload fields: `assignmentId`, `offeringId`, `dueAt`. Consumers: [21 Communication](../21-communications/README.md).

Consumed events: `registration.roster.changed.v1` Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Revoke access after removal per policy.
- Enforce upload validation and cutoff.
- Repeated roster sync produces no duplicate member.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
