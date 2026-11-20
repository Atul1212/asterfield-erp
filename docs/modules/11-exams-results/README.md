# 11 · Examinations & results

Current delivery: **Specified**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns exam cycles, candidates, paper schedules, marks, moderation and results revisions. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [06 Academic structure](../06-academic-structure/README.md), [07 Course registration](../07-course-registration/README.md), [09 Attendance](../09-attendance/README.md), [12 Fees & scholarships](../12-fees-scholarships/README.md)

No hard downstream build prerequisite. Event consumers are listed below.

## Workflow and state

Start an exam cycle; resolve versioned registration, attendance and fee rules; freeze eligibility; generate hall tickets; enter marks; moderate and publish results. Corrections publish a new revision.

**Lifecycle:** Planned → Eligibility frozen → Scheduled → Grading → Moderated → Published. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Exam cell manages cycles; assigned evaluator enters marks; moderator cannot approve own marks; student sees only own published result; staff-side export is audited. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Cycles
- eligibility exceptions
- seating
- marks
- moderation
- published transcript

## Service interface and module handoff

Commands and queries for initial design: freezeEligibility, submitMarks, moderateMarks, publishResults. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `exams.results.published.v1` published through the outbox. Payload fields: `examCycleId`, `resultsVersionId`, `termId`. Consumers: [21 Communication](../21-communications/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: `attendance.submitted.v1`, `attendance.corrected.v1` Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Eligibility snapshots survive rule changes.
- Missing or out-of-range marks block publish.
- Draft results never appear on student portal.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
