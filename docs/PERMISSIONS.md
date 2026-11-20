# Permissions and scope

Real enforcement begins in Module 01 and flows through every command and query. Treat rights as a combination of an action, a relationship and a data scope. Use deny by default.

| Role | Scope | Typical allowed operations |
|---|---|---|
| Visitor | Published campus content only | Browse pages; submit a consented enquiry |
| Applicant / student | Owned application or student identity plus active enrolment | Submit or read application, classes, attendance, invoices, published results |
| Guardian | Consented relationship to named student and permitted views | Read specific records according to consent and policy version |
| Faculty | Assigned offering or approved department duty | Class material, roster, entry of attendance and assigned marks |
| Admissions officer | Assigned campus and intake | Review enquiry/application, do document checks, prepare offer |
| Registrar / admissions approver | Campus, intake or department as assigned | Approve offer, activate or amend student enrolment |
| Exam cell / moderator | Assigned exam and moderation duty | Freeze candidate set, validate and publish results |
| Fee operator / finance approver | Scoped finance unit plus privilege | Issue fees, approve controlled refunds, post and reconcile |
| Service desk and departmental staff | Assigned queue or branch/resource | Own service, library, residence and transport operations |
| Institution admin | Institution membership and config scope | Manage campuses, reference data and delegated roles |
| Auditor | Explicit institution/campus and approved export purpose | Read recorded decisions and constrained evidence reports |

Sample action names include `users.invite`, `admissions.enquiry.review`, `attendance.mark`, `exams.result.publish` and `fees.refund.approve`. Permanent admin bypass is excluded. Sensitive actions such as grade release, privilege grants and refunds have a distinct reviewer. An initiator cannot approve their own request. Log role grant/revoke, export, publish and correction with actor, scope and reason.

Required checks for each module: no session, wrong tenant, wrong campus when applicable, wrong role, wrong assignment or object ownership, revoked session and privileged action with missing approval. Apply equivalent checks to list results, bulk edits, aggregates, exports, background jobs and download URLs.
