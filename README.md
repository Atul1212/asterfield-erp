# Asterfield College ERP

Local first build for a fictional multi-campus college. The public college site and four role workspaces run from one Node process. The first database-backed flow connects a public admissions enquiry to the admin queue.

## Run locally

For institutional sign-in and campus membership setup, see [production deployment](docs/PRODUCTION.md). The local demo instructions below are for development.

For username/password and OTP testing with a Super Admin and custom roles, see the [local access guide](docs/LOCAL-ACCESS.md).

Install Node.js 24.12 or a newer 24.x release. In this folder:

```bash
node --version
npm run dev:local
```

Open http://127.0.0.1:4173 for the college site or http://127.0.0.1:4173/portal for the portal. No package install is needed. Use Ctrl+C to stop the server. Use a different port by setting the PORT environment variable before starting.

Use fictional names and email addresses. The role selector grants demo access without checking credentials, so keep this server on localhost. Scope checks are included at the API for protected demo operations. The real identity system is Module 01.

## Try the connected flow

1. Open the public site and choose a programme. Click **Enquire about this programme**, enter fictional details and submit. Keep the reference.
2. Open the campus portal as **Admin**. Go to **Admissions** and find the same reference. An open admin tab refreshes the queue when a new enquiry is committed.
3. Review the entry, move it to **Reviewing**, and reopen it to see its activity history. State survives reload and restart in `data/college.sqlite`.
4. Switch to **Faculty**, open **Attendance**, choose a date, mark all four students and save. Choose the same date again to load those marks.
5. Switch to **Student** or **Accounts** for scoped sample screens. Their course schedules, fee balances, directory and announcements are seeded display data. No payment takes place.

The programme list, events and static role cards live in `public/data.mjs`. Access sessions live in memory and expire after eight hours or with a server restart. SQLite and attachments, if added later, belong outside source control.

Run `npm test` for the integration checks. The tests use a separate temporary database and local server.

## Build the next module

- [Project architecture](docs/ARCHITECTURE.md) and [flowcharts](docs/FLOWS.md)
- [Module folders and dependencies](docs/modules/README.md)
- [Build order and release gates](docs/ROADMAP.md)
- [Permissions](docs/PERMISSIONS.md) and [API/event contracts](docs/INTEGRATION.md)
- [Current delivery and limitations](docs/STATUS.md)
- [Prompt for the next module](docs/NEXT-MODULE.md)

Source is arranged for a Git repository. The package includes the project files and docs. SQLite data and temporary reports are ignored. Connect the remote only when ready to share the project.

The [database workspace runbook](docs/DATABASE-WORKSPACES.md) covers all 23 module desks, local and hosted setup, approvals and verification.
## Google AI Studio preview

Import the `ai-studio-preview` branch and follow the [AI Studio setup guide](docs/AI-STUDIO-PREVIEW.md). On this branch, `npm run dev` starts the isolated preview. `npm run dev:local`, `npm run dev:access`, `npm run dev:school` and the production `npm start` retain their separate uses.
