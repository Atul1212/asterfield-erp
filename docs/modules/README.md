# Module directory

Twenty business modules plus Identity, Institution Masters and Public Website.

| # | Module | Hard prerequisites | Current delivery |
|---|---|---|---|
| 01 | [Identity & access](01-identity-access/README.md) | — | Account directory entry + Access certification (database demo) |
| 02 | [Institution masters](02-institution-masters/README.md) | 01 | Institution record + Academic term (database demo) |
| 03 | [Public website & content](03-public-website/README.md) | 01, 02 | Website page + Publication checklist (database demo) |
| 04 | [Admissions & CRM](04-admissions-crm/README.md) | 01, 02, 06 | Application + Eligibility check (database demo) |
| 05 | [Student information system](05-student-records/README.md) | 01, 02, 04, 06 | Student profile + Student certificate request (database demo) |
| 06 | [Academic structure](06-academic-structure/README.md) | 01, 02 | Course + Curriculum version (database demo) |
| 07 | [Course registration](07-course-registration/README.md) | 05, 06 | Course registration + Adviser decision (database demo) |
| 08 | [Timetable & resources](08-timetable/README.md) | 02, 06, 07 | Scheduled class + Timetable release (database demo) |
| 09 | [Attendance](09-attendance/README.md) | 07, 08 | Attendance register + Attendance correction (database demo) |
| 10 | [Learning & LMS](10-learning-lms/README.md) | 01, 07 | Coursework + Submission (database demo) |
| 11 | [Examinations & results](11-exams-results/README.md) | 06, 07, 09, 12 | Assessment result + Marks moderation (database demo) |
| 12 | [Fees & scholarships](12-fees-scholarships/README.md) | 02, 05 | Fee invoice + Scholarship award (database demo) |
| 13 | [Finance & accounting](13-finance-accounting/README.md) | 02, 12 | Fee receipt + Bank reconciliation (database demo) |
| 14 | [HR & payroll](14-hr-payroll/README.md) | 01, 02 | Employee + Monthly payslip (database demo) |
| 15 | [Library](15-library/README.md) | 02, 05 | Library loan + Library renewal (database demo) |
| 16 | [Hostel & mess](16-hostel-mess/README.md) | 02, 05 | Hostel bed + Meal plan change (database demo) |
| 17 | [Transport](17-transport/README.md) | 02, 05 | Transport pass + Route change (database demo) |
| 18 | [Procurement & assets](18-procurement-assets/README.md) | 02, 13 | Asset + Purchase order (database demo) |
| 19 | [Placements & internships](19-placements/README.md) | 05, 06 | Placement application + Placement offer (database demo) |
| 20 | [Student services](20-student-services/README.md) | 01, 05 | Student service request + Service resolution (database demo) |
| 21 | [Communication](21-communications/README.md) | 01, 02 | Notice + Delivery batch (database demo) |
| 22 | [Reporting & accreditation](22-reporting-accreditation/README.md) | 02 | Evidence report + Evidence export (database demo) |
| 23 | [Alumni & engagement](23-alumni/README.md) | 01, 05 | Alumni profile + Mentoring session (database demo) |

See [build order](../ROADMAP.md) for a valid implementation sequence. A folder number is a stable reference, so it does not always match its delivery order.

## Database acceptance flows

| Module | Office document | Review steps |
|---|---|---|
| 01 | Access certification | Submitted → Reviewed |
| 02 | Academic term | Draft → Active → Closed |
| 03 | Publication checklist | Draft → Reviewed → Approved |
| 04 | Eligibility check | Submitted → Verified |
| 05 | Student certificate request | Requested → Verified → Issued |
| 06 | Curriculum version | Draft → Approved → Published |
| 07 | Adviser decision | Requested → Reviewed → Recorded |
| 08 | Timetable release | Draft → Checked → Published |
| 09 | Attendance correction | Requested → Verified → Applied |
| 10 | Submission | Submitted → Reviewed → Returned |
| 11 | Marks moderation | Proposed → Reviewed → Applied |
| 12 | Scholarship award | Requested → Reviewed → Granted |
| 13 | Bank reconciliation | Unmatched → Checked → Matched |
| 14 | Monthly payslip | Draft → Approved → Posted |
| 15 | Library renewal | Requested → Approved → Applied |
| 16 | Meal plan change | Requested → Approved → Applied |
| 17 | Route change | Requested → Approved → Applied |
| 18 | Purchase order | Draft → Approved → Ordered → Received |
| 19 | Placement offer | Issued → Accepted → Joined |
| 20 | Service resolution | Proposed → Verified → Closed |
| 21 | Delivery batch | Draft → Queued → Simulated |
| 22 | Evidence export | Requested → Reviewed → Generated |
| 23 | Mentoring session | Planned → Confirmed → Completed |
