# School ERP connection audit

Scope: the local SQLite school demonstration on port 4181, the PostgreSQL school preview on port 4182, and the earlier college demo modules. The hosted school API has a separate data model and uses campus memberships. Live Render, institutional identity and production data were outside this verification run.

| Connection | Verification | Result |
|---|---|---|
| Public class enquiry → review → admission | Submit PG enquiry, replay it, review, contact, create student and place in PG A | Verified on PostgreSQL 16. Enquiry moves to Admitted in the same transaction as student and placement. |
| Admission → placement → class roster | Campus and class checks, roll uniqueness and admission-date cutoff for unmarked days | Verified by HTTP integration and SQLite regression. Existing saved attendance retains its snapshot. |
| Student record → future placement → current timetable | Give Class 8 pupil a Class 9 placement next academic year | Current profile and timetable still use Class 8. The upcoming assignment remains in class history. |
| Class → subjects → timetable | Define Mathematics, schedule period and retry conflicting slot | Period appears for the student. Overlap returns 409. Room and teacher labels are still text rather than published timetable resources. |
| Teacher membership + assigned section → attendance/marks | Mark complete roster, enter grade, request another section, revoke access | Assigned section works. Cross-section operations and revoked access are blocked. |
| Attendance and assessment → parent profile | Save teacher marks and attendance, read as linked parent | Parent sees linked child records only. Marks display their original year and section. |
| Student → fees → receipt → balance | Create invoice, charge and receipt as Accounts, replay and attempt overpayment | Duplicate request replays. Overpayment blocked. Parent and Admin balances use persisted paise. |
| Faculty joining record → account → assigned class | Create linked profile, read own profile, try another employee ID | Own record and assigned classes shown. Cross-profile access and internal joining notes are restricted. |
| Department settings → enabled modules | Disable Attendance or Fees, try API direct, restore | Hidden data and denied write paths return when toggled back on. Classroom and child links still apply. |
| Local school workflows | Local login and enquiry to placement, attendance, subject, period and mark test | SQLite compatibility demo remains independently linked. Tests do not imply parity with the PostgreSQL role preview. |
| Remaining legacy modules | Review their registered source and smoke-test record links | 23 demo registers still have their own demo dependencies. Library, transport, reports, alumni and other legacy desks have no migration bridge into the PostgreSQL school profile. |

## Remaining production work

The PostgreSQL School workspace now records effective-dated section transfers and promotions, links library and transport records to the student, stores restricted PDF attachments, and supports bank statement matching and refund recording. A synthetic PostgreSQL 16 trial verified these relationships and restored new workflow records from a backup. Legacy-only office desks still need approved mapping to real school data. Automated provider settlement/refund execution, the production database migration, institutional OIDC configuration and school staff acceptance remain rollout dependencies. See [School ERP rollout](SCHOOL-ERP.md#production-rollout).

## Repeat the verification

Run `npm test`. To exercise the same school APIs on the actual engine, set `ASTERFIELD_CUTOVER_TEST_URL` to an isolated local PostgreSQL 16 URL and run `node --test tests/school-postgres.test.mjs`. Provide `ASTERFIELD_BROWSER_MODULES` to include the mobile browser checks. The test uses synthetic profiles, limited database permissions and signed-in session cookies.
