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

Next production milestone: **01 Identity & access**, then **02 Institution masters** and **06 Academic structure**. Keep demo seed data isolated while introducing the production context. Update this file after each module check-in.
