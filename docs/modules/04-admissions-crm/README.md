# 04 · Admissions & CRM

Current delivery: **Enquiry and review demo built**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns enquiries, applicants, applications, review notes, offers, intake decision history. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [01 Identity & access](../01-identity-access/README.md), [02 Institution masters](../02-institution-masters/README.md), [06 Academic structure](../06-academic-structure/README.md)

Directly required by: [05 Student information system](../05-student-records/README.md).

## Workflow and state

Enquiry enters campus queue. Staff contacts applicant, creates an application and verifies documents. Decision approver issues an offer. On verified offer acceptance, orchestration asks Student Records to enrol the applicant.

**Lifecycle:** Enquiry: New → Reviewing → Contacted → Closed. Application: Draft → Submitted → Verified → Offered → Accepted, Rejected or Withdrawn. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Applicant reads own applications; admissions officer handles assigned campus/intake; reviewer sees only required documents; approver issues offers; anonymous user can create enquiry only. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Enquiry inbox
- application form
- verification
- offer approvals
- intake seat tracker

## Service interface and module handoff

Commands and queries for initial design: createEnquiry, reviewApplication, issueOffer, acceptOffer. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `admissions.offer.accepted.v1` published through the outbox. Payload fields: `offerId`, `applicationId`, `personRef`, `programmeVersionId`, `intakeId`. Consumers: [05 Student information system](../05-student-records/README.md), [21 Communication](../21-communications/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: `academics.programme.published.v1` Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Duplicate submission and concurrent last-seat reservations produce one valid outcome.
- Rejection is reasoned.
- Backdated or stale transitions fail.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
