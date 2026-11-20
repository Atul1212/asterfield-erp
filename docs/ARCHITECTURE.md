# Architecture

Asterfield models a college with one institution and multiple campuses. A tenant is an institution. A campus belongs to a tenant. Departments, postings and permissions may be campus-scoped. Store durable IDs for references; display codes can change. Separate Person, Account, Student and Enrolment so a student can return, transfer or enrol in more than one programme.

## What runs now

Browser-native HTML, CSS and JavaScript modules serve the public website and role demo. Node.js 24 provides the HTTP server, demo session store and SQLite driver. The server writes enquiries and activity in one transaction, publishes same-origin Server-Sent Events after commit, and serves a read API to refresh the admin view. Attendance saves a complete configured demo roster by date. Frontend data access goes through public/ui.mjs and named endpoints. This first build requires no third-party install.

## Production direction

| Layer | Technology and decision |
|---|---|
| Public website | Next.js App Router with React and TypeScript, with server-rendered pages for discoverability and programme/event routes. Migrate once content and the shared UI contract are stable. |
| Portal | React and TypeScript on the same web origin. Keep separate public and signed-in layouts and block search indexing of internal routes. |
| Domain API | NestJS modular monolith with exported application interfaces, separate from the web presentation. REST /api/v1 and generated OpenAPI client. |
| Storage | Managed PostgreSQL with migrations, typed IDs and row-level security as defence in depth. Private object storage for uploaded documents with metadata in PostgreSQL. |
| Identity | OIDC through the institution’s provider or managed identity service, opaque server-side sessions, MFA for privileged staff, reviewed emergency access. |
| Jobs | Start with a PostgreSQL transactional outbox and a separate worker process. Add Redis/BullMQ for scheduling or throughput when operationally justified. |
| Deployment | Docker, managed runtime and database, built artefacts from CI, isolated preview/staging/prod, OpenTelemetry-compatible logs, metrics and traces. |

References: [Next.js App Router](https://nextjs.org/docs/app/getting-started), [NestJS modules](https://docs.nestjs.com/modules), [PostgreSQL row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html).

## Ownership and migration rules

- Each module owns writes and invariants for its tables. Module interfaces return only required fields; reporting reads from projections. No shared mutable business JSON blob or cross-module table writes. A foreign key can enforce references for a shared lifecycle with an explicit owner and deletion contract.
- Derive institution and campus context after session validation, then check record scope and action. If using PostgreSQL RLS, exercise policies with the restricted app role and transaction-local claims. Separate the migration role from the runtime role.
- Use unique business keys plus explicit idempotency on offer acceptance, enrolment, invoice issuance, payment callbacks and event consumption. Use row locks or a conditional version update on shared capacity and state changes.
- Store UTC timestamps and money as integer minor units with ISO currency. Convert display times using campus timezone. Preserve frozen rule versions for admission, fees, attendance, eligibility, marks and payroll.
- Run approved migration scripts with a dry-run report, counts, totals, duplicate rules and rollback rehearsals. Do not import the demo database to production. Recreate demo catalogue rows from reviewed seeds using stable mappings.
- Keep credentials and PII out of fixtures, Git, event envelopes and logs. Restrict export and attachment access. Build retention, audit and deletion decisions with institutional owners before taking production data.
- Deploy each vertical slice behind a permission-aware flag. Apply expand/backfill/switch/contract for schema changes. Define and test backup restoration, event replay and alerting before adopting live users.
