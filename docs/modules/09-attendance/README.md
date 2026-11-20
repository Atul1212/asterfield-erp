# 09 · Attendance

Current delivery: **Faculty demo marks one SQLite roster**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns attendance sessions, marks, locks and correction requests. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [07 Course registration](../07-course-registration/README.md), [08 Timetable & resources](../08-timetable/README.md)

Directly required by: [11 Examinations & results](../11-exams-results/README.md).

## Workflow and state

Faculty opens a scheduled session, sees attendance roster as of that date, enters marks and publishes. Out-of-window changes require a reason and approval.

**Lifecycle:** Open → Submitted → Locked → Corrected through separate request. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Faculty marks assigned sessions only; student reads own marks; department head approves corrections; exam cell reads permitted eligibility summaries. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Roster
- date picker
- entry
- lock and correction
- student summary

## Service interface and module handoff

Commands and queries for initial design: submitAttendance, requestCorrection, approveCorrection, getAttendanceSummary. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `attendance.submitted.v1` published through the outbox. Payload fields: `attendanceSessionId`, `offeringId`, `termId`. Consumers: [11 Examinations & results](../11-exams-results/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).
- `attendance.corrected.v1` published through the outbox. Payload fields: `attendanceSessionId`, `studentId`, `correctionId`. Consumers: [11 Examinations & results](../11-exams-results/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: `registration.roster.changed.v1`, `timetable.published.v1` Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Non-assigned faculty fails.
- Duplicate/student outside snapshot fails.
- Correction leaves original entry traceable.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
