# Academics

| Field | Value |
| --- | --- |
| Document ID | DOC-REQ-ACA |
| Version | 0.1.0 |
| Status | Draft for approval |
| Date | 7 December 2026 |
| Proposed business owner | Academic office and designated academic authority |
| Proposed delivery slice | B |

## Scope and source

Academic offerings, curriculum, course registration, schedule and authoritative class rosters.

Phase 1 basis is DOM-001, DOM-002. See the [source register and decision log](../../README.md). Pilot policy decisions are P01, P02, P04.

## Functional requirements

| ID | Required behaviour |
| --- | --- |
| FR-ACA-01 | Approve programme and curriculum versions with effective cohorts, term or annual structure, courses, types, credits, prerequisites and eligible elective groups. |
| FR-ACA-02 | Open term offerings by department and location with capacity, section, delivery components and approved registration windows. |
| FR-ACA-03 | Create timetable periods with linked offering, group, teacher, room and time. Check conflicts across affected groups and resources. Track approved substitutions and reschedules. |
| FR-ACA-04 | Register or waitlist students and process adds, drops, transfers and authorized overrides. Preserve effective dates and roster revisions for downstream consumers. |
| FR-ACA-05 | Publish approved schedules and rosters for attendance, examinations, faculty and portals. Restrict updates to authorized academic staff and report downstream exceptions. |

## Workflow

Approve curriculum and term → build offerings → approve faculty and rooms → publish timetable → process registrations and exceptions → publish roster revisions to attendance, examinations and portals.

For cross-office inputs, acknowledgement, retry, correction and the owning record, see [Tier 1 workflows](../../03-design/DOC-WF-001-tier-1-workflows.md). Apply the shared permission and operational controls linked in the [Phase 2 index](../../README.md).

## Roles and permissions

Academic Planner drafts offerings, timetable and roster changes. Academic Approver publishes within scope. HOD proposes department changes. Assigned faculty reads their approved timetable and roster.

Use the [permission matrix](../../03-design/DOC-RBAC-001-tier-1-permissions.md) for the applicable role scope, action restrictions and negative tests.

## Acceptance criteria

| ID | Requirement | Given | When | Then |
| --- | --- | --- | --- | --- |
| AC-ACA-01 | FR-ACA-01 | two cohorts use different curriculum versions | a registration is evaluated for each | each uses its own applicable rules and historical offerings remain intact. |
| AC-ACA-02 | FR-ACA-02 | an elective is full and a prerequisite is missing | the student attempts to add the course | the request follows the approved capacity and prerequisite rules and records the failure reasons. |
| AC-ACA-03 | FR-ACA-03 | a room and teacher are assigned to an overlapping class | a planner submits another period | conflicts appear before publication and the existing timetable stays active. |
| AC-ACA-04 | FR-ACA-04 | a student transfers sections after one session | academic staff publish the change | past attendance keeps its original roster and later sessions receive the new section. |
| AC-ACA-05 | FR-ACA-05 | a roster update is rejected downstream | the operator retries after fixing the reason | the latest revision is linked once and the earlier applied revision stays auditable. |

## Scope boundaries and unresolved items

Teaching qualifications and assignments use FAC. Authority for grades and award acceptance stays with EXM and SIS respectively.

Verify policy decisions P01, P02, P04 against the institutional evidence before requirements sign-off where applicable.

## Change history

| Version | Date | Change | Approval |
| --- | --- | --- | --- |
| 0.1.0 | 7 December 2026 | Initial Tier 1 module specification | Pending |
