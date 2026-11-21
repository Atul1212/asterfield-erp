# 05 · Student information system

Current delivery: **Local editable student profile and fee ledger**. The local Super Admin workspace now stores student profiles, invoice charge lines, manual payments and profile history in SQLite. The student screen shows assigned amounts, payment date and mode, remaining balance and linked record details. New charges and payments update the sample snapshot used by overview and module charts. See the [student and finance contract](student-finance-contract.md) for ownership and production gates. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns student profile, guardians, enrolment, programme history, alumni eligibility flags. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [01 Identity & access](../01-identity-access/README.md), [02 Institution masters](../02-institution-masters/README.md), [04 Admissions & CRM](../04-admissions-crm/README.md), [06 Academic structure](../06-academic-structure/README.md)

Directly required by: [07 Course registration](../07-course-registration/README.md), [12 Fees & scholarships](../12-fees-scholarships/README.md), [15 Library](../15-library/README.md), [16 Hostel & mess](../16-hostel-mess/README.md), [17 Transport](../17-transport/README.md), [19 Placements & internships](../19-placements/README.md), [20 Student services](../20-student-services/README.md), [23 Alumni & engagement](../23-alumni/README.md).

## Workflow and state

Create or match student from accepted offer, then activate enrolment against an intake and programme version. After authorised transfer, withdrawal or graduation preserve the previous enrolment timeline.

**Lifecycle:** Pending → Active → Leave, Withdrawn or Graduated. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Registrar creates or changes status; student reads own record and requests corrections; designated guardians receive consent-based visibility; staff sees minimum fields needed for assignment. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Directory
- enrolment form
- student profile
- guardian links
- history
- verification

## Service interface and module handoff

Commands and queries for initial design: enrolFromOffer, transferStudent, completeGraduation, findEnrolment. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `students.enrolled.v1` published through the outbox. Payload fields: `studentId`, `enrolmentId`, `offerId`, `programmeVersionId`. Consumers: [12 Fees & scholarships](../12-fees-scholarships/README.md), [21 Communication](../21-communications/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).
- `students.graduated.v1` published through the outbox. Payload fields: `studentId`, `enrolmentId`, `graduationDate`. Consumers: [23 Alumni & engagement](../23-alumni/README.md), [21 Communication](../21-communications/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: `admissions.offer.accepted.v1` Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Replaying an accepted offer creates one enrolment.
- Cross-tenant student lookup fails.
- Programme transfer leaves transcripts tied to original academic history.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
