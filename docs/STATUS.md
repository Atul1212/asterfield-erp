# Implementation status

| Slice | Verified delivery or remaining work |
|---|---|
| Public website | Sample programme filters and detail dialogs, events, campus content and enquiry CTA |
| Demo access | Four local roles with server-side session cookie and explicit API guards. Production identity pending. |
| Admissions | Create enquiry, live admin queue, scoped search/filter, legal transition and activity history in SQLite. Applications, offers and enrolment provisioning pending. |
| Faculty | Assigned demo roster and date-based marks saved to SQLite. Class schedules and section assignment remain fixtures. |
| Students & accounts | Role workspace, sample schedules and fee records. Live payment and student-level grade/attendance histories pending. |
| Other modules | Specs and contracts only. See the catalog for the exact status. |
| Infrastructure | Local source and test fixtures. Managed PostgreSQL, production identity, file storage, deployment and migration are separate production work. |

Module 01 now has a separate production entry point with OIDC sign-in, PostgreSQL sessions, campus-scoped membership reads and audit records. See [production deployment](PRODUCTION.md) for configuration and the staging verification gate. The demo remains available for development. Next deliver delegated identity administration, Institution Masters and Academic Structure before integrating real Admissions.
