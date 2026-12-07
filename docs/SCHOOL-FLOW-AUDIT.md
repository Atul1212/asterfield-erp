# School ERP connection audit

Scope: the unified local portal on port 4181, its PostgreSQL School workspace, the archived SQLite desks and the hosted school HTTP handlers. Live Render identity, live data and staff acceptance require separate verification.

| Connection | Verification | Result |
|---|---|---|
| Public class enquiry → review → admission | Submit PG enquiry, replay it, review, contact, create student and place in PG A | Verified on PostgreSQL 16. Enquiry moves to Admitted in the same transaction as student and placement. |
| Admission → placement → class roster | Campus and class checks, roll uniqueness and admission-date cutoff for unmarked days | Verified by HTTP integration and SQLite regression. Existing saved attendance retains its snapshot. |
| Student record → future placement → current timetable | Give Class 8 pupil a Class 9 placement next academic year | Current profile and timetable still use Class 8. The upcoming assignment remains in class history. |
| Class → subjects → timetable | Link assigned faculty and a campus room, edit the period, and retry a stale or conflicting schedule | The student sees the linked resources. Overlap and stale revisions return 409. Unmapped imported periods preserve their source labels. |
| Teacher membership + assigned section → attendance/marks | Mark complete roster, enter grade, request another section, revoke access | Assigned section works. Cross-section operations and revoked access are blocked. |
| Attendance and assessment → parent profile | Save teacher marks and attendance, read as linked parent | Parent sees linked child records only. Marks display their original year and section. |
| Student → fees → receipt → balance | Create invoice, charge and receipt as Accounts, replay and attempt overpayment | Duplicate request replays. Overpayment blocked. Parent and Admin balances use persisted paise. |
| Faculty joining record → account → assigned class | Create linked profile, read own profile, try another employee ID | Own record and assigned classes shown. Cross-profile access and internal joining notes are restricted. |
| Department settings → enabled modules | Disable Attendance or Fees, try API direct, restore | Hidden data and denied write paths return when toggled back on. Classroom and child links still apply. |
| Local school workflows | Local login and enquiry to placement, attendance, subject, period and mark test | SQLite compatibility demo remains independently linked. Tests do not imply parity with the PostgreSQL role preview. |
| Remaining legacy modules | Review their registered source and smoke-test record links | Library, transport and school reports use the PostgreSQL record. Legacy desks such as HR/payroll, procurement, hostel and alumni still have separate datasets. |

## Daily school operations checkpoint

| Owner | Workflow and acceptance condition |
|---|---|
| Registrar | Create PG–12 sections from approved year and section codes. Existing sections retain their IDs. Confirm class, roll and admission date before creating the student. |
| Identity administrator and registrar | Provision actual campus memberships with the institutional identity provider. Link existing accounts from class and student screens. Verify teacher scope, parent-child links, and the student's one-to-one login. Confirm a disabled role module stays disabled in its departments. |
| Class teacher | Load a dated roster, mark all students, then save. Reload after a concurrent edit. Changes to saved marks require a reason and store the previous and new values with the actor. |
| Academic registrar | Review saved draft scores, publish with a reason and verify a parent and student can see them. Reopen with a reason before changing published scores. Existing results with marks retain visibility during migration. |
| Admissions desk | Review and contact applicants using its own campus role. Record a reason before closing an enquiry. Registrar retains final placement and admission approval. |
| Library and transport desks | Open and close assignments using the linked student name and section. Each desk sees its own service records. Neither desk receives fees, guardian contacts, grades or documents. |
| Accounts | Compare issued invoices, receipts, reconciliations and refunds to the opening balance and bank records. Sign off the paise totals before enabling collection. |
| Registrar and services staff | Approve a withdrawal or Class 12 graduation. Confirm historic placement and attendance remain visible, current rosters exclude the student, transport is closed, and accounts and library items remain accessible. |
| Payroll, registrar and Accounts | Use three operators to prepare, approve, and record a completed bank payment. Compare net pay to the approved worksheet and verify the linked employee can see only their own paid records. |
| Infrastructure and school owner | Apply migrations and runtime grants, restore the backup into an isolated database, and run the workflows on Render with actual school accounts. Verify operating hours, expected traffic and rollback with the hosting team. |

## Remaining production work

The PostgreSQL School workspace now records effective-dated section transfers and exits, links timetable periods to faculty and room records, and tracks monthly payroll approval and payment evidence. The release still needs a production database restore rehearsal with school data, institutional sign-in, approved mappings for old timetable labels, payroll reconciliation, and staff acceptance. The legacy register's HR and hostel datasets still need migration decisions. Statutory payroll calculations, bank disbursement, and automated fee settlement/refund execution require the school's providers and operating rules. See [School ERP rollout](SCHOOL-ERP.md#production-rollout).

## Repeat the verification

Run `npm test`. To exercise the same school APIs on the actual engine, set `ASTERFIELD_CUTOVER_TEST_URL` to an isolated local PostgreSQL 16 URL and run `node --test tests/school-postgres.test.mjs`. Provide `ASTERFIELD_BROWSER_MODULES` to include the mobile browser checks. The test uses synthetic profiles, limited database permissions and signed-in session cookies.
