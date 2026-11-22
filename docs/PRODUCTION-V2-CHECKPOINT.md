# Production upgrade checkpoint

Specification: Downloads/Asterfield-ERP-Production-Spec-v2.docx. Baseline: 305cec8. Current work remains in Phase 1 of 6.

## Verified progress

- Docker Desktop started and the isolated asterfield-v2-check Compose database is healthy on loopback port 55432.
- PostgreSQL 16 migration CLI and HTTP readiness tested against the isolated database. The migration runner serializes schema changes, checks checksums, and keeps existing hosted identity compatible.
- Composite foreign keys protect campus, program, batch, term, attendance, assessment and invoice relationships. The current app still uses its existing SQLite and hosted demo repositories.
- SQLite inventory is read-only and prints aggregate counts and paise totals. Existing local inventory contained 17 student rows and four invoices. Charges were 8,100,000 paise, payments 5,000,000 paise and the remaining balance 3,100,000 paise.
- Frozen SQLite staging preserves source IDs, revisions, workflow history and command rows in a separate owner-controlled PostgreSQL schema. Login password hashes are excluded. Imports are transactional and deduplicate by campus and source digest. No existing user data was written to PostgreSQL during verification. Foreign-key and staging tests use synthetic data.
- Hosted workspace staging captures entries, commands, history and operator assignments for a single institution and campus in a read-only PostgreSQL snapshot. It reconciles gross charges, granted awards, posted receipts and outstanding balances before accepting the batch. The test covers campus isolation, retry deduplication, history preservation and rejection of mismatched totals.
- Hosted conversion now imports admissions, students, invoices and receipts into normalized PostgreSQL tables. It preserves the legacy register identifiers and verifies gross charges, credits, receipts and outstanding totals before committing. A dry run rolls back. Reapplying a committed batch returns the existing conversion status.
- With `ERP_NORMALIZED_REGISTER=true`, existing hosted register API reads for modules 04, 05, 12 and 13 use normalized tables for converted campuses. Student edits use a revision-checked PostgreSQL update. Command replay and audit history still use the existing hosted API infrastructure. Admissions and finance mutations for converted rows are held until their normalized workflows are ready.
- The staged SQLite converter now imports enquiries, applications, student records, invoices, itemized charges and credits, and payment receipts. Academic conversion maps courses and classes to approved PostgreSQL masters, creates term registrations and reconciles offering counts. It imports both module 09 roll calls and legacy SQLite attendance statuses, including Late. Source rows and original audit history remain in restricted staging.
- For SQLite-converted campuses, modules 06–09 use normalized PostgreSQL reads. Existing courses, registrations and classes support revision-checked edits. Attendance supports roster reads and writes, verifies membership and campus scope, rejects stale edits and preserves locked sessions.

## Continue Phase 1

1. The inventory command is node src/db/stage-legacy.mjs ABSOLUTE_ACCESS_DB ABSOLUTE_COLLEGE_DB. To stage a frozen backup, pass the target campus UUID as argument 3 and set ASTERFIELD_SOURCE_FROZEN=true with the migration owner's DATABASE_URL.
2. Use the scoped mapping ledger in erp_cutover.entity_map for old and normalized IDs. Validate application program and intake, student batch and section, and invoice term per campus. The demo has free-text linkage and rows without required institutional attributes. Do not guess values or merge local login accounts with OIDC subjects by email.
3. Run `node src/db/stage-hosted.mjs INSTITUTION_UUID CAMPUS_UUID` with an authorized `DATABASE_URL` for an aggregate-only inventory. Add `--stage` and set `ASTERFIELD_SOURCE_FROZEN=true` to stage a frozen workspace in the same database as a migration owner. Existing production data has not been staged.
4. For a hosted cutover trial, provision the campus's real departments, programs, batches, sections and terms first. Prepare the registrar-approved mapping JSON below. Run `node src/db/normalize-hosted.mjs BATCH_UUID REGISTRAR_ACCOUNT_UUID ABSOLUTE_MAPPING_JSON` for a dry run. Freeze hosted workspace writes and use `ASTERFIELD_SOURCE_FROZEN=true` plus `--apply` to commit on a trial database.
5. Apply [normalized register runtime grants](../production/normalized-register-grants.sql) before enabling the environment flag. Trial on a test campus. Existing production data was not converted and live deployment was not performed.
6. Continue with normalized admissions and finance mutations, new academic record creation, attendance corrections after locking, retirement of the compatibility workspace and staged audit-history migration. Close Phase 1 after live mappings, trial and rollback verification.

### SQLite conversion and attendance

Use the same converter with `--sqlite` against the staged SQLite batch UUID. By default it performs a dry run. Use `--apply` and `ASTERFIELD_SOURCE_FROZEN=true` only for an approved frozen batch. The target campus needs academic masters and the compatibility tables from `production/operations.sql`. SQLite import requires a campus with no existing compatibility workspace to avoid overwriting another workspace. The approved registrar becomes its initial operator.

In addition to application, student and invoice maps, supply `academics.courses` as legacy course ID to approved course UUID, `academics.registrations` as registration ID to `{offeringId}`, `academics.classes` and `academics.rollCalls` as record ID to scheduled class UUID, `academics.legacyAttendance` as ISO date to `{classId}`, and `academics.legacyAttendanceStudents` as the old roster ID to legacy admission number. Approved classes must match the source dates and courses. Conflicting marks, unmatched students and capacity violations reject the transaction. An omitted student in a historical roll call remains unmarked.

The hosted `GET /api/attendance?institution=UUID&campus=UUID&session=SESSION_ID` reads the normalized session and registered roster. `PUT` on the same path takes `requestId`, `revision`, and a complete `records` list of `{studentId,status}`. A session ID is required because a date can have multiple classes. Use `GET /api/office/register` with the existing scope query to find module 09 session IDs.

The integration test `tests/sqlite-cutover.test.mjs` builds a synthetic frozen SQLite batch, stages it, converts it and exercises production HTTP handlers. Set `ASTERFIELD_CUTOVER_TEST_URL` to the isolated loopback PostgreSQL 16 test database to run against the actual server. Production data and Render activation still require approved campus mappings and cutover.

### Hosted mapping shape

The keys are legacy register IDs. The UUID values refer to previously approved academic master records. Include all applications, students and invoices from the batch. Email and mobile overrides are needed when the source lacks them. Student application and section links are optional, and a student application link must already exist in the source.

```json
{
  "applications": {
    "APP-ID": {"programId":"PROGRAM_UUID","intakeYear":2025,"email":"applicant@example.test","mobile":"+919000000000","category":"GEN"}
  },
  "students": {
    "STUDENT-ID": {"programId":"PROGRAM_UUID","batchId":"BATCH_UUID","semester":1,"admissionDate":"2025-08-01","guardianName":"Approved guardian name","guardianMobile":"+919000000000"}
  },
  "invoices": {"INVOICE-ID":{"termId":"TERM_UUID"}}
}
```

The end-to-end test can use real PostgreSQL by setting `ASTERFIELD_CUTOVER_TEST_URL` to an isolated loopback database and running `node --test tests/stage-hosted.test.mjs`. It creates synthetic records.
