# Tier 1 acceptance strategy and traceability

Document ID **DOC-AC-001** · Version **0.1.0** · **Draft for approval** · 7 December 2026

These are business acceptance specifications. Results are pending implementation and pilot sign-off. Use synthetic fixtures for review, with distinct department and location boundaries, two academic cohorts, multiple actors, a shared elective, a parent relationship and both locally and externally governed examples. Before production acceptance, use the approved pilot policy and representative authorized data. Capture applied policy versions and expected outcomes before execution.

## Shared quality requirements

| ID | Required behaviour | Acceptance evidence |
| --- | --- | --- |
| NFR-01 | Scope all exposure and changes, including reports, downloadable documents and indirect or linked records. | Scope test matrix with both valid and denied actions, no exposed private records in denied output, and approved audit entries. |
| NFR-02 | A retry or concurrent request preserves authoritative records and financial totals. Validate stale writes where a corrected record could be lost. | Replay and concurrency results show a single accepted artifact and explain rejected or superseded activity. |
| NFR-03 | Policy history and corrections remain reproducible with applicable versions and actor attribution. | Independent reviewer matches past and current outcomes using the exact policy and evidence at each decision. |
| NFR-04 | Protect application documents, financial evidence and unreleased results under approved data handling, retention and incident procedures. | Evidence of restricted retrieval, access revocation, permitted retention handling and an approved incident drill outcome. Time targets are pending P09 and P10. |
| NFR-05 | Users can operate critical tasks with keyboard, visible focus, legible labels, accessible feedback and recoverable form errors. | Review accessibility with the pilot's agreed standard, representative assistive technology and keyboard-only coverage for intake, attendance and portal tasks. |
| NFR-06 | Define measurable performance and availability targets for intake close, attendance submission, exams and result publication. Demonstrate backup restoration and verifiable reconciliation. | Workload and recovery drills show approved targets met, including recovery time and acceptable data loss, all pending P10. |
| NFR-07 | Reports specify filters, business date and source records. Simulation identifies its results and cannot be mistaken for real messages, captures or financial settlement. | Independent reconciliation and safe-copy evidence show totals, events and simulated outputs match approved fixtures. |

## Cross-module scenarios

| ID | Given and when | Expected | Trace |
| --- | --- | --- | --- |
| E2E-01 | Given a verified applicant and approved offer, when matching payment or authorized exception is confirmed and the same enrollment handoff runs twice | One enrollment, linked application and obligation, acknowledged handoff and scoped portal status | H02–H05, H12 · AC-ADN-05, AC-SIS-02, AC-FIN-02, AC-POR-01 |
| E2E-02 | Given a final seat and an expiring offer, when a concurrent allocation and late settlement occur | No oversubscription, payment evidence is retained and staff receive one actionable exception | H02–H04 · AC-ADN-03, AC-ADN-04, AC-FIN-03 |
| E2E-03 | Given published offerings and a replacement teacher, when a student transfers sections after attendance is marked | Past roster and marks remain intact, future roster and authorized teacher match effective dates | H05–H07 · AC-ACA-04, AC-FAC-04, AC-ATD-01 |
| E2E-04 | Given an attendance snapshot, no authorized finance hold and a balance due, when eligibility runs and a correction supersedes the attendance evidence | No automatic balance-based hold. Exam office receives traceable reevaluation before any later decision | H08–H09 · AC-ATD-04, AC-EXM-01, AC-FIN-05 |
| E2E-05 | Given approved marks, an unreleased result and later a revaluation, when publication actions occur | Unreleased data stays private, approved result reaches SIS and portals, revaluation preserves the earlier release and queues progression review | H10, H12, H13 · AC-EXM-04–06, AC-POR-02 |
| E2E-06 | Given local completion and external awarding authority, when local clearance completes before external acceptance | Award remains pending and only documented external authorization permits the award status to advance | H09–H11 · AC-SIS-04, AC-SIS-05 |
| E2E-07 | Given an approved withdrawal after partial payment and course registration, when changes reach finance and academics | Refund remains separate from withdrawal, settlement is traceable, future roster reflects withdrawal and history is preserved | H14 · AC-SIS-03, AC-FIN-04, AC-ACA-04 |
| E2E-08 | Given a supporter with scoped access and a role with one department, when grants expire, records are fetched via alternate views and someone attempts self-approval | Revocations take effect, unrelated records remain private and self-elevation is denied | H01, H06, H12 · AC-ADM-02, AC-FAC-04, AC-POR-03–05 |
| E2E-09 | Given a committed event and a failed simulated notice, when the sender retries and an auditor checks the report | No duplicate business event, retry is auditable and the report reconciles to authorized source records | H13 · AC-ADM-04, AC-ADM-05 |

## Entry, evidence and exit

Before execution, approve scope, actors, business policies, state transitions, test data, and the acceptance owner. For each criterion store run ID, scenario and requirement IDs, environment, configuration and policy version, expected result, actual result, artifacts and reviewer disposition. Use redacted evidence for approvals and controlled access for originals.

For each slice, run its module criteria, applicable shared quality requirements, and cross-module scenarios whose dependencies are available. Re-run impacted cases when owners change approved policies or state transitions. An unmet mandatory criterion requires remediation or an explicit approved exception with impact, owner and expiry. Record business and technical sign-off by the assigned authorities before proceeding.

## Change history

| Version | Date | Change | Approval |
| --- | --- | --- | --- |
| 0.1.0 | 7 December 2026 | Initial shared quality and acceptance specification | Pending |
