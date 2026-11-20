# 08 · Timetable & resources

Current delivery: **Specified**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns room inventory and capacity, time slots, room bookings, timetable releases. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [02 Institution masters](../02-institution-masters/README.md), [06 Academic structure](../06-academic-structure/README.md), [07 Course registration](../07-course-registration/README.md)

Directly required by: [09 Attendance](../09-attendance/README.md).

## Workflow and state

Scheduler builds slots by offering and checks faculty, cohort and room collisions before publishing. Reschedule through a versioned release. Attendees and faculty see changes.

**Lifecycle:** Draft → Conflict checked → Published → Replaced. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Timetable coordinator edits campus schedule; department approver approves assigned department; student and staff read own timetable. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Weekly calendar
- room allocation
- conflicts
- draft and publish view

## Service interface and module handoff

Commands and queries for initial design: allocateRoom, publishTimetable, listClassSessions. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `timetable.published.v1` published through the outbox. Payload fields: `timetableVersionId`, `campusId`, `termId`. Consumers: [09 Attendance](../09-attendance/README.md), [21 Communication](../21-communications/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: `registration.roster.changed.v1` Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Overlapping faculty/room blocks and overcapacity fail.
- Exception calendar tests timezone and non-teaching days.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
