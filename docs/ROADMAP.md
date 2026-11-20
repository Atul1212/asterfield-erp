# Build order and release gates

There are 23 modules. Dependencies and event consumers are documented for every module in the [catalog](modules/README.md). First deliver a small row of working behaviour across roles, verify it, then add a new module or capability.

| Stage | Ordered work | Gate to continue |
|---|---|---|
| P0 demo delivered | Public site, demo roles, SQLite enquiries and attendance, sample views and docs | Public enquiry becomes admin record; scoped denied path, status history and reload verified |
| P1 foundation | **01 Identity & access first** → 02 Institution masters → 06 Academic structure | Real login, server checks, cross-campus denial, audit, published programme version and reliable dev seed |
| P2 admissions pilot | 03 Website publishing → 04 Admissions decisions → 05 Student records → 12 Fees → 13 Finance; 21 basic delivery after 02 | A real intake in staging can publish a programme, take and verify an application, accept an offer, enrol once, allocate a verified payment and reconcile a receipt |
| P3 teaching | 07 Course registration → 08 Timetable → 09 Attendance → 10 Learning → 11 Exams | One department completes registration through published results. Modules 11 and 12 verify exact eligibility and fee contracts |
| P4 campus | 14 HR, 15 Library, 16 Hostel, 17 Transport, 18 Procurement, 19 Placements, 20 Student services | Each module has tenant-scoped signoff and shares only clearance or billing references |
| P5 history and scale | 22 Reporting and accreditation, then 23 Alumni; turn on consumer integrations as needed | Reports reconcile to source, approved data retention, traceable alumni opt-in and restore drill |

For P2, turn on 21 after P1 if the first pilot needs outbound notifications. A minimal 22 read model can ship early when a specific dashboard needs it. Moving an optional consumer earlier does not change data ownership.

## Module production gate

1. Read the module spec, upstream contracts and open decisions. Confirm the feature flag and trusted actor context.
2. Implement one vertical slice, including a migration, owner service, endpoint, portal screen and a seeded scenario.
3. Verify client and API behavior together. Test unauthorized callers, wrong tenant or assignment, empty state, invalid transitions and upstream outage. For material writes add duplicate/retry handling and reconcile the result.
4. Exercise outbox replays and authorization scope for exports. Roll back or disable the feature in staging before release.
5. Review with the relevant college role. Update architecture, contract schemas and status. Move to the next module only after its prerequisite behavior is present.

## Decide with the first college before production

Choose sign-in provider, campus model, institution roles, data and attachment retention, admissions seat and refund policies, academic/credit structure, payment and messaging providers, grading and eligible exceptions, regional language requirements, success/error thresholds and restoration targets. Treat the defaults in the demo as design assumptions only.
