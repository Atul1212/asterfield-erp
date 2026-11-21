# 12 · Fees & scholarships

Current delivery: **Local editable fee ledger**. The Super Admin student profile can create invoices and charge lines and shows calculated balances against manually entered payments. Seeded charge categories are illustrative. Fee plans, concessions, scholarships, instalments, payment verification, reversals and refunds remain pending. See the [student and finance contract](../05-student-records/student-finance-contract.md). The rest of this document specifies the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns fee plan versions, invoices, adjustments, scholarships, payment events and receipts. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [02 Institution masters](../02-institution-masters/README.md), [05 Student information system](../05-student-records/README.md)

Directly required by: [11 Examinations & results](../11-exams-results/README.md), [13 Finance & accounting](../13-finance-accounting/README.md).

## Workflow and state

Create invoices from active enrolment. Allocate scholarship or instalment. Use provider checkout, verify signed callback, then allocate one payment and issue one receipt. Refund requires approval.

**Lifecycle:** Invoice Draft → Issued → Part-paid or Paid → Adjusted; payment Pending → Verified → Allocated or Rejected. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Student reads own invoices/receipts; fee operator posts charges; scholarship/refund approver cannot approve own request; provider callback uses service identity. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Fee schedule
- invoice list
- payment
- scholarships
- refund queue
- receipts

## Service interface and module handoff

Commands and queries for initial design: issueInvoice, allocatePayment, approveScholarship, refundPayment, getFeeClearance. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `fees.payment.allocated.v1` published through the outbox. Payload fields: `paymentId`, `invoiceId`, `enrolmentId`, `amountMinor`, `currency`. Consumers: [13 Finance & accounting](../13-finance-accounting/README.md), [21 Communication](../21-communications/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).
- `fees.invoice.issued.v1` published through the outbox. Payload fields: `invoiceId`, `enrolmentId`, `amountMinor`, `currency`. Consumers: [13 Finance & accounting](../13-finance-accounting/README.md), [21 Communication](../21-communications/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: `students.enrolled.v1` Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Invalid signatures, wrong currency or amount fail.
- Duplicate callbacks produce one allocation.
- Receipts never derive from browser redirect alone.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
