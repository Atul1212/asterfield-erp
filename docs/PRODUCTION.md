# Production identity foundation

The production entry point currently provides institutional sign-in, active campus memberships, logout and readiness. The public college site and business workflows are still available via the local demo. The production service does not mount its demo endpoints.

1. Provision PostgreSQL and an HTTPS OpenID Connect confidential client. Register the exact callback `https://<erp-host>/auth/callback`. Configure MFA for staff in the identity provider before enrolling them. Verify the redirect and issuer discovery against the institution’s actual provider in staging.
2. Apply `production/schema.sql` within a transaction as the deployment schema owner. Provision a separate runtime role. Grant schema usage; SELECT on account, membership, campus and institution; SELECT, INSERT and DELETE on session and login_attempt; INSERT on audit. Do not grant runtime account or role provisioning rights.
3. Use an authorized database operator to provision an institution, its campuses, and an account by exact verified OIDC issuer and subject. Insert the active membership with the intended role and matching campus/institution IDs. Account or membership suspension takes effect on the next request. Before reactivation, clear any old sessions for that account.
4. Run `npm ci --omit=dev`, set `APP_ORIGIN`, `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, and `DATABASE_URL`, then run `npm start`. Set `PORT` as needed (default 8080). Use `DATABASE_CA_FILE` if PostgreSQL requires a custom trust root. Keep secrets in the deployment environment.
5. Put the service behind a same-host HTTPS reverse proxy, forwarding the external Host unchanged. Rate limit login and callback routes at the proxy and redact callback query strings from access logs. Schedule deletion of expired login attempts and sessions. Back up the database and rehearse restore in staging.
6. Verify successful sign-in, a blocked unassigned user, correct campus scope, logout and revocation against the real provider before rollout.

The service uses [openid-client authorization-code validation](https://github.com/panva/openid-client/blob/main/docs/functions/authorizationCodeGrant.md) with PKCE, state and nonce. The test suite exercises PostgreSQL SQL through PGlite and supplies a mock identity provider adapter. Institution management screens, invitations, delegated role administration, an MFA claim enforcement policy and business APIs remain later work.

## Render web service

Use `npm ci --omit=dev` as the build command and `npm start` as the start command. Render supplies the HTTPS origin and port. For a custom domain, set `APP_ORIGIN` to its HTTPS origin and register that host's `/auth/callback` with the provider. Add `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` and `DATABASE_URL` in the service's Environment panel. Apply the schema before deploying and use a PostgreSQL endpoint with a certificate that the service can validate. See [Render default environment variables](https://render.com/docs/environment-variables) and [web service port binding](https://render.com/docs/web-services#port-binding).
