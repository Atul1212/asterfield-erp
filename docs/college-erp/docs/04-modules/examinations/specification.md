# Examination and Results

| Field | Value |
| --- | --- |
| Document ID | DOC-REQ-EXM |
| Version | 0.1.0 |
| Status | Draft for approval |
| Date | 7 December 2026 |
| Proposed business owner | Controller of Examinations or designated university authority |
| Proposed delivery slice | C |

## Scope and source

From exam application and attempt registration through grade-card publication, revisions, and result handoff to progression and graduation.

Phase 1 basis is DOM-001, DOM-002, DOM-003. See the [source register and decision log](../../README.md). Pilot policy decisions are P05, P06, P07.

## Functional requirements

| ID | Required behaviour |
| --- | --- |
| FR-EXM-01 | Register permitted regular, backlog, supplementary and improvement attempts. Evaluate an as-of eligibility snapshot using registered courses, approved attendance and any lawful approved finance input. Record holds, reasons, expiry and appeals. |
| FR-EXM-02 | Publish approved exam timetables, room and seat assignments, invigilators and accommodations. Issue and reissue hall tickets only for authorized attempts, preserving history. |
| FR-EXM-03 | Record internal, practical and external marks by assigned actor and component. Validate ranges, component requirements, absences and withheld values. Lock submissions and route corrections to an independent reviewer where required. |
| FR-EXM-04 | Process and moderate grades with versioned rules for credits, scaling, rounding, component thresholds, failed attempts and cumulative calculation. Retain original inputs, revisions and decision evidence. |
| FR-EXM-05 | Release results and grade cards only after authorized approval, including external acceptance where the institution requires it. Supply published result versions to SIS, transcripts and authorized portal views. |
| FR-EXM-06 | Manage revaluation, backlog, supplementary and improved attempts under approved deadlines and fee rules. Release changed results as superseding versions and notify downstream progression owners. |

## Workflow

Register attempts → evaluate eligibility and appeals → publish scheduling and hall tickets → capture assessment → validate and moderate → approve and publish → record reviews or repeat attempts → deliver result evidence to SIS.

For cross-office inputs, acknowledgement, retry, correction and the owning record, see [Tier 1 workflows](../../03-design/DOC-WF-001-tier-1-workflows.md). Apply the shared permission and operational controls linked in the [Phase 2 index](../../README.md).

## Roles and permissions

Exam Operator schedules and prepares. Assigned Examiner enters allocated marks. Moderator reviews. Exam Publishing Authority approves releases. Invigilator reads assigned sittings and records incidents within that assignment.

Use the [permission matrix](../../03-design/DOC-RBAC-001-tier-1-permissions.md) for the applicable role scope, action restrictions and negative tests.

## Acceptance criteria

| ID | Requirement | Given | When | Then |
| --- | --- | --- | --- | --- |
| AC-EXM-01 | FR-EXM-01 | attendance is sufficient and finance reports an outstanding balance but there is no approved fee-hold rule | eligibility is evaluated | the balance does not automatically block the attempt and the applied rule version is recorded. |
| AC-EXM-02 | FR-EXM-02 | a hall ticket has been issued and an accommodation changes the venue | an authorized officer approves a reissue | the current ticket shows the corrected venue and the original is superseded. |
| AC-EXM-03 | FR-EXM-03 | an examiner submits marks above the approved maximum or outside their assignments | validation runs | the invalid marks are rejected and no grade calculation is triggered. |
| AC-EXM-04 | FR-EXM-04 | approved marks and a cohort's grading rules are frozen | the same run is reproduced | the grades, earned credits and academic totals match, with an explained exception for each withheld record. |
| AC-EXM-05 | FR-EXM-05 | a grade is verified but the publication authority has not approved release | a student checks the portal | the unreleased marks are hidden and no result publication notice is sent. |
| AC-EXM-06 | FR-EXM-06 | a published grade is revised after approved revaluation | the new result is published | the original remains auditable and SIS receives a traceable review task for any prior progression affected. |

## Scope boundaries and unresolved items

Exam authority is configurable by programme and assessment run. Degree issuance sits with the authorized awarding body.

Verify policy decisions P05, P06, P07 against the institutional evidence before requirements sign-off where applicable.

## Change history

| Version | Date | Change | Approval |
| --- | --- | --- | --- |
| 0.1.0 | 7 December 2026 | Initial Tier 1 module specification | Pending |
