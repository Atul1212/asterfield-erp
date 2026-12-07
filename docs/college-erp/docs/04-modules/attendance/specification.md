# Attendance

| Field | Value |
| --- | --- |
| Document ID | DOC-REQ-ATD |
| Version | 0.1.0 |
| Status | Draft for approval |
| Date | 7 December 2026 |
| Proposed business owner | Academic attendance office and assigned faculty |
| Proposed delivery slice | B |

## Scope and source

Student instructional attendance, session history, corrections and approved eligibility summaries.

Phase 1 basis is DOM-002, DOM-004. See the [source register and decision log](../../README.md). Pilot policy decisions are P04, P05.

## Functional requirements

| ID | Required behaviour |
| --- | --- |
| FR-ATD-01 | Open a session from the published offering, date, timetable and applicable roster. Validate cancellation, makeup or authorized substitute. Prevent a duplicate mark set for the same session and student. |
| FR-ATD-02 | Capture allowed marks for an assigned class, including missing or excused where configured. Distinguish scheduled, cancelled and conducted sessions and show submission completeness. |
| FR-ATD-03 | Allow corrections through authorized request and review, with prior mark, proposed mark, reason, owner and optional evidence. Reject stale changes without overwriting later corrections. |
| FR-ATD-04 | Calculate student attendance summaries using approved course, component, denominator and cutoff rules. Publish a reproducible snapshot to EXM with exceptions and as-of time. |
| FR-ATD-05 | Support a simulated capture input as supplemental evidence, with unmatched and repeated items queued for resolution. A validated class session mark is the official attendance event. |

## Workflow

Obtain date-effective roster → open or cancel session → record marks → submit and confirm completeness → process corrections → publish summary → supply eligibility evidence and scoped views.

For cross-office inputs, acknowledgement, retry, correction and the owning record, see [Tier 1 workflows](../../03-design/DOC-WF-001-tier-1-workflows.md). Apply the shared permission and operational controls linked in the [Phase 2 index](../../README.md).

## Roles and permissions

Assigned faculty or approved substitute records their sessions. Attendance Reviewer decides corrections within scope. EXM receives approved summaries. Students and authorized supporters receive permitted published views.

Use the [permission matrix](../../03-design/DOC-RBAC-001-tier-1-permissions.md) for the applicable role scope, action restrictions and negative tests.

## Acceptance criteria

| ID | Requirement | Given | When | Then |
| --- | --- | --- | --- | --- |
| AC-ATD-01 | FR-ATD-01 | a class has an approved substitute and archived original section roster | the substitute opens today's session | only the assigned session and date-effective roster are available. |
| AC-ATD-02 | FR-ATD-02 | one student remains unmarked when the teacher submits | the office reviews the session | the unmarked value is visible as missing and is handled by the approved completion rule. |
| AC-ATD-03 | FR-ATD-03 | two reviewers work from the same mark version | the second submits after the first changes it | the earlier accepted result is retained and the second reviewer must inspect the new version. |
| AC-ATD-04 | FR-ATD-04 | a cancelled class is excluded by policy and an approved makeup adds a session | the office publishes eligibility evidence | the denominator and exception list match the policy and remain reproducible. |
| AC-ATD-05 | FR-ATD-05 | a simulated capture is repeated for a student outside the assigned roster | it is processed twice | the exception is visible and official attendance does not change automatically. |

## Scope boundaries and unresolved items

Staff work attendance and employment entitlements belong to HR and Payroll Tier 2.

Verify policy decisions P04, P05 against the institutional evidence before requirements sign-off where applicable.

## Change history

| Version | Date | Change | Approval |
| --- | --- | --- | --- |
| 0.1.0 | 7 December 2026 | Initial Tier 1 module specification | Pending |
