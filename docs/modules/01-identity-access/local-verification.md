# Module 01 local acceptance · 21 November 2026

## What passed

| User action | Evidence |
|---|---|
| Sign in with an approved ID, password and local OTP | Browser reached Campus overview. API tests rejected a wrong OTP and a replayed challenge. |
| Request an account, approve it and assign a custom role | API tests exercised pending and approved accounts, changed grants during a session and checked read/write permissions separately. Browser created an Admissions desk role and assigned it to a new student account. |
| Issue and change a temporary password | Before the mandatory password change, the protected API denied access. Reset and suspension invalidated existing sessions. |
| Generate, change and retire login IDs | Tests covered AD, STU and FACT series, prefix changes, duplicate IDs and signing in after renaming an account. |
| Open the college overview and inspect the 23 modules | The snapshot endpoint denied anonymous and ordinary accounts. Browser checks opened all 23 module figures, selected a point in each chart, followed its source record and returned to the module. Tested the mobile navigation and attendance chart separately. |
| Validate forms | Tested invalid mobile, email, reserved or blank role names, malformed series, impossible dates and end-before-start. Browser contact edits survived reload and exported in canonical format. |
| Review the separate production identity foundation locally | Embedded PostgreSQL tests exercised known memberships, campus filtering, replay rejection, logout and membership revocation with a simulated identity provider. |

Run the repository suite with `npm.cmd test`. For manual acceptance, start `npm.cmd run dev:access`, sign in, open **Access management**, create a role that only reads admissions, assign it to a test account and sign in as that account. Check that admissions opens and the college-wide snapshot and write actions are denied.

## Production sign-off still open

The production pilot needs a real provider login and verified MFA on the deployed service. Expiring single-use invitations, scoped grant management, second approval for privileged grants, privileged recovery and publication of membership-change events still require implementation and acceptance. The local fixed OTP and sample accounts belong to local testing. Record staging evidence before advancing the production sign-off.
