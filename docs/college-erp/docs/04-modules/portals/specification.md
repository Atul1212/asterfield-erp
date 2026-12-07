# Student and Parent Portals

| Field | Value |
| --- | --- |
| Document ID | DOC-REQ-POR |
| Version | 0.1.0 |
| Status | Draft for approval |
| Date | 7 December 2026 |
| Proposed business owner | Registrar and designated data or relationship authority |
| Proposed delivery slice | A–C |

## Scope and source

Student and parent self-service with separate applicant, student and independently authorized parent relationships.

Phase 1 basis is DOM-001, DOM-004. See the [source register and decision log](../../README.md). Pilot policy decisions are P03, P09, P12.

## Functional requirements

| ID | Required behaviour |
| --- | --- |
| FR-POR-01 | Provide applicants their own application, document requests and offer status. Route supported submissions to admissions without changing official decision fields. |
| FR-POR-02 | Show a student their authorized profile and requests, course schedule, attendance, invoices, receipts, hall tickets and published results. Link each item to its owning office for corrections. |
| FR-POR-03 | Create, review, expire and revoke a scoped parent or supporter relationship per student. Record authority and evidence under approved policy. Grant each data category separately with time and scope controls. |
| FR-POR-04 | Allow permitted requests, payments and acknowledgments within role scope. Parent actions require explicit delegation and do not silently approve institutional decisions. |
| FR-POR-05 | Display simulated notice state and approved message content. Protect sensitive data in exports, links and legacy notices when access expires. |

## Workflow

Authenticate applicant or student → resolve identity and optional parent relationship → evaluate current scopes for each action → read published record or submit permitted request → route to owning office → preserve previous authority and audit.

For cross-office inputs, acknowledgement, retry, correction and the owning record, see [Tier 1 workflows](../../03-design/DOC-WF-001-tier-1-workflows.md). Apply the shared permission and operational controls linked in the [Phase 2 index](../../README.md).

## Roles and permissions

Applicant or student accesses own authorized records. Authorized supporter accesses the granted relationship and data category only. Registrar Operator records proposals and delegated Relationship Reviewer approves or revokes them.

Use the [permission matrix](../../03-design/DOC-RBAC-001-tier-1-permissions.md) for the applicable role scope, action restrictions and negative tests.

## Acceptance criteria

| ID | Requirement | Given | When | Then |
| --- | --- | --- | --- | --- |
| AC-POR-01 | FR-POR-01 | two applicants have separate accounts | one requests the other application's status | no application content is disclosed and the unauthorized action is rejected. |
| AC-POR-02 | FR-POR-02 | the student has a draft grade and a current official grade | they view the results | only the official version and permitted revision history are visible. |
| AC-POR-03 | FR-POR-03 | a parent is authorized for fee status for one student and has no results grant | they request the child's result or another student's balance | both requests are denied while the child fee status remains available. |
| AC-POR-04 | FR-POR-04 | a parent has view-only access and a prior simulated payment link | they attempt a payment action | the request is denied unless the current relationship separately allows it. |
| AC-POR-05 | FR-POR-05 | a student's parent access is revoked after a notice has been delivered | the parent opens the notice link again | the current relationship is checked and the protected information is not returned. |

## Scope boundaries and unresolved items

No default parent access follows from contact data. Consent, verification, revocation and treatment of minors are pilot decisions.

Verify policy decisions P03, P09, P12 against the institutional evidence before requirements sign-off where applicable.

## Change history

| Version | Date | Change | Approval |
| --- | --- | --- | --- |
| 0.1.0 | 7 December 2026 | Initial Tier 1 module specification | Pending |
