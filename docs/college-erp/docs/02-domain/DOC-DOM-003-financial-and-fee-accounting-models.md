# Financial and Fee Accounting Models

| Field | Value |
| --- | --- |
| Document ID | DOC-DOM-003 |
| Version | 0.1.0 |
| Status | Draft |
| Date | 25 November 2026 |

## Research methodology

Reviewed a UGC refund circular, RBI payment failure instructions and an official 2026–27 fee schedule. Traced transaction events against admission, exam and clearance decisions. Financial controls below are proposals for validation with the institution's finance owner.

## Findings

### Source-backed boundaries

| Source and date | Classification and applicability | Finding |
| --- | --- | --- |
| [UGC Fee Refund Policy for Academic Session 2025–26, 27 October 2025, UGC circular hosted by Central University of Rajasthan](https://curaj.ac.in/sites/default/files/UGC%20Fee%20Refund%20Policy%202025-26.pdf) | Regulatory circular for addressees and applicable admissions cycles. The notice references continuation of the preceding policy until a replacement, and includes a specific 2025 cutoff. | Preserve the circular and edition applied to each admission cycle. Obtain written confirmation of the latest applicable circular and applicable dates before approving refund logic. The 2026–27 cutoff remains unverified in this review. |
| [RBI circular on failed transactions and customer compensation, 20 September 2019](https://rbi.org.in/Scripts/NotificationUser.aspx?Id=11693) | Regulatory instructions for authorized payment systems and participants within the circular's scope. Timing varies by payment rail and failure scenario. | Maintain separate failed transaction, bank reversal and college-initiated refund cases. Verify current instructions and provider agreements before establishing timing for student communications. |
| [IIT Bombay academic fee structure for on-roll UG students, Autumn Semester 2026–27](https://acad.iitb.ac.in/files/Final%20SignedFee%20circular%202026-27.pdf) | Institutional example for listed programmes, cohorts and fee categories. | Supports separate tuition, exam and registration charges, differences by cohort and category, and distinct hostel fee handling. |

### Fee and accounting journey

| Operation | Data and ownership | Controls and exceptions to validate |
| --- | --- | --- |
| Schedule and bill | Accounts maintains a term and programme tariff, fee heads and due dates. Admissions or academics supplies cohort and registration milestones. Record admission, tuition, semester, exam, hostel and transport charges by owning office as appropriate. | Confirm approval chain and effective dates. Separate deposits, receivables, and accounting classification. Collect late fees or blocked eligibility only under applicable policy. |
| Scholarships and concessions | Sponsor, welfare office or finance records award, funding source and effective terms. | Track verified award vs anticipated sponsor funds, precise allocation, approval and reversal. |
| Installment and partial payment | Accounts records plan, due date, amount due, payment allocation and remaining balance. | Resolve allocation order, late fee rules, overpaid balances, expired installments and authorized waivers. |
| Payment attempt and receipt | Payer starts attempt. Gateway or cashier supplies evidence. Accounts issues receipt after verified payment as defined by the institution. | Use distinct references for attempt, payment, receipt, settlement and refund. Test pending, failed, duplicate, delayed success and paid-but-unmatched. Reissue copies with the original reference or use auditable void or reversal. |
| Settlement and reconciliation | Reconciler compares gateway settlement, bank statement and receipts, including net settlements and gateway deductions. | Route unmatched payments, timing gaps, disputed charges, duplicate settlement and chargebacks for review. Preserve prior postings. |
| Withdrawal, refund and reversal | Admissions or registrar records cancellation. Finance validates policy, amounts and approvals, then initiates or records refund and checks settlement. | Record requests and approvals, distinguish initiated and settled, handle failed refund and preserve offsets and original references. |
| Outstanding dues and no-dues | Finance reports approved balance and exceptions. Library, hostel or transport clear their own service liabilities when policy calls for them. | Verify which holds are permitted, who releases them, audit stale or contested data and allow authorized interim clearance if approved. |

### Cross-office decisions

An accepted offer can create a fee obligation while the application remains separate from enrollment. When an institution permits a deposit, concession, sponsor undertaking or provisional enrollment, store the approved payment or exception evidence and resolve it on confirmation. Avoid closing seats or issuing IDs based on an unverified gateway redirect. Admissions and finance must reconcile late payments arriving after expiry, canceled admissions, duplicate payments and refunds.

Academic examination eligibility combines academic facts and approved rules. Accounts returns an evidence-backed fee clearance separately from academic attendance, enrolment and attempt history. Enable any financial hold only after the institution confirms its applicability and lawful basis. Show the reason, owner, effective date and review path. For graduation, the awarding authority decides how approved financial and service clearances enter its review.

For simulated payment adapters, demonstrate a verified success, failed and pending cases, a duplicate event, settlement mismatch, chargeback and refund. Compare student ledger, receipt and reconciliation reports for consistency. The accounting basis, journal mapping, statutory treatment, routing and institutional financial authority require approval.

## Sources

- The UGC circular, RBI circular and IIT Bombay signed fee schedule are linked with effective cycles or dates above. No pilot chart of accounts, tariff, refund approval matrix or provider contract was available.

## Assumptions

Multiple charge sources and partial settlement are candidate supported cases. The accounting policy and any applicable statutory treatment remain pending.

## Unresolved questions

Who approves fees, late charges, concessions, write-offs and refunds? Which receipts or journals go to an external accounting system? What is the legally approved examination or graduation hold policy? What current refund circular, account codes, payment instruments and installment rules govern the pilot?

## Change history

| Version | Date | Change | Approval |
| --- | --- | --- | --- |
| 0.1.0 | 25 November 2026 | Initial Phase 1 research draft | Pending Product Architect review |
