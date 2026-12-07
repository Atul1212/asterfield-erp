# Academic Faculty Management

| Field | Value |
| --- | --- |
| Document ID | DOC-REQ-FAC |
| Version | 0.1.0 |
| Status | Draft for approval |
| Date | 7 December 2026 |
| Proposed business owner | Department head and academic office |
| Proposed delivery slice | B |

## Scope and source

Academic faculty records, capacity, workloads, course assignments and substitution history.

Phase 1 basis is DOM-002, DOM-004. See the [source register and decision log](../../README.md). Pilot policy decisions are P02, P04, P09.

## Functional requirements

| ID | Required behaviour |
| --- | --- |
| FR-FAC-01 | Maintain academic profiles with stable reference, department, verified qualifications or employment evidence, subject expertise and availability. Expose only fields required for academic work. |
| FR-FAC-02 | Propose and approve term teaching allocation by offering, component and section with effective dates and workload checks. Record overload and cross-department approval where applicable. |
| FR-FAC-03 | Provide approved teaching assignments to academic timetables, attendance and exam permission decisions. Distinguish teaching, substitution, examination and advisory responsibilities. |
| FR-FAC-04 | Record substitutions, endings and reassignment with authorized date and reason. Remove prospective rights when the assignment ends and preserve attribution for past submissions. |
| FR-FAC-05 | Show HODs scoped academic workload, assignment gaps and timetable conflicts using approved metrics. Route schedule changes to affected authorized staff. |

## Workflow

Verify academic profile → propose course assignment → check workload and conflicts → approve within delegated authority → supply effective assignment and perform substitutions → end access when the assignment concludes.

For cross-office inputs, acknowledgement, retry, correction and the owning record, see [Tier 1 workflows](../../03-design/DOC-WF-001-tier-1-workflows.md). Apply the shared permission and operational controls linked in the [Phase 2 index](../../README.md).

## Roles and permissions

HOD proposes department workload and allocation. Academic Approver authorizes cross-department assignments as delegated. Faculty reads their own assignment and academic record, and may request corrections.

Use the [permission matrix](../../03-design/DOC-RBAC-001-tier-1-permissions.md) for the applicable role scope, action restrictions and negative tests.

## Acceptance criteria

| ID | Requirement | Given | When | Then |
| --- | --- | --- | --- | --- |
| AC-FAC-01 | FR-FAC-01 | an academic planner looks up an eligible teacher | they open an academic profile | verified teaching details are visible and restricted employment or salary data is excluded. |
| AC-FAC-02 | FR-FAC-02 | a cross-department assignment exceeds the approved limit | a planner submits it | publication is blocked or sent for a designated exception approval with reason. |
| AC-FAC-03 | FR-FAC-03 | an assigned faculty member teaches one course but is not authorized for another course's exam | they try to submit marks for both | the operation succeeds only for approved examination assignments, independently of teaching access. |
| AC-FAC-04 | FR-FAC-04 | an approved substitute assignment expires | the substitute attempts to edit a later session | the write is denied and their earlier marks remain attributable. |
| AC-FAC-05 | FR-FAC-05 | a planner replaces an assignment before a published class | the HOD reviews workload and notifications | the current summary reflects the replacement and the affected staff see only the notices allowed for their assignment. |

## Scope boundaries and unresolved items

Recruitment, employment onboarding, appraisal, staff attendance, leave and payroll remain Tier 2. Refer to approved appointment evidence supplied by designated staff.

Verify policy decisions P02, P04, P09 against the institutional evidence before requirements sign-off where applicable.

## Change history

| Version | Date | Change | Approval |
| --- | --- | --- | --- |
| 0.1.0 | 7 December 2026 | Initial Tier 1 module specification | Pending |
