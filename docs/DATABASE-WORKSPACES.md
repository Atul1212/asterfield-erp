# College database workspaces

The demo starts with 171 fictional source records, 68 work items and 23 office documents. Each module has a register, a linked work queue and an office document that can move through review. A campus operator can create records, search the module desks in the local portal, inspect links, record decisions and inspect the change history. The authoritative production login database is separate from the demo account directory.

## Local walkthrough

Run `npm run dev:access` and open the printed portal URL. Use the existing local administrator account. For a fresh database set `ASTERFIELD_ADMIN_PASSWORD` in the shell before starting. Open a module and choose **Manage database register**. The local database is `data/local-access.sqlite`. The directory, work queues and reviewed documents survive a browser or process restart. Local roles can grant view and manage permissions per module. Staff need view plus manage permission for writes. Cross-module writes require the downstream permission too.

Try **Library → Library renewal**. Advance the seeded request to Approved and Applied. The source loan now shows the new due date. In **Fees → Scholarship award**, grant the seeded ₹500 award. Isha's ₹20,000 bill, with ₹7,500 paid, now has ₹12,000 remaining. The student profile shows the scholarship separately. In **Admissions**, move an offer to Enrolled after supplying email, mobile and department. Follow the new student ID from the linked records.

Local changes previously kept in an individual browser's IndexedDB stay in that browser. The new shared queue begins with its database seed. Existing SQLite accounts, students and receipts are retained.

## Hosted demo on PostgreSQL

1. Follow [production identity setup](PRODUCTION.md) for TLS, institutional OIDC, schema, active accounts and campus memberships.
2. Choose a campus for synthetic records. Using the **schema owner** connection in `DATABASE_URL`, run `node production/seed-workspace.mjs INSTITUTION_UUID CAMPUS_UUID OPERATOR_ACCOUNT_UUID`. The command checks active membership, installs the operations schema, seeds the campus and grants that account access in one transaction. Re-running retains existing records. Repeat for a second operator to approve finance, purchasing, payroll and examination documents.
3. From an owner psql session run `psql -v ON_ERROR_STOP=1 -v runtime_role=erp_runtime -f production/operations-grants.sql` against the same database. Replace the example runtime role with the actual service role. Continue using the limited runtime role for the web service.
4. Set `ERP_DEMO_WORKSPACES=true` on the Render service and redeploy with the existing production start command. Sign in at `/portal`, select the campus workspace and open its registers. Verify that another campus or an unassigned account cannot open it.
5. Confirm that a second browser session sees an approved change. Inspect a record's history. For a financial check, issue a fee component, post a manual receipt, then read the student's fee statement and reconcile the receipt.

## Persistence and boundaries

Both adapters run each command and its downstream effects in one database transaction. Request IDs prevent duplicate posting on a retry. Revision checks reject edits to stale records. SQLite serializes writers. PostgreSQL serializes operations per campus, checks the operator grant and keys each row by institution and campus. The local student and fee screens use their existing ledger. Hosted demo records live in the erp_operations schema.

Each module's office document and its acceptance scenario are listed in the [module directory](modules/README.md). A simulated message batch records delivery counts without sending SMS or email. Bank reconciliation checks an entered statement reference and amount. Posted demo payroll calculates net pay. The finance journal derives balanced debit and credit lines from invoices, receipts, scholarship awards, posted payroll and received purchases. Live bank verification, actual salary disbursement, institution-specific grading and payroll rules, gateway refunds, external delivery providers and accreditation formats need their own integrations and college sign-off. Local website publishing, identity administration and faculty roster screens retain their existing services. A change to a demonstration account or website register is never an actual credential grant or a public website deployment.

## Verification

`npm test` exercises the local API, SQLite reopen, document lifecycle for all 23 modules, linked balances, duplicate and stale writes, and the PostgreSQL schema and campus isolation through PGlite. Staging with a real OIDC provider, managed PostgreSQL, multiple concurrent clients and the college's approved rules remains a deployment gate.
