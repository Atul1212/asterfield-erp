# Local Super Admin and dynamic permissions

Run this test only with fictional data. The fixed OTP is for local verification.

In PowerShell in this project folder, set a first-run password without writing it into a file:

```powershell
$env:ASTERFIELD_ADMIN_PASSWORD = Read-Host 'First-run Super Admin password (at least 12 characters)' -MaskInput
npm.cmd run dev:access
```

Open http://127.0.0.1:4173/portal. The first Super Admin normally receives `AD10001`. Use the password you chose and enter `112233`. Older databases migrate the original username automatically, and `superadmin` remains a compatibility login alias. Stop the server with Ctrl+C. Clear the process environment with `Remove-Item Env:ASTERFIELD_ADMIN_PASSWORD`. Later startups use the saved password. Use `PORT` to select a different port if needed.

The local server binds to loopback. It uses `data/local-access.sqlite` for accounts, grants and audit and `data/college-access.sqlite` for the separate sample workflow. These are ignored by Git. Sessions and OTP challenges expire and are cleared on restart. Keep the first Super Admin password available; ordinary password requests cannot recover that privileged account.

1. As Super Admin, create a role with any name, such as Intake Coordinator. Select actions. Write access includes read access for that module.
2. For managed accounts, select an ID series to generate the login and copy the temporary password for private handoff. It expires after 24 hours and the user must replace it after password and OTP verification. Accounts start with no role. A series names a login only and does not assign access.
3. For self-service signup, the person chooses a username and password. A pending account gets no access. Super Admin reviews identity, approves or suspends the account and assigns appropriate roles. Multiple roles combine their allowed actions.
4. For forgotten passwords, the user sends a request. After checking identity, Super Admin issues a replacement temporary password. Reset and suspension revoke current sessions. The console records recent account, role and login activity.
5. Open Admissions or Attendance using an assigned account. The API checks each supported permission from the current role assignments, so editing or removing an assignment changes subsequent requests immediately.
6. Open **Login ID series** to change future prefixes and serial numbers or add your own. The defaults include AD, STU, FACT and EMP. Edit or allocate a new ID from an account’s **Update login ID** form. It preserves the underlying account and permission links, revokes sessions and retires the old ID.
7. **ERP modules** lists all 23 workstreams with their delivery status. **Institution masters** lets Super Admin create, edit and archive campuses and departments, plus institution-wide or campus-scoped academic years. Active years with overlapping dates are rejected. Each successful master edit records its previous and updated values with the actor. These records do not yet drive student enrolment, timetable rosters or campus-scoped authorization.

## Original 4181 records

- Open the 23 original workbenches from the ERP modules sidebar. School workspace has its own explicit shortcut. Existing `#legacy/module-NN` bookmarks also open the original workbench.
- The original SQLite student register supplies the 4181 dashboard and module links. **Review student identity mappings** identifies conflicting IDs and records explicit, audited links to School workspace profiles. Verify the identity and campus against source records before confirming a link. Shared IDs alone do not establish a match.
- Confirming a Module 04 offer requires a class section and roll. The profile, placement and application status commit together. A failed placement leaves the offer unchanged.
- In **Access management → Student and class access**, link only the students and sections the account needs. Ordinary student record and teacher attendance rights are limited to those links. Give **Access all student records allowed by assigned modules** only to explicitly authorized campus-wide staff. Grant **Issue charges and post receipts for permitted students** to accounts staff who need to edit the existing ledger.
- Load a dated attendance register before saving it. Corrections require the current revision and a reason. The correction history records the actor and previous and new marks.
- A document with a changed source can be reopened from its original database register. Review the source and replacement values before confirming. The replacement references the cancelled document.

The fixed OTP is for local testing. Render uses its institutional OIDC and PostgreSQL configuration. Real school account linking, data mapping and production acceptance remain separate deployment steps.

## Digital files and faculty management

- Open the student profile or **Module 14 → Faculty management** to see a private document checklist. Add PDF, JPEG or PNG files up to 3 MB. Several documents can share a category. Use **Replace this file** to retain the previous version, and review new uploads as verified or rejected. Student grants use the existing student scope and are separate from fee and class grants.
- Add staff records in the original Module 14 register, then complete the employment profile in Faculty management. Assign **Access own linked staff profile, attendance, leave and paid payslips** before linking an active staff login. Staff can see their own record and request leave. HR staff can manage profiles, documents and attendance. Corrections preserve the previous attendance mark and a reason.
- Leave uses calendar days and a configurable annual paid-leave allowance. A separate reviewer approves or rejects the request. Approved dates appear in the same month's work attendance summary.
- Payroll preparation, approval and payment have separate capabilities. The original Module 14 payslip posts earnings and deductions into the journal. A different operator records the completed bank payment and clears the salary payable entry. Payment references are recorded manually. Staff self-service shows paid payslips.
- The local workflows store files and operational records in the original 4181 SQLite database. The hosted PostgreSQL deployment requires a separate rollout, including protected backups, document retention and file scanning.

## Campus overview

The Super Admin lands on the dated campus snapshot. **ERP modules** opens the sample directory. Select a module for its chart and incoming and outgoing data flows. Select a data point, then a source record to inspect its details. **Access management** continues to work with real local SQLite accounts. The [fixture handoff](../fixtures/README.md) explains export and future module seeding. See the [Module 01 verification record](modules/01-identity-access/local-verification.md).
