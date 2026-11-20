# 21 · Communication

Current delivery: **Sample announcements only**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns message templates, opt-in preferences, notices and delivery attempts. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [01 Identity & access](../01-identity-access/README.md), [02 Institution masters](../02-institution-masters/README.md)

No hard downstream build prerequisite. Event consumers are listed below.

## Workflow and state

Business event or authorised notice schedules delivery. Resolve current audience and channel policy, enqueue and retry with deduplication. Track failures without blocking the business transaction.

**Lifecycle:** Draft → Scheduled → Queued → Sent or Failed; notification may be Suppressed. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Communications editor drafts; approved publisher sends to authorised audience; user changes own optional preferences; worker service sees relevant delivery data. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Compose
- audience preview
- templates
- inbox
- delivery log

## Service interface and module handoff

Commands and queries for initial design: publishNotice, enqueueMessage, setPreference. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `comms.notice.published.v1` published through the outbox. Payload fields: `noticeId`, `audienceRef`, `publishedAt`. Consumers: [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: `access.membership.changed.v1`, `admissions.offer.accepted.v1`, `students.enrolled.v1`, `students.graduated.v1`, `timetable.published.v1`, `learning.assignment.published.v1`, `exams.results.published.v1`, `fees.payment.allocated.v1`, `fees.invoice.issued.v1`, `hostel.allotment.changed.v1`, `transport.pass.changed.v1`, `placements.offer.recorded.v1`, `services.certificate.issued.v1`, `reporting.export.ready.v1` Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Retries do not re-send a completed delivery.
- Preference suppression is recorded.
- No raw applicant message, marks or grades in unnecessary channels.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
