# Asterfield ERP in Google AI Studio

## Import and sign in

1. Open Google AI Studio Build. Use **Add files → Import from GitHub**, authorize access to the private `Atul1212/asterfield-erp` repository, and choose `ai-studio-preview` if the import dialog offers branch selection. Confirm the imported Code view contains `src/db/ai-studio-preview.mjs` and this guide. If the importer uses the default branch, use your integration's branch selector or an authorized separate private import repository whose default branch contains this preview. Keep the live repository's default branch and deployment settings as configured.
2. In the server-side **Settings → Secrets** panel, set **`ASTERFIELD_PREVIEW_PASSWORD`** to your own unique 16–128 character password. This private preview uses one owner-controlled password for the listed demo identities. Restart the preview so the server reads the secret. Never reuse a live or local password.
3. The preview command is **`npm run dev`**. The preview is tested with **Node.js 22.23.5 and 24.12.0**. It uses the supplied `PORT` or defaults to **3000**, and listens on all interfaces inside the preview container. If AI Studio asks how to run the import, tell it to run this command and preserve the existing package scripts.
4. Visit **`/`** for the original school site or **`/portal`** for the login. Use your preview password and the demo verification code **`112233`**. If an embedded editor blocks the session cookie, open the app preview in its own browser tab and sign in there.

| Account | Preview access |
| --- | --- |
| `AD10001` | Original Campus Overview, 23 records and workbenches, student directory, faculty management and school administration |
| `ADM10001` | PostgreSQL-compatible school workspace registrar |
| `TCH10001`, `TCH10002` | Scoped teacher workspace for Class 8 A or 8 B |
| `PAR10001`, `PAR10002` | One authorized demo child each |
| `STU10001` | Linked demo student account |
| `ACC10001`, `ENQ10001`, `LIB10001`, `TRN10001`, `PAY10001` | Scoped school accounts, admissions, library, transport and payroll respectively |

### Reverse proxy origin

When a proxy preserves the preview's public Host, the server derives the same-origin boundary from it. If the portal opens but POST operations return an origin error, set **`ASTERFIELD_PREVIEW_ORIGIN`** to the actual **HTTPS app preview origin** and restart. Use the host serving the app with no path. The AI Studio editor address and your local 4181 address are separate from that origin. Open the app preview in a separate tab if needed to see its own URL. The application checks write origins and issues HTTPS-only, partitioned preview cookies.

### Demo data and hosting

Every server restart rebuilds temporary synthetic data. The original portal uses in-memory SQLite with 200 generated students placed in PG–12 sections, fees, recorded attendance and a sample student document, plus the existing sample register records and an example faculty profile and draft payslip. The School workspace uses isolated embedded PostgreSQL via PGlite and the same migrations and role seed as the local preview. Local database files, local passwords, uploaded records and your earlier session are not imported. The preview uses no external database, OIDC provider or Gemini API key.

Use synthetic data only. This is a single-owner demo workspace, including the fixed verification code and shared preview password. For lasting institutional data and actual user identities, use the existing production `npm start` path with managed PostgreSQL, OIDC and approved hosting. Leave preview secrets out of production.

Google documents the Build importer, server-side Node runtime and secrets in [Google AI Studio Build](https://ai.google.dev/gemini-api/docs/aistudio-build-mode).
