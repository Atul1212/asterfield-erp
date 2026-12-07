# Asterfield School ERP

The local school workspace covers Playgroup, Nursery, LKG, UKG and Classes 1–12. A school section is scoped by campus and academic year. The starter school year runs April to March and includes A and B sections. Admin can add sections and years in Student records. Roll numbers are unique within each section.

## End to end workflow

1. A parent chooses a class on the public site and submits an enquiry. The admission office moves the enquiry through Reviewing to Contacted.
2. A Super Admin selects **Admit to a class**, confirms the student and guardian details, and assigns a section and roll number. The enquiry reference is linked once to the student. Direct student admission is also available.
3. **Classes and sections** opens each class roster. Admin can add subjects, weekly periods by teacher and room, and assessments by term. The timetable rejects overlaps for the class, teacher or room.
4. **Attendance** loads the selected section's registered roster. An attendance role can mark Present, Absent, Late or Excused. Saved daily rosters remain tied to the original section.
5. Student records show the latest placement, year-by-year class history, timetable, attendance, assessment marks and the existing fee ledger.

Use the local SQLite portal. The four named starter students placed in Class 8 A are synthetic examples. Unplaced legacy profiles retain their existing record and fees. The old college snapshot remains accessible under Legacy demo charts while the school desks are rolled out.

## Unified local portal

With the loopback PostgreSQL `asterfield_school_demo` database running, set `DATABASE_URL` for that database and run `npm run dev:school`. Open `http://127.0.0.1:4181/portal`. Set `ASTERFIELD_DEMO_PASSWORDS` to the existing demo account password map to retain those passwords between starts. Both the original local login and school demo accounts use the themed sign-in and the local OTP `112233`.

Use **School workspace** for PostgreSQL admissions, classes, student and staff records, and department module controls. The original 23 workbenches, dashboard and public enquiry intake use the 4181 SQLite register. The Super Admin can review explicit identity links from Campus Overview. The hosted portal uses the institutional sign-in flow below.

## School operations

- Original module URLs and their Records, Work queue and Connections tabs open the original workbenches. The `#legacy/module-NN` bookmarks also work. The explicit School workspace shortcuts open the PostgreSQL views.
- From a student's **Class history and timetable**, approve a same-year section transfer or next-year promotion with an effective date and reason. The student's ID stays the same. Attendance for a past date uses the roster that was in effect then. Saved attendance and marks remain linked to their original section. A transfer cannot move back across already recorded attendance.
- **Set up academic year** creates PG–12 sections from approved section codes. It preserves existing sections and their assignments. Class and profile screens list active campus accounts for teacher, parent and student linking. Students can read their own linked record. Department switches apply within the role's campus-wide limits.
- Attendance corrections require the latest roster version and a reason, with changes kept in the audit record. Newly entered assessment marks stay in draft until the registrar publishes them. Reopening results hides them from students and parents while staff make corrections.
- On a class page, create a campus room and assign an active faculty account to the section. Add a period using that faculty profile and room. The timetable rejects overlaps for the section, teacher or room. Use **Link legacy period** to resolve imported text labels against verified master records. Existing labels stay visible until a registrar maps them.
- On a student profile, approve **Withdrawal and graduation** with the first day the student should be off the roster and the decision reason. Graduation requires an applicable Class 12 placement. The action preserves earlier attendance, results and the fee ledger, closes active transport, and leaves outstanding library returns accessible.
- In **Payroll register**, the payroll desk prepares the employee's monthly salary using approved basic pay, allowances and deductions. A different registrar approves the entry. A third operator with the Accounts role records the completed bank payment and reference. Faculty can read their own paid salary records. The register calculates net pay and records the bank transaction after it happens. Statutory calculations and bank disbursement are handled by the school's payroll and banking processes.
- Assign `admissions` to enquiry staff, `librarian` to loan staff and `transport` to the route desk. These campus roles provide their own operating functions. Admissions staff can review and close enquiries. The registrar approves admission and placement. Library and transport staff see the campus directory and their own assignments without access to the admission file, exam scores or fee ledger.
- **Library loans** and **Transport assignments** open the same PostgreSQL student profile. Barcode uniqueness applies to open loans. A student can have one active transport assignment. Returning a book or ending an assignment retains its history. **School reports** shows current enrolment and open services.
- Student and faculty files accept PDFs up to 2 MB. The campus registrar needs both Documents and the matching records permission. Downloads are served as private attachments. Existing checklist references remain separate from file uploads.
- Accounts can match a non-cash receipt to a statement entry using its recorded reference and exact amount. They can also record a confirmed refund against a receipt, up to its remaining refundable balance. A refund reduces the net payment and increases the invoice balance. A provider integration, settlement feed and execution of money transfers require the school's merchant service.

