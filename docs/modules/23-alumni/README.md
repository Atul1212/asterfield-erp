# 23 · Alumni & engagement

Current delivery: **Specified**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns alumni membership, directory consent, events and mentoring matches. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [01 Identity & access](../01-identity-access/README.md), [05 Student information system](../05-student-records/README.md)

No hard downstream build prerequisite. Event consumers are listed below.

## Workflow and state

Student graduation creates an invitation. Alumni chooses consent and directory fields, joins event or volunteers for mentoring. Opt-out hides profile and blocks future optional outreach.

**Lifecycle:** Invited → Active → Opted out or Archived. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Alumni edits own profile/visibility; coordinator manages own institution events; donor/payment work uses authorised provider integration if enabled. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Alumni directory
- profile and consent
- events
- mentoring
- engagement reports

## Service interface and module handoff

Commands and queries for initial design: inviteGraduate, publishAlumniProfile, matchMentorship. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `alumni.membership.activated.v1` published through the outbox. Payload fields: `alumniId`, `studentId`, `visibility`. Consumers: [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: `students.graduated.v1` Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Duplicate graduation event does not create duplicate member.
- Visibility changes remove public lookup.
- Consent remains auditable.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
