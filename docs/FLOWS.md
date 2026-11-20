# Flowcharts

## Application boundaries

```mermaid
flowchart LR
    Public["Public college website"] --> API["REST API and scoped authorization"]
    Portal["Student, faculty, admin and accounts portals"] --> API
    API --> Identity["01 identity and 02 institution context"]
    API --> Services["Module application services"]
    Services --> DB[("PostgreSQL with module-owned records")]
    Services --> Vault[("Private document store")]
    DB --> Outbox["Transactional outbox worker"]
    Outbox --> Notifications["21 notifications"]
    Outbox --> Reports["22 reporting projections"]
    Outbox --> Downstream["Other module handlers"]
```

## Current working demo

```mermaid
sequenceDiagram
    participant V as Website visitor
    participant S as Local Node API
    participant D as SQLite
    participant A as Admissions admin tab
    V->>S: POST /api/enquiries
    S->>D: Insert enquiry and history in one transaction
    D-->>S: Commit
    S-->>V: Reference and New status
    S-->>A: Admissions event without personal data
    A->>S: GET /api/enquiries
    A->>S: PATCH enquiry with expected current status
    S->>D: Check transition and append history
    S-->>A: Saved state or 409 for stale version
```

## Planned student lifecycle

```mermaid
flowchart TD
    A["03 Programme page"] --> B["04 Enquiry and application"]
    C["06 Published curriculum and intake"] --> B
    B --> O["04 Verified offer acceptance"]
    O --> E["05 Create student and enrol once"]
    E --> F["12 Issue fees and verify payments"]
    F --> G["13 Journal and reconcile"]
    E --> R["07 Register courses"]
    C --> R
    R --> T["08 Publish timetable"]
    R --> L["10 Classwork and assessment"]
    T --> H["09 Attendance for assigned offering"]
    R --> Q["11 Freeze exam eligibility"]
    H --> Q
    F --> Q
    Q --> X["11 Marks, moderation and results"]
    X --> S["20 Clearance and certificates"]
    S --> AL["23 Alumni invitation after graduation"]
```

A verified payment is a separate business occurrence. Configure whether it is required for enrolment confirmation before the target intake. The first production baseline issues an invoice after enrolment activation. Exam eligibility reads historical snapshots of registration, attendance and fee policy, not whichever values happen to be current at result time.

## Source values and consumers

| Fact | Owner | How it reaches the next module |
|---|---|---|
| Published programme version | 06 Academics | 03 website and 04 admissions query/cached published projection |
| Accepted offer | 04 Admissions | Event contains intake and programme version; 05 creates one linked enrolment |
| Enrolment activation | 05 Records | Event to 12 for invoice creation; 07 can query active status |
| Course roster | 07 Registration | Query for permission checks; change event for 08, 09, 10 |
| Session and room | 08 Timetable | Published version read by 09; wording/notification feed to 21 |
| Attendance for eligibility | 09 Attendance | 11 reads scoped summary, freezes rule and data version |
| Paid allocation | 12 Fees | 13 reconciles accounting; 11 queries fee clearance if configured |
| Graduation and clearance | 05 and 20 | 20 checks contributing clearance owners; 05 publishes graduation to 23 |
