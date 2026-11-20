# 06 · Academic structure

Current delivery: **Specified**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns programmes, programme versions, courses, curriculum rules, cohorts and terms. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [01 Identity & access](../01-identity-access/README.md), [02 Institution masters](../02-institution-masters/README.md)

Directly required by: [04 Admissions & CRM](../04-admissions-crm/README.md), [05 Student information system](../05-student-records/README.md), [07 Course registration](../07-course-registration/README.md), [08 Timetable & resources](../08-timetable/README.md), [11 Examinations & results](../11-exams-results/README.md), [19 Placements & internships](../19-placements/README.md).

## Workflow and state

An academic lead drafts a curriculum, adds courses and credits, then publishes an effective version. Admissions picks a published version. Changes produce a new version for a new cohort.

**Lifecycle:** Draft → Approved → Published → Superseded. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Faculty proposes edits; academic controller approves; students read published curriculum linked to their own enrolment; admissions may read published versions. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Programme catalog
- curriculum builder
- course editor
- term and cohort setup

## Service interface and module handoff

Commands and queries for initial design: publishProgrammeVersion, listPublishedIntakes, getCurriculum. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `academics.programme.published.v1` published through the outbox. Payload fields: `programmeId`, `programmeVersionId`, `effectiveFrom`. Consumers: [03 Public website & content](../03-public-website/README.md), [04 Admissions & CRM](../04-admissions-crm/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: `institution.academic-year.activated.v1` Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Published rules cannot mutate in place.
- Invalid credits/prerequisite cycles fail.
- Existing cohort always resolves its original version.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
