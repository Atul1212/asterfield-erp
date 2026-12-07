# Fees and Finance

| Field | Value |
| --- | --- |
| Document ID | DOC-REQ-FIN |
| Version | 0.1.0 |
| Status | Draft for approval |
| Date | 7 December 2026 |
| Proposed business owner | Finance officer, independent approver and reconciler |
| Proposed delivery slice | A–C |

## Scope and source

Student charges, discounts and scholarships, receipts, reconciliation, refunds and authorized finance clearances.

Phase 1 basis is DOM-003. See the [source register and decision log](../../README.md). Pilot policy decisions are P03, P07, P08, P11.

## Functional requirements

| ID | Required behaviour |
| --- | --- |
| FR-FIN-01 | Publish approved fee schedules and invoice items by programme, term and permitted charge source. Support approved installments, partial settlement, late fees, deposits and scholarship or concession allocations with policy version and approval evidence. |
| FR-FIN-02 | Separate simulated payment attempts and verified settlement evidence, manual receipts where approved, payment allocation and void or reversal. Repeat events must not create duplicate receipts or money allocations. |
| FR-FIN-03 | Reconcile gateway, bank and manual records against issued receipts. Queue timing gaps, duplicates, chargebacks or mismatches. Retain resolution reason and independent review where required. |
| FR-FIN-04 | Process withdrawal refunds and other reversals using approved applicable schedules, eligibility, approval and settled evidence. Retain history and distinguish request, approval, initiation and settlement. |
| FR-FIN-05 | Provide role-scoped ledgers, outstanding statements and clearance records with reason, effective date and expiry. Send approvals or exceptions to ADN, EXM and SIS without changing their decisions. |

## Workflow

Approve tariff → create charges → apply authorized concessions → record payment attempts → verify and allocate → issue receipts and reconcile → handle refund or reversal → provide clearance evidence where applicable.

For cross-office inputs, acknowledgement, retry, correction and the owning record, see [Tier 1 workflows](../../03-design/DOC-WF-001-tier-1-workflows.md). Apply the shared permission and operational controls linked in the [Phase 2 index](../../README.md).

## Roles and permissions

Fee Operator prepares tariffs or charges. Cashier records authorized receipts. Finance Approver reviews exceptions and refunds. Reconciler verifies settlements within assigned scope. Other offices receive minimum decision evidence.

Use the [permission matrix](../../03-design/DOC-RBAC-001-tier-1-permissions.md) for the applicable role scope, action restrictions and negative tests.

## Acceptance criteria

| ID | Requirement | Given | When | Then |
| --- | --- | --- | --- | --- |
| AC-FIN-01 | FR-FIN-01 | a student has two charge heads and an approved partial concession | finance generates a statement | the original charges, credits, due schedule and balance reconcile to approved inputs. |
| AC-FIN-02 | FR-FIN-02 | an identical simulated success arrives twice and an earlier attempt failed | finance reviews the ledger | only one verified receipt reduces the balance and the failed attempt remains visible without financial effect. |
| AC-FIN-03 | FR-FIN-03 | a bank deposit differs from the verified receipt total | the reconciler closes the period | the mismatch remains an open exception or is resolved by recorded authorization, with the original evidence retained. |
| AC-FIN-04 | FR-FIN-04 | a refund is authorized but the simulated provider rejects it | the operator checks the case | it shows failed settlement without claiming that the refund was paid, and retry preserves original history. |
| AC-FIN-05 | FR-FIN-05 | a verified finance clearance expires or is withdrawn | EXM reviews the linked attempt | the change is presented for authorized review and does not silently rescind an issued result. |

## Scope boundaries and unresolved items

Finance ledger belongs to FIN. Payroll and enterprise general-ledger scope require separate approval. Campus service fee heads may receive controlled inputs before Tier 2.

Verify policy decisions P03, P07, P08, P11 against the institutional evidence before requirements sign-off where applicable.

## Change history

| Version | Date | Change | Approval |
| --- | --- | --- | --- |
| 0.1.0 | 7 December 2026 | Initial Tier 1 module specification | Pending |
