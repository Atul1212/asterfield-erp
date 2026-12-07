# Tier 1 Phase 2 requirements and review index

| Field | Value |
| --- | --- |
| Document ID | DOC-P2-001 |
| Version | 0.1.0 |
| Date | 7 December 2026 |
| Status | Draft for approval |

The coordinator approved the six Phase 1 documents in chat and authorized Phase 2 requirements work. Their original v0.1.0 files remain the preserved review copies. This index records that approval without altering the source documents. Phase 2 specifications below are submitted for review. Their pilot-specific rules and quantitative targets require validation.

## Source register

| Approved baseline | What it governs |
| --- | --- |
| [DOC-VIS-001 Product Vision](01-product/DOC-VIS-001-product-vision.md) | Product outcomes, sensitive data principles and cross-office record ownership |
| [DOC-VIS-002 Project Scope and Phasing](01-product/DOC-VIS-002-project-scope-and-phasing.md) | DEC-01 through DEC-06 and the proposed A–C delivery order |
| [DOC-DOM-001 Institutional Models](02-domain/DOC-DOM-001-institutional-models.md) | Authority, stakeholders and student lifecycle |
| [DOC-DOM-002 Academic and Examination Frameworks](02-domain/DOC-DOM-002-academic-and-examination-frameworks.md) | Academic structure, assessment, grading and award boundaries |
| [DOC-DOM-003 Financial and Fee Accounting Models](02-domain/DOC-DOM-003-financial-and-fee-accounting-models.md) | Financial lifecycle and evidence-based clearance |
| [DOC-DOM-004 Campus Operations and Compliance](02-domain/DOC-DOM-004-campus-operations-and-compliance.md) | Faculty scope, service dependencies, privacy and parental authorization |

## Requirements package

| Slice | Module specifications |
| --- | --- |
| A | [DOC-REQ-ADM Administration](04-modules/administration/specification.md) |
| A | [DOC-REQ-ADN Admissions](04-modules/admissions/specification.md) |
| A/C | [DOC-REQ-SIS Student Information System](04-modules/student-information/specification.md) |
| B | [DOC-REQ-ACA Academics](04-modules/academics/specification.md) |
| B | [DOC-REQ-ATD Attendance](04-modules/attendance/specification.md) |
| C | [DOC-REQ-EXM Examination and Results](04-modules/examinations/specification.md) |
| A–C | [DOC-REQ-FIN Fees and Finance](04-modules/finance/specification.md) |
| B | [DOC-REQ-FAC Academic Faculty Management](04-modules/faculty-management/specification.md) |
| A–C | [DOC-REQ-POR Student and Parent Portals](04-modules/portals/specification.md) |

- [Cross-office workflows and handoffs](03-design/DOC-WF-001-tier-1-workflows.md)
- [Role permissions and record scopes](03-design/DOC-RBAC-001-tier-1-permissions.md)
- [Shared acceptance gates and evidence](05-quality-and-security/DOC-AC-001-tier-1-acceptance.md)

Tier 1 covers a single institution, multiple departments and readiness for multiple locations. Delivery slices A, B and C remain a proposed order covering intake, teaching and attendance, then examinations and awards. Finance, portal access, basic notices and operational reports enter when a core workflow needs them. Payment, SMS, email and biometric or RFID integrations use simulations initially. HR and Payroll, Library, Hostel, Transport, Advanced Communication and Advanced Analytics remain Tier 2. Controlled clearance evidence from a Tier 2 office is conditional on an approved Tier 1 dependency. The technology direction remains subject to Phase 3 architecture review.

## Open pilot decisions

| ID | Decision and evidence needed | Proposed owner | Blocks |
| --- | --- | --- | --- |
| P01 | Identify pilot, institutions and programmes, competent authority and affiliation or autonomy evidence. | Coordinator and registrar | Final policy profiles and authority routing |
| P02 | Confirm administrative delegations, approval segregation, multi-location scope and who maintains assignments. | Management and registrar | Role grants and operational approval |
| P03 | Confirm application documents, seat rules, eligibility and rounds, external allocation and verified enrollment rules. | Admissions and registrar | Final admissions baselines and enrollment |
| P04 | Confirm calendar, curriculum versions, course limits, workload, schedule resources and capacity exceptions. | Academic office and HODs | Academic and faculty policy acceptance |
| P05 | Confirm attendance formula and cutoff, corrections, appeals, permitted holds, examination eligibility and exemptions. | Academic and exam offices | Attendance and eligibility acceptance |
| P06 | Confirm grading, rounding, repeat attempt treatment, revaluation, result ownership, progression, graduation and external handoff formats. | Exam authority and registrar | Examination and award acceptance |
| P07 | Confirm authorized finance dependencies for admission, examinations and no-dues, including clearance and appeal rules. | Finance, admissions, exams and registrar | Automated holds and clearance exceptions |
| P08 | Confirm tariff approval, payment allocation, scholarship, reconciliation and refund policy applicable to the pilot, including cutoff and authority. | Finance | Financial policy acceptance |
| P09 | Confirm data purpose, document retention, audit access, parent data and evidence, rights and child-related handling. | Designated privacy and data authority | Handling of real data and parent access |
| P10 | Confirm measurable performance, accessibility, recovery and incident response targets and owners. | Technical Lead and operations | Technical acceptance target approval |
| P11 | Confirm external accounting interfaces, permitted simulated paths, cutover data quality and whether earlier school assets may be reused. | Technical Lead and data owners | Integration and migration scope |
| P12 | Confirm student and supporter views, consent or other applicable authority, notification templates and delegation expiry. | Registrar and privacy lead | Portal acceptance |

No institution-specific limits are presumed. A named approver, effective rule and evidence are needed before activation of a rule that affects seat offers, enrollment, marks, funds, credentials or access. Document the disposition, version and affected requirements for each decision. Approval of this package is the next review gate.

## Change history

| Version | Date | Change | Approval |
| --- | --- | --- | --- |
| 0.1.0 | 7 December 2026 | Recorded Phase 1 approval and established Tier 1 requirements index | Pending |
