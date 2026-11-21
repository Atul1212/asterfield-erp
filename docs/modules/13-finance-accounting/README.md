# 13 · Finance & accounting

Current delivery: **Specified, with a local manual payment register**. The student profile records amount, date, mode and unique reference for demo payments; these entries are not bank verified or posted to an accounting journal. The seeded payment mode is displayed as “Not recorded.” See the [student and finance contract](../05-student-records/student-finance-contract.md). The rest of this document specifies the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns chart of accounts, journal entries, reconciliation sessions and fiscal locks. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [02 Institution masters](../02-institution-masters/README.md), [12 Fees & scholarships](../12-fees-scholarships/README.md)

Directly required by: [18 Procurement & assets](../18-procurement-assets/README.md).

## Workflow and state

Consume verified allocations and invoice events into balanced journals. Finance reconciles bank settlements and closes a period. Reverse incorrect entries rather than changing posted rows.

**Lifecycle:** Journal Draft → Approved → Posted → Reversed via linked entry. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Accounts prepares own unit records; controller posts and closes; auditors read with no write access; fee staff sees only reconciliation status. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Ledger
- journal review
- settlement import and match
- period close

## Service interface and module handoff

Commands and queries for initial design: postJournal, reconcileSettlement, closePeriod. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `finance.journal.posted.v1` published through the outbox. Payload fields: `journalId`, `sourceEventId`, `periodId`. Consumers: [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: `fees.payment.allocated.v1`, `fees.invoice.issued.v1`, `hr.payroll.released.v1`, `procurement.goods.received.v1` Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Debits equal credits.
- No duplicate journal for source event.
- A closed period rejects new postings.
- Mismatches stay in exception queue.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
