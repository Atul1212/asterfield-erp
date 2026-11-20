# 18 · Procurement & assets

Current delivery: **Specified**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns vendors, requisitions, purchase orders, receipts and asset custody. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [02 Institution masters](../02-institution-masters/README.md), [13 Finance & accounting](../13-finance-accounting/README.md)

No hard downstream build prerequisite. Event consumers are listed below.

## Workflow and state

Department raises purchase request; budget owner approves; issue PO, record receipt, then create assets and send journal reference to Finance.

**Lifecycle:** Requested → Approved → Ordered → Part received or Received → Closed. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Requester owns department requests; approver has amount cap and different actor; stores clerk receives; auditor reads history. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Purchase requests
- approvals
- vendor directory
- receipt
- asset inventory

## Service interface and module handoff

Commands and queries for initial design: approveRequisition, issuePurchaseOrder, receiveGoods, transferAsset. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `procurement.goods.received.v1` published through the outbox. Payload fields: `receiptId`, `purchaseOrderId`, `campusId`. Consumers: [13 Finance & accounting](../13-finance-accounting/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: None declared for this iteration. Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Partial receipt cannot exceed remaining quantity.
- Duplicate serial or receipt is rejected.
- Above-limit approval and self-approval fail.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
