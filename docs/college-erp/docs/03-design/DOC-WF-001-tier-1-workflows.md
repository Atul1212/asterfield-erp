# Tier 1 workflows and cross-office handoffs

Document ID **DOC-WF-001** · Version **0.1.0** · **Draft for approval** · 7 December 2026

The state and handoff names below describe business behaviour. Each owner retains responsibility after handoff for correcting its own record. The receiving office acknowledges processing or returns an exception with reason, responsible party and next action. User-visible waiting states distinguish receipt from acceptance.

| Handoff | Producer → receiver | Trigger and minimum required evidence | Exceptions and resolution |
| --- | --- | --- | --- |
| H01 | ADM → all | Approved organization or policy version, owner, effective cohort or scope, authorization. | Conflicting or incomplete policy stays in review. Existing decisions retain their versions. |
| H02 | ADN → FIN | Accepted offer or approved admission milestone, applicant reference, approved charge context, deadline. | Expired or amended offer goes to an exception. Repeated handoff keeps the same charge obligation. |
| H03 | FIN → ADN | Verified settlement or approved exception, obligation reference, amount or waiver coverage, time and reason. | Pending and late settlement route to review. Reversal creates a correction for admissions, with no silent seat release. |
| H04 | ADN → SIS | Approved admission and identity evidence, applicable clearance, accepted programme, intake and decision version. | Duplicate returns existing enrollment. Identity or authority conflict goes to registrar review. |
| H05 | SIS → ACA | Confirmed or permitted provisional enrollment, programme/cohort, enrolment effective date and authorized status. | Transfers, withdrawals and re-admission apply prospectively as approved. Preserve past records. |
| H06 | FAC → ACA, ATD, EXM | Approved academic assignment, teaching or exam authority, offering, responsible faculty, dates and scope. | Handle substitutions and expiration. EXM confirms its own assessment and invigilation assignments. |
| H07 | ACA → ATD and EXM | Published roster version, offering, date-effective course registration and term. | Corrections show prior roster. Missing or conflicting registration routes to academic review. |
| H08 | ATD → EXM | Approved attendance snapshot, rule version, cutoff, numerator and denominator, exception or appeal state. | Stale or revised summaries trigger review. Pending corrections remain visible as pending evidence. |
| H09 | FIN → EXM and SIS | Approved clearance where permitted, scope, reason, evidence reference, freshness and expiry. | Hold disputes route to finance and academic authority. An outstanding balance alone does not create a hold. |
| H10 | EXM → SIS | Authorized result version, course attempts, grade and credit outcomes, withheld flags, publication date and authority. | A superseding result queues progression reassessment. Previous decisions and inputs remain traceable. |
| H11 | SIS → awarding authority or recipient | Completion and applicable clearances, identity verification, reviewed award packet and authority records. | Track pending, rejected, corrected and accepted states. Capture external acknowledgement where applicable. |
| H12 | Owning offices → POR | Published state or permitted request outcome with subject identity, owning office, version and access classification. | Recheck access against the current role and relationship on every read or action. |
| H13 | All → notices and reports | Committed approved event or approved report snapshot, an as-of reference and authorized audience. | Failed notice queues for retry with no automatic replay of the business decision. Disputed totals route to the owning office. |
| H14 | SIS or ADN → FIN, ACA and POR | Approved withdrawal, deferral or cancellation with effective date, scope and recorded actor. | Downstream offices apply authorized corrections, closure or eligible refunds. Retain prior financial and academic history. |

## Exception rules

- A repeated handoff cannot create a second seat, enrollment, receipt, class mark or official result. Check both exact replay and concurrent competing requests.
- When an earlier outcome changes, preserve the original state and notify only affected offices. Enforce blocking, warning and escalation according to the approved decision owner's rule.
- Distinguish corrective action, appeal, termination and manual override. Record decision basis, approved evidence, and superseding action when applicable.
- A technical delivery failure leaves a visible pending handoff. Authorized retry preserves the initiating reference. Record success or rejection with proof. Where an external authority owns the result, acknowledge receipt separately from its final acceptance.

## Change history

| Version | Date | Change | Approval |
| --- | --- | --- | --- |
| 0.1.0 | 7 December 2026 | Initial office handoffs and exception workflow | Pending |
