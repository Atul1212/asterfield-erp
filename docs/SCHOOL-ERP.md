# Asterfield School ERP

The local school workspace covers Playgroup, Nursery, LKG, UKG and Classes 1–12. A school section is scoped by campus and academic year. The starter school year runs April to March and includes A and B sections. Admin can add sections and years in Student records. Roll numbers are unique within each section.

## End to end workflow

1. A parent chooses a class on the public site and submits an enquiry. The admission office moves the enquiry through Reviewing to Contacted.
2. A Super Admin selects **Admit to a class**, confirms the student and guardian details, and assigns a section and roll number. The enquiry reference is linked once to the student. Direct student admission is also available.
3. **Classes and sections** opens each class roster. Admin can add subjects, weekly periods by teacher and room, and assessments by term. The timetable rejects overlaps for the class, teacher or room.
4. **Attendance** loads the selected section's registered roster. An attendance role can mark Present, Absent, Late or Excused. Saved daily rosters remain tied to the original section.
5. Student records show the latest placement, year-by-year class history, timetable, attendance, assessment marks and the existing fee ledger.

Use the local SQLite portal. The four named starter students placed in Class 8 A are synthetic examples. Unplaced legacy profiles retain their existing record and fees. The old college snapshot remains accessible under Legacy demo charts while the school desks are rolled out.

## Hosted school cutover

The hosted school workspace uses PostgreSQL 16 and the institutional OIDC session. Follow [production identity setup](PRODUCTION.md) to provision institution, campus, and the initial registrar. Teacher accounts use the `faculty` campus role and parents use the `parent` role. Baseline `accounts` membership can record invoices, charges and receipts. An active campus membership alone does not provide a teacher's class or a parent's child records.

1. Use the migration owner's `DATABASE_URL` and run `npm run migrate`. Back up both SQLite files consistently while the local school app is stopped, including committed WAL data. Set `ASTERFIELD_SOURCE_FROZEN=true` in the migration shell and stage those backups using `node src/db/stage-legacy.mjs ABSOLUTE_ACCESS_DB ABSOLUTE_COLLEGE_DB TARGET_CAMPUS_UUID`. The output includes the batch UUID. The importer requires one source campus and a destination that has no existing school workspace.
2. Run `node src/db/import-school.mjs BATCH_UUID REGISTRAR_ACCOUNT_UUID` for a dry run, verify row counts and paise totals, and rerun with `--apply` to commit. The importer leaves login credentials out. Original legacy records that have no school equivalents, plus legacy audit evidence, remain in restricted staging.
3. Apply the identity runtime grants and `psql -v ON_ERROR_STOP=1 -v runtime_role=erp_runtime -f production/school-grants.sql` as the owner. The service's `DATABASE_URL` should use the limited runtime role. Enable `ERP_SCHOOL_WORKSPACES=true` on Render. To enable public enquiries, set `ERP_PUBLIC_SCHOOL_CAMPUS` to the migrated campus UUID after confirming the public enrolment intake. Deploy using `npm start`.
4. Verify `/readyz`, sign in with the registrar at `/portal`, and open **School ERP**. On a class page grant a teacher account UUID and on a student page link a parent account UUID after the school verifies the relationship. The account needs its active matching membership before a grant. A revoked grant takes effect on the next request.
5. Verify a teacher can read, mark attendance and record assessment scores for only the assigned section. Verify a parent can read only linked children, including their timetable, attendance, marks and fee history. The hosted academic and financial screens use the normalized school tables. Local demo authentication is separate from this flow.

The integration test `tests/school-postgres.test.mjs` runs a synthetic import and the hosted HTTP routes using database-backed session cookies and restricted runtime grants. Set `ASTERFIELD_CUTOVER_TEST_URL` to an isolated loopback PostgreSQL 16 database to run on the real engine. Set `ASTERFIELD_BROWSER_MODULES` to the bundled Node modules folder to include headless Chrome checks.
