# 03 · Public website & content

Current delivery: **Local connected content workflow**. Programmes and events are seeded into the local SQLite content store. Staff with content permissions can save drafts, submit for review, approve, publish and archive. The public website reads only published records. Draft edits retain the previously published version until approval and publication. Enquiries accept only currently published programme IDs. Revisions and actor actions are recorded. The production owner service, campus scope, localized content, scheduled publication and integration with an authoritative academic programme catalogue remain to be built. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns public pages, menu items, course marketing copy, events, localized content and publish history. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [01 Identity & access](../01-identity-access/README.md), [02 Institution masters](../02-institution-masters/README.md)

No hard downstream build prerequisite. Event consumers are listed below.

## Workflow and state

Editor prepares a programme card and event; another account reviews the draft; a publisher pushes the approved version. The enquiry CTA calls Admissions with the selected published programme ID. A revision number prevents a stale edit or approval. The local workflow publishes immediately.

**Lifecycle:** Draft → In review → Published → Archived. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Visitor reads published content and submits own enquiry; editor edits draft; publisher approves within campus; internal and applicant data never enter the public payload. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Home
- programmes
- programme detail
- admissions
- campus life
- events
- contact
- editor queue

## Service interface and module handoff

Commands and queries for initial design: publishPage, listPublicPrograms, createEnquiry via 04. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `website.content.published.v1` published through the outbox. Payload fields: `contentId`, `locale`, `revision`. Consumers: [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: `academics.programme.published.v1` Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Draft content is invisible on public API.
- Programme selection prefills the form.
- An invalid or inactive offering cannot create an enquiry.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
