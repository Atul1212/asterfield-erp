# 20 · Student services

Current delivery: **Specified**. This spec describes the production slice. Shared rules are in [architecture](../../ARCHITECTURE.md), [permissions](../../PERMISSIONS.md), and [integration contracts](../../INTEGRATION.md).

## Scope and data ownership

Owns service requests, grievance cases, certificate requests and clearance snapshots. Store canonical IDs alongside institution scope. Linked modules can request allowed data through the owner service or consume its published events.

Hard prerequisites before production: [01 Identity & access](../01-identity-access/README.md), [05 Student information system](../05-student-records/README.md)

No hard downstream build prerequisite. Event consumers are listed below.

## Workflow and state

Student submits service request; category routes to an assigned owner. For final clearance fetch participating modules’ approvals. Issue verified certificate or route denial with reason.

**Lifecycle:** Submitted → Assigned → In progress → Resolved, Rejected or Reopened. Enforce transitions in the owner service. Where this spec requires approval, persist the actor, decision, effective time and reason as part of the change.

## Permissions

Student sees own tickets; classified cases limited to assigned officers; designated approver signs certificates; other modules expose coarse clearance only. The server derives scopes from the authenticated membership and checks the requested record and action. UI visibility is a convenience.

## Screens

- Service catalog
- request queue
- grievance detail
- clearance checklist
- certificate verification

## Service interface and module handoff

Commands and queries for initial design: openCase, recordClearance, issueCertificate. Final HTTP route, request DTO, errors and idempotency contract belong in the module's OpenAPI diff.

- `services.certificate.issued.v1` published through the outbox. Payload fields: `certificateId`, `studentId`, `certificateType`. Consumers: [21 Communication](../21-communications/README.md), [22 Reporting & accreditation](../22-reporting-accreditation/README.md).

Consumed events: None declared for this iteration. Treat incoming events as replayable and asynchronous. An unavailable optional consumer can be enabled after its deployment.

## Acceptance and test evidence

- Sensitive cases never appear in general desk.
- Missing clearance blocks issuance.
- Certificate verification discloses only minimum public fields.
- Run a scoped happy path and a denied unauthorised-role or wrong-scope case.
- Verify UI states for loading, empty results, validation, denied access and a recoverable failure. Where writes interact with an existing module, verify both the owning transaction and its downstream contract.

Update [implementation status](../../STATUS.md) with migrations, routes, evidence and the next module after sign-off.
