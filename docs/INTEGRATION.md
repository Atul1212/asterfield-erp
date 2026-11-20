# API and event contracts

[Machine-readable module catalog](module-catalog.json) · [Retained event catalog](event-catalog.json).

## Current demo HTTP contract

| Endpoint | Permission | Result |
|---|---|---|
| GET /api/session | Local visitor | Current role if a valid demo session exists |
| POST /api/session, DELETE /api/session | Local visitor | Start or end the selected demo role session |
| POST /api/enquiries | Local visitor | Validate name, email, programme ID and consent. Return reference and status |
| GET /api/enquiries | Admin | Queue ordered newest first |
| GET /api/enquiries/{id} | Admin | Persistent transition history |
| PATCH /api/enquiries/{id} | Admin | Required status and expected prior state, conflict returns 409 |
| GET /api/enquiries/stream | Admin | Server-Sent Events invalidation signal without payload data |
| GET /api/attendance?date=YYYY-MM-DD | Faculty | Stored marks for the fixed demo roster and date |
| PUT /api/attendance | Faculty | Replace marks for the fixed demo roster and date in one transaction |

The demo uses sample records and server-side role checks. The production route versions, audit mechanics and tenancy below are planned.

## Production contracts

- REST requests carry a correlation ID. Server derives principal and organization context. List endpoints specify stable cursor ordering and allowed filters. Mutating requests use idempotency keys when retries are possible and entity version or ETag for stale edits.
- Define v1 validation and machine-readable error codes, including validation, scope, conflict and retryable errors. Document whether an unknown or restricted record returns 404. No internal SQL, secrets or stack traces in the browser.
- Put synchronous policy decisions behind the owner module’s application interface. Example: the eligibility service asks Registration for roster state, Attendance for an approved summary and Fees for a coarse clearance state. Use source versions and policy versions in the resulting snapshot.
- For asynchronous handoff, persist a domain event and the domain change in one database transaction. The worker uses leases and bounded retries. Delivery is at least once; use an inbox receipt or unique merge key scoped to consumer and event ID. Document backlog lag and a dead-letter retriage workflow.
- The JSON event catalog lists business fields and consumers. A production envelope adds eventId, name, version, tenantId, campusId when applicable, occurredAt, correlationId, actor reference and the business payload. IDs are opaque. Publish only the minimum required fields. Never send passwords, raw files, report exports, messages, student names, grades or payment credentials inside the envelope.
- Each subscriber validates the version and scope. Use additive optional fields for a compatible change or a new version and migration window for a breaking change. Replay historical events in controlled order and build read models with a checkpoint per stream. An optional consumer failure does not roll back the originating transaction.

## Example handoffs

1. Module 04 commits accepted offer plus `admissions.offer.accepted.v1`. Module 05 checks membership/tenant and creates a single enrolment keyed by offerId. Its enrolment event carries its own stable student and enrolment IDs.
2. Module 12 consumes `students.enrolled.v1`, selects the approved price version and creates one invoice. Payment callback verification matches provider reference, currency and amount before allocation. Accounting consumes the allocation event with a uniqueness key on sourceEventId.
3. Module 09 records marks against a dated roster snapshot. Module 11 freezes eligibility using attendance, registration, fee summaries and policy versions. Later corrections flag the cycle for a reviewed refresh. Already published results change only through versioned amendment.
