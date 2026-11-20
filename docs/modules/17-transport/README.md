# 17 · Transport

Current delivery: **Specified**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns routes, ordered stops, schedules, vehicles, seats and transport passes. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [02 Institution masters](../02-institution-masters/README.md), [05 Student information system](../05-student-records/README.md)

No hard downstream build prerequisite. Event consumers are listed below.

## Workflow and state

Transport manager publishes route, student selects stop, system reserves seat and activates pass once prerequisites are met. Stop/route changes notify pass holders.

**Lifecycle:** Requested → Reserved → Active → Expired or Cancelled. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Manager configures routes and access; student sees own pass; driver sees minimal boarding list only for assigned trip. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Routes
- stops
- seat assignment
- pass
- vehicle schedule

## Service interface and module handoff

Commands and queries for initial design: publishRoute, requestPass, activatePass, cancelPass. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `transport.pass.changed.v1` published through the outbox. Payload fields: `passId`, `studentId`, `routeId`, `status`. Consumers: [21 Communication](../21-communications/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: None declared for this iteration. Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Vehicle capacity blocks oversubscription.
- Changing stop preserves valid mapping.
- Driver cannot query unrelated passenger records.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
