# Project Scope and Phasing

| Field | Value |
| --- | --- |
| Document ID | DOC-VIS-002 |
| Version | 0.1.0 |
| Status | Draft |
| Date | 25 November 2026 |

## Research methodology

Translated DEC-01 through DEC-06 into scope, exclusions and candidate delivery slices. Checked each proposed slice against the student lifecycle, academic rules, finance and service findings. Sequencing below requires Product Architect approval.

## Findings

### Approved boundaries

| Decision | Phase 1 planning implication |
| --- | --- |
| DEC-01 | Indian higher education target with configurable academic and regulatory policies. Confirm applicable institutional variations. |
| DEC-02 | Single institution with multiple departments and readiness for multiple campuses. Any multi-tenant implementation requires separate approval. |
| DEC-03 | Tier 1 includes Administration, Admission, SIS, Academics, Attendance, Examination, Finance, Faculty Management, and Student and Parent Portals. Basic notifications and operational reports are included wherever a core workflow needs them. |
| DEC-04 | Use the approved docs structure. Phase 1 materials are under `docs/01-product` and `docs/02-domain`. |
| DEC-05 | React with TypeScript, Python FastAPI, PostgreSQL and Docker are the proposed direction. Architecture approval takes place in Phase 3. |
| DEC-06 | Start with simulated payment, SMS, email and biometric or RFID adapters. Future live integration depends on institutional and technical approval. |

### Candidate delivery order

| Slice | End-to-end scope | Dependency and acceptance evidence |
| --- | --- | --- |
| A. Governed intake | Administration, scoped staff roles, application, verification, decision, initial fee or authorized exception, and SIS enrollment | Pilot rules, intake and role matrix. Demonstrate acceptance, rejection, correction, payment lag and duplicate handoff protection. |
| B. Teaching and attendance | Academic terms and curriculum, course registration, faculty allocation, timetable, roster and attendance correction | Approved enrolled roster plus ownership of term and course policy. Demonstrate adds/drops, electives, substitutions and records scoped to assigned classes. |
| C. Examination, results and awards | Attempt registration, eligibility, scheduling, hall tickets, marks, moderated publishing, progression and graduation review | Validated attendance and any permitted clearance inputs. Demonstrate failed, withheld, repeat, revised and completed outcomes and any external handoff. |
| Throughout A–C | Finance lifecycle, student and parent portals, critical notifications and operational reports | Each slice includes its required student views, operator queues, reconciled totals and approved messages. Include finance's posted, refunded and unmatched cases where relevant. |
| Tier 2 | HR and Payroll, Library, Hostel, Transport, Advanced Communication and Advanced Analytics | Confirm owners and policies. If a Tier 1 workflow depends on a service clearance, agree a controlled interim input and escalation path. |

Candidate Tier 1 acceptance scenarios include attribution of each decision, approvals by authorized operators, effective policy changes without rewriting history, verified settlement and refund evidence, and results reproduced from the same approved inputs. Simulated channel results must be recognizable as simulated in any acceptance evidence.

**Release dependencies and risks**. Unclear authority can produce duplicate admissions or incorrect awards. Regulatory and institutional differences can create invalid finance or examination holds. Historical data quality can prevent reconciliation. Student and parent access requires approved authorization. Confirm pilot ownership, authoritative records, representative data, external handoff formats, regulatory applicability, and measurable targets before agreeing milestones.

**Phase 1 boundary**. This phase delivers evidence and scope drafts. Requirements approval, design approval and implementation authorization remain separate gates. The earlier school implementation's disposition is still open.

## Sources

- Product Architect's Phase 1 brief, DEC-01 through DEC-06, and [Phase 0 initialization report](../../PROJECT-INITIALIZATION-REPORT.md).
- [Product vision](./DOC-VIS-001-product-vision.md) and the [academic](../02-domain/DOC-DOM-002-academic-and-examination-frameworks.md), [finance](../02-domain/DOC-DOM-003-financial-and-fee-accounting-models.md) and [campus operations](../02-domain/DOC-DOM-004-campus-operations-and-compliance.md) draft evidence.

## Assumptions

The slice order is an engineering recommendation. Candidate acceptance evidence will be tailored to the pilot, its governance model and programme policies.

## Unresolved questions

Approve or revise A–C order, pilot institution and programmes, interim service clearances, external system handoffs, measure targets, and the disposition of earlier school assets.

## Change history

| Version | Date | Change | Approval |
| --- | --- | --- | --- |
| 0.1.0 | 25 November 2026 | Initial Phase 1 research draft | Pending Product Architect review |
