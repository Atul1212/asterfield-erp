# College sample records

`campus-demo.json` is the versioned source for the Super Admin's read-only campus snapshot. Open **ERP modules** and choose a module to see its sample records and dependencies. A student's page links back to related bills, registrations, attendance and services. The working local admissions and attendance queues have separate databases.

## Reuse when building a module

- Select `modules["NN"].records`. Each row has a stable fixture ID, title, status and typed module-specific fields. `links` contains related fixture IDs. Daily attendance has the list of present student IDs. The module catalog describes the owning module's dependencies.
- Money uses integer paise, dates use ISO calendar dates and class times use local campus time. Mobile numbers use `+91` followed by ten digits. The registered teaching group supplies the attendance denominator. Posted receipts link to bills and bills link to students.
- Use the fixture ID as an external seed key scoped by dataset and module. Map it to the module's internal primary key, then resolve links through that mapping. Some examples link in both directions across modules. Seed owners first or resolve the relationships in a second pass. Keep seed loading repeatable by enforcing uniqueness on the external key.
- Identity samples describe people and roles. Provision test credentials separately through the identity service.
- Editing a demo student's contact stores the change in the current browser for that local admin. **Export demo data** downloads the complete dataset with those edits. Preserve the exported file to reuse them from another browser or a later module build. Live authorization, fee postings and operational records use their own services.

The sample snapshot is dated 20 November 2026 and contains 171 records across 23 modules. Each module figure computes its values from these records. Charts support drill-down by role, stage, date, balance, room, route or other relevant fields. The chart tests verify that each selectable group leads back to its records. The repository tests check module coverage, link integrity, roster membership, contacts and bill reconciliation. When adding the operational backend for a module, also test importing the dataset twice and reconciling its results to the sample.
