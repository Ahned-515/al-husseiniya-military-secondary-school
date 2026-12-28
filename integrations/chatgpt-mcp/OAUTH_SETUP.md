# OAuth 2.1 Setup — Manual Gate

This guide is intentionally separate from code deployment. No Supabase project settings are changed by GitHub commits.

## Current implementation

The MCP server uses:
- `withOAuthProtectedResource()` to publish Protected Resource Metadata and the RFC 9728 authentication challenge.
- `withSupabase({ auth: "user", issuer: fromSupabaseUrl(SUPABASE_URL) })` to verify the caller's Supabase token and create a user-scoped client.
- Existing school authorization checks after authentication: trusted `app_metadata.role`, active staff account, and assigned attendance classes.

The isolated browser UI under [consent-ui](./consent-ui/README.md) uses Supabase JS `2.121.0` for consent decisions and user grant management. OAuth consent management methods were added in the 2.77.0 SDK line. The MCP server's pinned `2.57.0` dependency is separate and is not used by the browser pages.

## Consent and grant-management behavior

The consent page:
1. Reads the `authorization_id` query parameter supplied by Supabase Auth.
2. Verifies that a signed-in Supabase user session exists.
3. Calls `supabase.auth.oauth.getAuthorizationDetails(authorization_id)`.
4. Displays the requesting client name, redirect URI, and requested scopes as text.
5. Follows Supabase's returned redirect URL when consent was already granted.
6. Calls `approveAuthorization()` or `denyAuthorization()` only after the user explicitly selects a button.
7. Validates that the returned redirect uses HTTPS, allowing HTTP only for localhost development.

The grants page:
1. Verifies the signed-in user with `getUser()`.
2. Lists only that user's grants with `getUserGrants()`.
3. Shows client name, requested scopes, and grant date.
4. Requires a confirmation prompt before calling `revokeGrant(client_id)`.
5. Refreshes the list after revocation. Supabase invalidates the client's active sessions and refresh tokens.

These pages are prototypes only. The school portal's actual sign-in route, return-to-`next` behavior, shared Supabase auth storage key, and hosting route have not been integrated or tested. Do not configure them as live routes yet.

Supabase also publishes a prebuilt Next.js OAuth Consent block. That block assumes an existing Next.js authentication app and login route; the current school site is static, so this branch keeps the prototype framework-free rather than importing a Next.js application into the production site.

## Required configuration before any deployment

1. Confirm the exact Supabase project and its Auth configuration with the school system owner.
2. Confirm the project's JWT signing key is asymmetric (ES256 or RS256). Do not change signing keys on the live project without a separately reviewed migration and impact plan.
3. In a non-production Supabase project, enable the OAuth 2.1 authorization server.
4. Configure a consent route on the approved test frontend and verify the login route returns to the original relative consent URL. Never accept an external `next` URL.
5. Ensure the consent and grants pages use the same Supabase project and browser auth storage key as the signed-in portal.
6. Decide whether dynamic client registration is needed for the selected ChatGPT connection mode. Keep it disabled by default; if enabled later, require approval and monitor/revoke unknown clients.
7. Set the server-side secret `MCP_AUTH_ISSUER` to the exact issuer URL, for example `https://<project-ref>.supabase.co/auth/v1`. Never commit private environment values or any secret key.
8. Provide `SUPABASE_URL` and a supported Supabase publishable key to the server runtime. Keep secret/service-role keys out of the MCP runtime unless a separately reviewed server-only requirement exists; this implementation does not need one.
9. Deploy only to an isolated test environment first. Verify discovery metadata, OAuth authorization-code + PKCE S256, issuer/audience validation, token expiry, refresh/revocation, role mapping, class scoping, RLS, consent approval, consent denial, expired authorization requests, already-consented requests, and user grant revocation.
10. Only after a separate approval, plan a production rollout. Never change the existing school website or database as part of this scaffold rollout.

## Important limitations

- OAuth server availability is a Supabase Auth capability that must be explicitly configured; this code does not enable it.
- The consent UI prototype does not provide a login system or grant school roles.
- User grant revocation is implemented in the prototype; an administrator-wide OAuth client management screen is not.
- Supabase's MCP middleware requires compatible JWT signing configuration; verify this in a test project first.
- No student roster import, guardian linking, announcement publishing, attendance approval, or other write tool is enabled.
- The current CI type-check and unit tests do not establish an end-to-end OAuth handshake or ChatGPT connection.