## Production rollout

1. Confirm the target Render branch, institution/campus and the registrar's institutional sign-in. Keep the runtime database role separate from the schema owner.
2. Back up the target database and restore the backup into a scratch database. Reconcile enrolments, open assignments, document counts and paise balances. Retain the existing service commit and the database backup for rollback. Keep real records out of Git.
3. Run a dry-run import on the scratch database following the cutover procedure below. School admissions staff must approve the mapping and review unmatched legacy data. Confirm the attendance history with teachers and fee balances with Accounts.
4. Apply versioned migrations and runtime grants to the approved target before enabling `ERP_SCHOOL_WORKSPACES`. The readiness check validates migrations and runtime permissions for student links, attendance corrections, result publication, documents, payment review, timetable resources, student exit and payroll. Verify the deployed portal with actual registrar, teacher, student, parent, Payroll and Accounts identities. Confirm backup access and school acceptance before opening public admissions.

## Hosted school cutover

The PostgreSQL student admission file stores personal, guardian, emergency, previous-school, transport, support and document checklist fields. Admin can complete missing fields on imported profiles. Guardians see their child's normal academic and fee profile. The administrative admission file is restricted to the registrar.

The faculty directory supports joining records with an employee code, work contacts, department, employment and joining dates, qualifications, experience, emergency contacts and document statuses. Link an active faculty login to show that teacher's assigned sections and enable self-view. A teacher sees their own profile. Internal notes and verification fields remain with administration. The checklist records statuses and references. File uploads and payroll credentials have no fields in this screen.

The hosted school workspace uses PostgreSQL 16 and the institutional OIDC session. Follow [production identity setup](PRODUCTION.md) to provision institution, campus, and the initial registrar. Teacher accounts use the `faculty` campus role and parents use the `parent` role. Baseline `accounts` membership can record invoices, charges and receipts. An active campus membership alone does not provide a teacher's class or a parent's child records.

1. Use the migration owner's `DATABASE_URL` and run `npm run migrate`. Back up both SQLite files consistently while the local school app is stopped, including committed WAL data. Set `ASTERFIELD_SOURCE_FROZEN=true` in the migration shell and stage those backups using `node src/db/stage-legacy.mjs ABSOLUTE_ACCESS_DB ABSOLUTE_COLLEGE_DB TARGET_CAMPUS_UUID`. The output includes the batch UUID. The importer requires one source campus and a destination that has no existing school workspace.
2. Run `node src/db/import-school.mjs BATCH_UUID REGISTRAR_ACCOUNT_UUID` for a dry run, verify row counts and paise totals, and rerun with `--apply` to commit. The importer leaves login credentials out. Original legacy records that have no school equivalents, plus legacy audit evidence, remain in restricted staging.
3. Apply the identity runtime grants and `psql -v ON_ERROR_STOP=1 -v runtime_role=erp_runtime -f production/school-grants.sql` as the owner. The service's `DATABASE_URL` should use the limited runtime role. Enable `ERP_SCHOOL_WORKSPACES=true` on Render. To enable public enquiries, set `ERP_PUBLIC_SCHOOL_CAMPUS` to the migrated campus UUID after confirming the public enrolment intake. Deploy using `npm start`.
4. Verify `/readyz`, sign in with the registrar at `/portal`, and open **School ERP**. On a class page grant a teacher account UUID and on a student page link a parent account UUID after the school verifies the relationship. The account needs its active matching membership before a grant. A revoked grant takes effect on the next request.
5. Verify a teacher can read, mark attendance and record assessment scores for only the assigned section. Verify a parent can read only linked children, including their timetable, attendance, marks and fee history. The hosted academic and financial screens use the normalized school tables. Local demo authentication is separate from this flow.

The integration test `tests/school-postgres.test.mjs` runs a synthetic import and the hosted HTTP routes using database-backed session cookies and restricted runtime grants. Set `ASTERFIELD_CUTOVER_TEST_URL` to an isolated loopback PostgreSQL 16 database to run on the real engine. Set `ASTERFIELD_BROWSER_MODULES` to the bundled Node modules folder to include headless Chrome checks.
