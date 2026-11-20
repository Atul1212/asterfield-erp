# 22 · Reporting & accreditation

Current delivery: **Specified**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns read models, metric definitions, export jobs and evidence records. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [02 Institution masters](../02-institution-masters/README.md)

No hard downstream build prerequisite. Event consumers are listed below.

## Workflow and state

Project authoritative events into permission-aware aggregates. Analyst saves a metric definition; reviewer validates lineage and exports a versioned report with freshness and date range.

**Lifecycle:** Projection Pending → Current or Lagging; export Queued → Generated or Failed. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Analyst reads authorised campus aggregate; sensitive drill-down needs additional permission; compliance reviewer signs evidence; exports logged and expire. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Dashboards
- metric definitions and lineage
- report exports
- evidence register

## Service interface and module handoff

Commands and queries for initial design: refreshProjection, requestExport, verifyEvidence. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `reporting.export.ready.v1` published through the outbox. Payload fields: `exportId`, `reportType`, `expiresAt`. Consumers: [21 Communication](../21-communications/README.md).

Consumed events: `access.membership.changed.v1`, `institution.academic-year.activated.v1`, `website.content.published.v1`, `admissions.offer.accepted.v1`, `students.enrolled.v1`, `students.graduated.v1`, `academics.programme.published.v1`, `registration.roster.changed.v1`, `timetable.published.v1`, `attendance.submitted.v1`, `attendance.corrected.v1`, `exams.results.published.v1`, `fees.payment.allocated.v1`, `fees.invoice.issued.v1`, `finance.journal.posted.v1`, `hr.employee.changed.v1`, `hr.payroll.released.v1`, `library.loan.closed.v1`, `hostel.allotment.changed.v1`, `transport.pass.changed.v1`, `procurement.goods.received.v1`, `placements.offer.recorded.v1`, `services.certificate.issued.v1`, `comms.notice.published.v1`, `alumni.membership.activated.v1` Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Export reconciles totals for same date range.
- Stale projection is labeled.
- Aborted delivery does not expose another campus’s export.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
