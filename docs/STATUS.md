# Implementation status

| Slice | Verified delivery or remaining work |
|---|---|
| Public website | Sample programme filters and detail dialogs, events, campus content and enquiry CTA |
| Demo access | Dynamic local roles, server-side session cookie, explicit API guards, linked role assignment before account creation or activation, ID series, OTP verification, reset and audit. See [Module 01 operating flow](modules/01-identity-access/college-operation.md). |
| Institution masters | Local editable campus, department and academic-year records with parent links, overlap checks, archive constraints and before/after audit history. Production owner service and other modules' live references pending. |
| Public website and content | Local SQLite-backed programme and event drafts, review, approval, publication, archive, revision history, public published-only API and published-programme enquiry validation. Production content service and campus or academic catalogue ownership pending. |
| Admissions | Local public enquiry linked to published programmes, retry-safe submission IDs, searchable and filterable staff queue, review notes, required closure reasons, legal transitions and activity history in SQLite. Applications, offers, campus/intake scope and enrolment provisioning pending. |
| Faculty | Assigned demo roster and date-based marks saved to SQLite. Class schedules and section assignment remain fixtures. |
| Students & accounts | Local SQLite student directory and profile editor, linked invoices, charge breakdown, manual payment mode/date/reference, calculated balance and profile history. Module 05 profile and Module 12/13 sample snapshot update together. Accepted-offer enrolment, scoped student self-service, fee plans, payment verification, refunds and accounting reconciliation pending. |
| College overview | Local Super Admin dashboard, linked sample records for 23 modules, interactive figures for each module, operational summaries for four local workspaces, student contact validation and JSON export. See the [fixture handoff](../fixtures/README.md). |
| Other modules | Module specifications and connected UI samples. Operational backend delivery is tracked per module. |
| Infrastructure | Local source and test fixtures. Managed PostgreSQL, production identity, file storage, deployment and migration are separate production work. |

Module 01 has a separate production entry point with OIDC sign-in, PostgreSQL sessions, campus-scoped membership reads and audit records. See [production deployment](PRODUCTION.md) for configuration and the staging verification gate. Delegated grants, invite redemption, privileged approval, provider MFA configuration, per-record scope enforcement and the business APIs of later modules remain production implementation work.

The [module workspace UI](modules/workspace-ui.md) provides four views for all 23 modules. The current demo includes office-specific work requests, review history, scoped browser persistence, record search and filtered exports. Each module still needs its authoritative business commands and live data service during backend delivery.
