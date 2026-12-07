# Administration

| Field | Value |
| --- | --- |
| Document ID | DOC-REQ-ADM |
| Version | 0.1.0 |
| Status | Draft for approval |
| Date | 7 December 2026 |
| Proposed business owner | Registrar and designated access administrator |
| Proposed delivery slice | A |

## Scope and source

Organizational hierarchy, scoped access, policy publication and audit. Institution is the operating boundary. Departments and locations are available as scopes according to approved assignments.

Phase 1 basis is DOM-001, DOM-004. See the [source register and decision log](../../README.md). Pilot policy decisions are P02, P09, P10.

## Functional requirements

| ID | Required behaviour |
| --- | --- |
| FR-ADM-01 | Set up institution, departments, locations and academic cycles with effective dates and ownership. Archive values already referenced while preserving their display in history. |
| FR-ADM-02 | Provision, suspend and revoke user access. Assign roles with applicable department, location, term, course or record scope. Restrict who may widen delegation and prevent self-elevation. |
| FR-ADM-03 | Publish approved policies with an owner, applicable cohorts and dates, supporting evidence and a reason. Resolve overlapping effective policies before publication. Prior decisions retain the policy version used. |
| FR-ADM-04 | Record significant state changes, attempted restricted actions where required, role changes and exports. Capture actor, acting scope, timestamp, target, reason and outcome as applicable. Restrict access to audit records. |
| FR-ADM-05 | Provide role-scoped operator queues and simulated basic notices for approved events. Define report owner, filter semantics and as-of date. Record delivery attempts and failures without reversing the triggering transaction. |

## Workflow

Propose structure or policy → route to designated approver → publish for its effective scope → apply to eligible new transactions → retain history and allow authorized replacement. Provision access only after approval, revoke it immediately for subsequent actions and review change history.

For cross-office inputs, acknowledgement, retry, correction and the owning record, see [Tier 1 workflows](../../03-design/DOC-WF-001-tier-1-workflows.md). Apply the shared permission and operational controls linked in the [Phase 2 index](../../README.md).

## Roles and permissions

Institution administrator proposes structure and grants within delegation. A separate authorized approver publishes policies or elevated grants. Auditor reads approved evidence. Operational users receive no administration rights through module access.

Use the [permission matrix](../../03-design/DOC-RBAC-001-tier-1-permissions.md) for the applicable role scope, action restrictions and negative tests.

## Acceptance criteria

| ID | Requirement | Given | When | Then |
| --- | --- | --- | --- | --- |
| AC-ADM-01 | FR-ADM-01 | A cycle and department already have enrolled students | an administrator archives the department | historic records resolve to the old department and new assignments cannot use it. |
| AC-ADM-02 | FR-ADM-02 | a department administrator can grant local access only | they attempt an institution-wide grant or grant to themselves | both requests are denied and existing privileges remain unchanged. |
| AC-ADM-03 | FR-ADM-03 | two policy revisions have overlapping scope and dates | an authorized publisher attempts publication | the system blocks the conflict, and existing decisions still show the original version. |
| AC-ADM-04 | FR-ADM-04 | an operator changes a scoped grant | an authorized auditor views the corresponding history | the actor, target, approved scope and outcome are visible while unrelated protected content is omitted. |
| AC-ADM-05 | FR-ADM-05 | a committed milestone generates a notice and the simulated provider fails | the operator retries delivery | the original milestone stays committed, the report counts it once and the notice shows retry history without double delivery. |

## Scope boundaries and unresolved items

School ERP reuse and technical configuration remain open. Tenant provisioning is outside scope.

Verify policy decisions P02, P09, P10 against the institutional evidence before requirements sign-off where applicable.

## Change history

| Version | Date | Change | Approval |
| --- | --- | --- | --- |
| 0.1.0 | 7 December 2026 | Initial Tier 1 module specification | Pending |
