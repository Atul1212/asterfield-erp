# Admissions

| Field | Value |
| --- | --- |
| Document ID | DOC-REQ-ADN |
| Version | 0.1.0 |
| Status | Draft for approval |
| Date | 7 December 2026 |
| Proposed business owner | Admissions office and designated selection authority |
| Proposed delivery slice | A |

## Scope and source

From enquiry and application through admission decision and offer handoff. Supports college decisions and evidence of external allotment.

Phase 1 basis is DOM-001, DOM-003. See the [source register and decision log](../../README.md). Pilot policy decisions are P01, P03, P07.

## Functional requirements

| ID | Required behaviour |
| --- | --- |
| FR-ADN-01 | Receive enquiries and applications with programme, cycle, contact, applicable eligibility evidence, declarations and document versions. Support saved drafts, submission confirmation and duplicate review. |
| FR-ADN-02 | Verify each required document against the applicable checklist. Capture reviewer, outcome and notes, and return correctable submissions without deleting the prior submission. |
| FR-ADN-03 | Evaluate eligibility and manage merit or external allocation evidence using approved programme criteria, seat matrix, applicable category and round rules. Restrict overrides and record reasons. |
| FR-ADN-04 | Issue offers with expiry, permitted acceptance conditions and a related finance obligation where needed. Handle waiting lists, upgrades, expiry, deferral and cancellation under the applicable policy. |
| FR-ADN-05 | Send only confirmed, authorized admissions to SIS with the approved decision, evidence, identity references and finance clearance or authorized exception. Link the resulting enrollment reference to the application. |

## Workflow

Enquiry → draft application → submitted → document and eligibility review → verified allocation or selection → offer and acceptance → fee clearance or approved exception → authorized SIS handoff. Route incomplete records back for correction, declined cases to closure, and disputed evidence to review.

For cross-office inputs, acknowledgement, retry, correction and the owning record, see [Tier 1 workflows](../../03-design/DOC-WF-001-tier-1-workflows.md). Apply the shared permission and operational controls linked in the [Phase 2 index](../../README.md).

## Roles and permissions

Applicant submits their own application. Admissions Officer manages assigned applications, verifier reviews documents, and selection authority approves allocation, offer or exception. Accounts supplies clearance, and Registrar accepts enrollment handoff.

Use the [permission matrix](../../03-design/DOC-RBAC-001-tier-1-permissions.md) for the applicable role scope, action restrictions and negative tests.

## Acceptance criteria

| ID | Requirement | Given | When | Then |
| --- | --- | --- | --- | --- |
| AC-ADN-01 | FR-ADN-01 | an applicant already submitted for a programme and cycle | they retry after losing the confirmation | the original application reference is returned or an explicitly permitted second preference is recorded without a duplicate submission. |
| AC-ADN-02 | FR-ADN-02 | the verifier finds an unreadable required document | the application is returned and a corrected version submitted | both versions remain traceable and eligibility stays pending until the required checks pass. |
| AC-ADN-03 | FR-ADN-03 | an allocation fills the final eligible seat | a second approval competes for that same seat | only one valid allocation consumes the last seat and the other receives a capacity decision. |
| AC-ADN-04 | FR-ADN-04 | an offer expires before confirmed payment is received | a late settlement arrives | finance records the settlement and admissions receives an exception for review before seat or enrollment status changes. |
| AC-ADN-05 | FR-ADN-05 | an approved and eligible admission is ready for enrollment | the finalization handoff is retried | the existing enrollment is returned and both offices see the same reference. |

## Scope boundaries and unresolved items

Admissions owns the applicant and decision history. SIS owns the institutional student and enrollment.

Verify policy decisions P01, P03, P07 against the institutional evidence before requirements sign-off where applicable.

## Change history

| Version | Date | Change | Approval |
| --- | --- | --- | --- |
| 0.1.0 | 7 December 2026 | Initial Tier 1 module specification | Pending |
