# 07 · Course registration

Current delivery: **Specified**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns course offerings seats and registration records including waitlist position. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [05 Student information system](../05-student-records/README.md), [06 Academic structure](../06-academic-structure/README.md)

Directly required by: [08 Timetable & resources](../08-timetable/README.md), [09 Attendance](../09-attendance/README.md), [10 Learning & LMS](../10-learning-lms/README.md), [11 Examinations & results](../11-exams-results/README.md).

## Workflow and state

Student opens registration in the term window, picks required and elective courses, and receives the server eligibility result. Allocate a seat transactionally or join waitlist. Add/drop preserves history.

**Lifecycle:** Proposed → Registered, Waitlisted or Rejected → Dropped if allowed. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Student registers self; academic advisor approves exceptions with reason; registrar manages policy; faculty reads roster for assigned offering. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Term course picker
- prerequisites
- waitlist
- approvals
- roster

## Service interface and module handoff

Commands and queries for initial design: registerCourses, dropCourse, approveOverride, getRoster. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `registration.roster.changed.v1` published through the outbox. Payload fields: `offeringId`, `studentId`, `enrolmentId`, `registrationStatus`. Consumers: [08 Timetable & resources](../08-timetable/README.md), [09 Attendance](../09-attendance/README.md), [10 Learning & LMS](../10-learning-lms/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: None declared for this iteration. Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Reject duplicate, out-of-window, over-credit or prerequisite-failing requests.
- Concurrent access to last seat allocates one seat.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
