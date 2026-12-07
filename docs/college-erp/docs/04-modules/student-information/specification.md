# Student Information System

| Field | Value |
| --- | --- |
| Document ID | DOC-REQ-SIS |
| Version | 0.1.0 |
| Status | Draft for approval |
| Date | 7 December 2026 |
| Proposed business owner | Registrar |
| Proposed delivery slice | A/C |

## Scope and source

Authoritative student identity, enrollment and lifecycle, with traceable links to applications, academics and award evidence.

Phase 1 basis is DOM-001, DOM-002. See the [source register and decision log](../../README.md). Pilot policy decisions are P01, P03, P06, P09.

## Functional requirements

| ID | Required behaviour |
| --- | --- |
| FR-SIS-01 | Create or link one institutional student profile under approved identity-matching rules. Preserve original application, external identifiers and duplicate review. Restrict merging and record survivor, reviewers and affected references. |
| FR-SIS-02 | Record enrollment with programme, intake, cohort, curriculum applicability, effective date and an external university reference when applicable. Treat provisional and confirmed evidence according to approved rules. |
| FR-SIS-03 | Maintain profile changes and enrollment lifecycle for deferral, transfer, withdrawal and re-admission with dates, approvals, prior values and downstream effects. |
| FR-SIS-04 | Record progression, completion reviews and clearance evidence. Submit or record the award decision of the authorized awarding body and distinguish pending, withheld, approved and corrected awards. |
| FR-SIS-05 | Issue authorized enrollment records and credential copies, and route corrections to the official record owner. Keep alumni as a completion status and a handoff if approved. |

## Workflow

Receive verified admission → resolve person identity → register enrollment → link academic assignments → apply approved lifecycle changes → validate completion and clearances → record the authorized award and alumni handoff.

For cross-office inputs, acknowledgement, retry, correction and the owning record, see [Tier 1 workflows](../../03-design/DOC-WF-001-tier-1-workflows.md). Apply the shared permission and operational controls linked in the [Phase 2 index](../../README.md).

## Roles and permissions

Registrar Operator records identity and enrollment changes. Registrar Approver decides merges, withdrawals and progression within delegation. The awarding authority confirms awards. Admissions and academic staff see minimum linked facts.

Use the [permission matrix](../../03-design/DOC-RBAC-001-tier-1-permissions.md) for the applicable role scope, action restrictions and negative tests.

## Acceptance criteria

| ID | Requirement | Given | When | Then |
| --- | --- | --- | --- | --- |
| AC-SIS-01 | FR-SIS-01 | a matched identity already exists | an authorized registrar accepts a new enrollment for that person | the person retains their stable student reference and the new program record is distinct. |
| AC-SIS-02 | FR-SIS-02 | an externally confirmed application is missing required enrollment evidence | the registrar tries to finalize it | the enrollment remains pending with the missing evidence visible to authorized staff. |
| AC-SIS-03 | FR-SIS-03 | a withdrawal is approved after billing and course assignment | the effective date is reached | dependent offices receive an attributed update, and historical marks, receipts and prior enrollment remain available. |
| AC-SIS-04 | FR-SIS-04 | the parent university is the awarding authority | a college officer completes local clearance | the student shows award pending externally until accepted award evidence is recorded. |
| AC-SIS-05 | FR-SIS-05 | a credential was issued using an incorrect spelling | an authorized correction is approved | the successor version is linked and the prior issue remains auditable. |

## Scope boundaries and unresolved items

Full alumni engagement belongs outside the first release.

Verify policy decisions P01, P03, P06, P09 against the institutional evidence before requirements sign-off where applicable.

## Change history

| Version | Date | Change | Approval |
| --- | --- | --- | --- |
| 0.1.0 | 7 December 2026 | Initial Tier 1 module specification | Pending |
