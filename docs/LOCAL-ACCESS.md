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

This slice uses the single-college sample admissions queue and one sample attendance roster. It does not enforce production campus or section assignments, create actual student profiles, send OTPs or email, or grant access to future modules. New roles are configurable now; a new permission must correspond to an action implemented and checked by a module. The Render production start command remains on its OIDC/PostgreSQL path. Before production adoption, replace the fixed OTP and add verified delivery, account recovery and institution/campus/record scope.

## Campus overview

The Super Admin lands on the dated campus snapshot. **ERP modules** opens the sample directory. Select a module for its chart and incoming and outgoing data flows. Select a data point, then a source record to inspect its details. **Access management** continues to work with real local SQLite accounts. The [fixture handoff](../fixtures/README.md) explains export and future module seeding. See the [Module 01 verification record](modules/01-identity-access/local-verification.md).
