# Module 01 production slice

1. Introduce Account, InstitutionMembership, RoleDefinition, RoleGrant and AuditEvent contracts. Identity is linked by provider issuer and subject; email is display data and can change. Scope references from Module 02 may start as test fixtures while the ownership contract is established.
2. Implement OIDC authorization-code flow with PKCE, provider issuer/audience validation, callback state/nonce and server-side session rotation. Renew sessions server-side, invalidate them on revoke or logout and require MFA for privileged actions. Select actual provider in deployment config after institution decision.
3. Implement a central policy service and enforce authentication and scopes before resource access. Server-authorized selection of active campus derives from membership, no client claim is accepted as authority.
4. Ship invite/revoke screens with single-use, expiry and hashed invite secrets, explicit role assignment scope, approval on elevated grants and audit IDs.
5. Gate credentials, institutional identity data and production cookies behind HTTPS and configuration validation. Keep demo role switching in local mode. Add integration evidence for expired, replayed, cross-scope and revoked invitations and sessions.

This doc plans the first module. The demo cookie routes are a separate prototype entrypoint.
