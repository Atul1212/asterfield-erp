# 02 · Institution masters

Current delivery: **Local editable workspace and production specification**. The Super Admin can create and update campuses, departments and academic years in SQLite. Department and academic year records can link to a campus. Changes retain before/after history and actor. Active academic years cannot overlap within the same campus, or with an institution-wide year. Archiving a campus with active children is rejected. The production owner service, delegated campus access and cross-module business references remain to be built. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns institutions, campuses, departments, academic years and reference dictionaries. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [01 Identity & access](../01-identity-access/README.md)

Directly required by: [03 Public website & content](../03-public-website/README.md), [04 Admissions & CRM](../04-admissions-crm/README.md), [05 Student information system](../05-student-records/README.md), [06 Academic structure](../06-academic-structure/README.md), [08 Timetable & resources](../08-timetable/README.md), [12 Fees & scholarships](../12-fees-scholarships/README.md), [13 Finance & accounting](../13-finance-accounting/README.md), [14 HR & payroll](../14-hr-payroll/README.md), [15 Library](../15-library/README.md), [16 Hostel & mess](../16-hostel-mess/README.md), [17 Transport](../17-transport/README.md), [18 Procurement & assets](../18-procurement-assets/README.md), [21 Communication](../21-communications/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

## Workflow and state

Registrar creates the institution hierarchy; activates a non-overlapping academic year; downstream records use stable scoped IDs. Retire catalogs with reference checks. The local screen allows campus and department codes/names to be updated, and academic years can be institution-wide or campus-specific. Existing records keep their numeric IDs across changes.

**Lifecycle:** Draft → Active → Retired. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Institution admin configures own tenant; campus registrar edits own campus; faculty reads active masters; global administration uses separate privileged access. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Campus tree
- departments
- academic calendar
- inactive reference history

## Service interface and module handoff

Commands and queries for initial design: publishAcademicYear, getCampusContext, retireDepartment. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `institution.academic-year.activated.v1` published through the outbox. Payload fields: `academicYearId`, `campusId`. Consumers: [06 Academic structure](../06-academic-structure/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: None declared for this iteration. Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Duplicate code within campus fails.
- An in-use campus cannot be hard deleted.
- Old-year records still resolve the version they used.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
