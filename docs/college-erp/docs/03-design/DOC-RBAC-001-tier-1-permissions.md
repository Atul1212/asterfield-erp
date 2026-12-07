# Tier 1 role permissions and record scopes

Document ID **DOC-RBAC-001** · Version **0.1.0** · **Draft for approval** · 7 December 2026

A grant identifies an action, authorized records, organizational scope, validity dates and approver. Roles are proposed job responsibilities. The pilot maps actual titles and authority to them. Coverage across multiple departments needs explicit authorized scope. A campus is a location within the institution.

| Role | May view | May create or update | May approve or release | Scope and limits |
| --- | --- | --- | --- | --- |
| Institution or access administrator | Organization records and assigned grant evidence | Propose org setup and scoped access changes | Delegated low-risk scopes only if approved | No self-grant or implicit access to payroll, documents, marks or finance |
| Policy or access approver | Assigned policy and privilege requests | Return or request corrections | Publish policies or approve grants in delegated scope | Separate actor on elevated grants and designated policy approvals |
| Auditor or control reviewer | Scoped historic decision evidence, approved exports | Record audit findings as authorized | Audit closure only if separately delegated | Read-only on operational records |
| Admissions Officer | Assigned applications and minimum fee outcome | Create or correct application assessments and offers for review | Routine step only if separately delegated | Assigned programmes, rounds and intake |
| Document verifier | Assigned application documents | Record verification decision and reasons | Verify within assigned document scope | No selection override or unrelated documents |
| Selection authority | Verified applications, seats and eligibility evidence | Return recommendations for revision | Approve allocation, exception and offer | Designated programme, round and seat authority |
| Registrar Operator | Student/enrollment record and minimum committed evidence | Propose enrollment, change, correction, clearance and awards | Operational recording within grant | No independent award approval |
| Registrar Approver or awarding delegate | Authorized lifecycle evidence and packet | Return for correction | Decide lifecycle changes and award action only within delegation | External awarding authority remains authoritative |
| HOD or Academic Planner | Department curriculum, roster, room and teaching workload | Propose offering, roster, timetable and allocation | Within separate explicit delegation | Cannot approve a cross-department exception merely through their local role |
| Academic Approver or Attendance Reviewer | Scoped academic and attendance evidence | Return corrections | Publish assigned schedules or approve attendance corrections according to role | Separate actors for controlled corrections under approved policy |
| Instructor or substitute | Current assigned class roster, dates and timetable | Submit class attendance and permitted course assessments | Submit assigned work for review | No writes outside assigned course, component or effective dates |
| Exam Operator or Invigilator | Assigned exam runs or sittings and candidate facts | Schedule assigned sittings or record incidents within assigned responsibilities | Submit for review | No mark entry or release from invigilation authority alone |
| Assigned Examiner or Moderator | Assigned attempts and assessment components | Enter or review marks according to assignment | Moderator approves assigned moderation steps | No release without designated result-publishing authority |
| Exam Publishing Authority | Approved run and its evidence | Return for correction and authorize supersession | Release eligibility or results within delegation | No grading override by publication permission alone |
| Fee Operator or Cashier | Scoped charge, invoice and payment data | Prepare charges or record permitted receipt evidence | Submit for review | Refund approval and evidence reconciliation need separate grants |
| Finance Approver or Reconciler | Scoped financial cases and related evidence | Resolve authorized exceptions or reconcile evidence by grant | Approve authorized finance actions only under the designated role | Actors required to be independent under the approved approval matrix |
| Relationship Reviewer | Assigned relationship case and authority evidence | Return, expire or revoke case | Approve specified data categories and delegation dates | No unrelated record browsing through reviewer role |
| Applicant, Student | Own applicant or student records permitted at current lifecycle stage | Submit own allowed forms, payments and requests | Own acknowledgement only | No access to staff queues or unreleased results |
| Parent or authorized supporter | Explicitly delegated data category for a named student | Only separately approved permitted actions | Own acknowledgement when delegated | Revocation, expiry and data category checks apply to every surface |

## Enforcement requirements

- Deny by default. Check scope and ownership at point of use for reads, writes, exports, downloads, searches, counts, and linked records. A hidden UI control is insufficient.
- Re-evaluate revoked grants and ended relationships for subsequent access. Prevent bulk or cross-department expansion through indirect links. Separate normal role assignment, sensitive approvals and institution-wide privileges.
- Log who operated, which role and scope applied, who approved delegation, and any permitted temporary escalation. Emergency access is an unresolved pilot policy and requires explicit evidence and post-review before enablement.
- For pilot acceptance, verify same-role cross-department isolation, one supporter with two separately authorized students, expired substitutes, self-approval denial, and attempted access to unreleased marks and restricted student documents. See [common acceptance gates](../05-quality-and-security/DOC-AC-001-tier-1-acceptance.md).

## Change history

| Version | Date | Change | Approval |
| --- | --- | --- | --- |
| 0.1.0 | 7 December 2026 | Initial role and record scope requirements | Pending |
