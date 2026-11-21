# College module workspaces

The local Super Admin portal has four views per module. **Insights** computes figures from source records and opens the records behind each data point. **Records** supports search, status filtering, sorting and CSV export of the current result. **Work queue** opens the module's office form, records its referenced entity and moves the request through that office's review stages. **Connections** shows design dependencies, counts incoming and outgoing record links, and opens linked examples.

The campus homepage includes the attendance trend, a student-by-day register and cumulative collections. The student overview reconciles registrations, marked classes, receipts against bills, and unresolved service requests for one student. Search workspace accepts a name, record ID or module title and supports Ctrl/Cmd K and arrow-key navigation.

## Navigation and overview charts

The Super Admin sidebar groups all 23 catalog entries by department. Opening a module or a linked sample record expands its group and marks the owning module. The module directory is also accessible from the parent link.

On Campus overview, point to or tap a date on either trend chart to see its source records. Keyboard users can focus a plot and move between dates with the arrow keys, Home or End. Attendance compares matching weekdays across calendar weeks. Fees switches between daily receipts and cumulative collections and lists every posted receipt for the selected date. The attendance matrix filters by student, day and mark. Selecting a student-journey stage shows the matching records for the displayed intake. Related module buttons in the activity map move its focus to that module.

## Data boundary for the next module build

| Operation | Local implementation | Production handoff |
|---|---|---|
| Load or refresh the campus snapshot | `loadOfficeSnapshot()` calls the signed-in Super Admin snapshot endpoint. The fixture supplies 23 module groups, stable record IDs, typed fields, relationships and a snapshot date. | Provide an authorized projection from the owning module services. Return resolved links and the same field meanings, money units and date conventions. Source adapters can be migrated one module at a time. |
| Load office work | `list(moduleId)` returns a persisted queue or derives initial examples from that module's eligible source records. | Query the signed-in user's permitted campus, record and module scope. |
| Submit a work item | `create(moduleId, input)` validates the source record, category, detail and due date. Fee adjustment requests require a positive INR amount within the outstanding balance. | Revalidate against current balances and permissions within the owning service transaction. Persist the canonical event and its actor. |
| Advance the review | `advance(moduleId, itemId, expectedRevision)` checks the previous revision in an IndexedDB transaction and appends actor, time and stage history. | Apply server-side transition rules and authorization. Reject stale revisions and support idempotent command retries. |
| Export for the next build | **Export demo data** includes the source snapshot, saved demo contacts and all module work queues. Register CSV uses the current search and status filter. | Use external seed IDs scoped to dataset and module. Preserve source relationships, review history and monetary units when importing test data. |

The frontend repository interface is in [office-data.mjs](../../public/office-data.mjs). The record fields, office responsibilities, action types and review stages are specified in [module-workflows.mjs](../../public/module-workflows.mjs) and the [workbench](../../public/office-workbench.mjs). Reuse these together with each owning module's README during implementation.

Demo work persists in the current browser, dataset and Super Admin account. Completing a review updates the work queue. Actual postings such as fee waivers, attendance corrections, user grants or a room allocation belong to the corresponding backend command. The existing local account, institution, admissions and attendance operations retain their own persistence and access checks.
