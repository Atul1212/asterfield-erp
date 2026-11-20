# Admissions demo handoff

The current flow stores enquiry and activity history in SQLite. It supports four statuses and timestamped changes. New follows to Reviewing or Closed; Reviewing follows to Contacted or Closed; Contacted follows to Closed. A user cannot reopen Closed in the demo. A new enquiry is separate from an application. The current reference is an enquiry ID and must never be treated as an offer or enrolment ID.

Production slice order: add programme and intake references from 06; retain a separate consent version; add assigned campus queue and duplicate detection; add applicant identity, submitted application and verified documents; then approve seat offer with lock and expiry. Accepted offers publish to 05 only after checks. Add idempotency for application/offer endpoints, private attachments and retention policy before using real data.

The browser signup action is exploratory. Marketing copy becomes official only after the publishing owner supplies approved dates and terms.
