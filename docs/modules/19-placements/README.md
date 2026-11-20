# 19 · Placements & internships

Current delivery: **Specified**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns employers, drives, eligibility criteria, applications and offers. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [05 Student information system](../05-student-records/README.md), [06 Academic structure](../06-academic-structure/README.md)

No hard downstream build prerequisite. Event consumers are listed below.

## Workflow and state

Verified employer/placement officer creates drive; publish eligibility snapshot. Eligible students apply with consent. Record interview and offer decisions.

**Lifecycle:** Draft → Published → Applications closed → Selection → Closed. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Placement officer manages institution drive; student accesses own submission; employer sees consented applicants for assigned drive only. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Drive board
- eligibility
- candidate shortlist
- interviews
- offer history

## Service interface and module handoff

Commands and queries for initial design: publishDrive, applyForDrive, submitPlacementOutcome. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `placements.offer.recorded.v1` published through the outbox. Payload fields: `placementOfferId`, `studentId`, `driveId`. Consumers: [21 Communication](../21-communications/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: None declared for this iteration. Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Ineligible application blocked with reason.
- Employer cannot enumerate unseen candidates.
- Withdrawal revokes future employer access.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
