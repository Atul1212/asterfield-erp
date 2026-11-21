# Student profile and fee ledger contract

## Canonical ownership

Module 05 owns the stable student ID, identity links, enrolment status, campus, department, programme and profile change history. Module 12 owns fee plans, invoices, charge lines, concessions and student balances. Module 13 owns verified payment posting, allocation, reconciliation and accounting exports. The profile screen reads from these owners and does not recalculate balances from a manually edited total.

The current local SQLite prototype keeps student, invoice, charge and payment tables together to demonstrate the connection. Its seeded fee categories split each pre-existing sample bill into illustrative tuition, facilities and student service lines. The original sample receipts lacked a payment mode, so their method is shown as **Not recorded**. A new manual payment requires a date, method and unique reference.

## Director and student view

- Identity and enrolment. Stable student ID, account link, current campus, department, programme, status, admission date, contacts and guardian relationship.
- Academic timeline. Admissions application, offer and acceptance, enrolment history, course registrations, timetable, attendance, assessments and results. Each record keeps its original term and programme version.
- Financial timeline. Fee plan version, invoice, component charges, approved concession or scholarship, due dates, verified payments, allocations, receipts, reversals, refunds and current balance.
- Services. Library, hostel, mess, transport, placement and service requests link by student ID.

The account ID and student ID are distinct. A login rename never changes the student ID. A transfer or graduation adds a dated transition and preserves historical academic and financial references.

## Financial invariants

An invoice balance equals issued charge lines minus approved concessions, allocated payments and valid reversals. A payment must never silently exceed the outstanding balance. Repeated provider callbacks or manually repeated transaction references must produce one allocation. Corrections use adjustment or reversal records with actor, reason and approval. Issued documents and receipts are immutable; a later correction references the original. Financial totals and exports must reconcile to Module 13.

The local prototype currently supports positive charges and manual payment posting with an overpayment guard and unique method/reference pair. It does not yet implement a fee plan, concession, scholarship, refund, reversal, payment gateway verification, immutable receipt document or accounting reconciliation. These are required before using it to collect real college money.

## Access and handoffs

Admissions creates a student only after accepted offer verification. Module 01 maps the account to the resulting student ID. The student sees only their own record. A guardian sees permitted fields only when consent and relationship are active. Faculty sees roster and academic fields for assigned sections. Finance officers see financial data for their assigned campus; controlled adjustments and refunds require a separate approver. Super Admin oversight and exports are audited.

The local profile and fee editor is restricted to Super Admin while these campus, ownership and approval checks are still being built. Module 02 campus and department records, Module 04 offer acceptance and Module 06 programme versions must become authoritative references before production enrolment.

## Build and acceptance order

1. Connect accepted offer to a single student creation command with an idempotent offer ID.
2. Replace free-text campus, department and programme with active, versioned master references.
3. Add a dated enrolment timeline and role-scoped self-service views.
4. Introduce approved fee plans, invoice components, instalment dates and scholarship decisions.
5. Verify external payments, allocate exactly once, issue immutable receipts and reconcile Module 13.
6. Add adjustment, refund and reversal workflows with second approval and audit evidence.
7. Test duplicate offer replay, concurrent payment, stale profile revision, wrong student or campus, overpayment, archived reference and historical transcript retention.
