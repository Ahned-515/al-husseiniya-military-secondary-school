# OAuth 2.1 Setup — Manual Gate

This guide is intentionally separate from code deployment. No Supabase project settings are changed by GitHub commits.

## Current implementation

The MCP server uses:
- `withOAuthProtectedResource()` to publish Protected Resource Metadata and the RFC 9728 authentication challenge.
- `withSupabase({ auth: "user", issuer: fromSupabaseUrl(SUPABASE_URL) })` to verify the caller's Supabase token and create a user-scoped client.
- Existing school authorization checks after authentication: trusted `app_metadata.role`, active staff account, and assigned attendance classes.

The MCP endpoint does not issue tokens. Supabase Auth is the authorization server.

## Required configuration before any deployment

1. Confirm the exact Supabase project and its Auth configuration with the school system owner.
2. Confirm the project's JWT signing key is asymmetric (ES256 or RS256). The Supabase server middleware rejects legacy HS256 tokens. Do not change signing keys on the live project without a separately reviewed migration and impact plan.
3. In a non-production Supabase project, enable the OAuth 2.1 authorization server.
4. Build and host the OAuth consent route on the approved school frontend. The screen must identify the requesting client, list requested permissions, offer approve/deny, and support later revocation. Set the Auth Site URL to that frontend origin.
5. Decide whether dynamic client registration is needed for the selected ChatGPT connection mode. Do not enable open registration by default; if enabled, require user approval and monitor/revoke unknown clients.
6. Set the server-side secret `MCP_AUTH_ISSUER` to the exact issuer URL, for example `https://<project-ref>.supabase.co/auth/v1`. Never commit this value if it identifies a private environment, and never place any secret key in this repository.
7. Provide `SUPABASE_URL` and a supported Supabase publishable key to the server runtime. Keep secret/service-role keys out of the MCP runtime unless a separately reviewed server-only requirement exists; this implementation does not need one.
8. Deploy only to an isolated test environment first. Verify discovery metadata, OAuth authorization-code + PKCE S256, issuer/audience validation, token expiry, refresh/revocation, role mapping, class scoping, and RLS.
9. Only after a separate approval, plan a production rollout. Never change the existing school website or database as part of this scaffold rollout.

## Important limitations

- OAuth server availability is a Supabase Auth capability that must be explicitly configured; this code does not enable it.
- A consent UI is required; Supabase redirects the user to the configured frontend route.
- Supabase's MCP guidance requires asymmetric JWT signing keys for the `@supabase/server` middleware.
- This repository does not yet contain the school consent UI or a revocation-management page.
- No student roster import, guardian linking, announcement publishing, attendance approval, or other write tool is enabled.
