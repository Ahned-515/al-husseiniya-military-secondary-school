# OAuth 2.1 Setup — Manual Gate

This guide is intentionally separate from code deployment. No Supabase project settings are changed by GitHub commits.

## Current implementation

The MCP server uses:
- `withOAuthProtectedResource()` to publish Protected Resource Metadata and the RFC 9728 authentication challenge.
- `withSupabase({ auth: "user", issuer: fromSupabaseUrl(SUPABASE_URL) })` to verify the caller's Supabase token.
- A dedicated `chatgpt-school-read` Edge Function for the two read-only school operations. It independently calls Auth `getUser()`, resolves trusted `app_metadata.role`, checks active staff status and class assignments, and only then reads school data.

The Edge Function uses the server-only `SUPABASE_SECRET_KEYS` value inside the Supabase runtime because the class catalog and some school tables have no end-user RLS policies. This key is never placed in the MCP runtime, browser, GitHub, or model-facing responses. Keep the function's JWT verification enabled.

Supabase OAuth scopes such as `openid`, `email`, and `profile` describe identity claims; they are not school permissions. The Edge Function's role and assigned-class checks are the school authorization boundary. Do not treat OAuth consent alone as permission to access every school record.

The isolated browser UI under [consent-ui](./consent-ui/README.md) uses Supabase JS `2.121.0` for consent decisions and user grant management. The MCP server's pinned `2.57.0` dependency is separate and is not used by the browser pages.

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

These pages remain prototypes and are not deployed as the authorization route. They load the existing public `supabase-config.js` and use the same default Supabase browser auth storage key as `portal.js` when hosted under the school site origin. If signed out, they link to `portal.html?tab=login`; after signing in, the user returns to the consent page and retries. The portal login code itself is unchanged, and no automatic `next` redirect is assumed. The hosted route and end-to-end session behavior still require a non-production test.

Supabase also publishes a prebuilt Next.js OAuth Consent block. That block assumes an existing Next.js authentication app and login route; the current school site is static, so this branch keeps the prototype framework-free rather than importing a Next.js application into the production site.

## Required configuration before any deployment

1. Confirm the exact Supabase project and its Auth configuration with the school system owner.
2. Confirm the project's JWT signing key is asymmetric (ES256 or RS256). Do not change signing keys on the live project without a separately reviewed migration and impact plan.
3. In a non-production Supabase project, enable the OAuth 2.1 authorization server.
4. Configure a consent route on the approved test frontend and verify the login route returns to the original relative consent URL. Never accept an external `next` URL.
5. Ensure the consent and grants pages use the same Supabase project and browser auth storage key as the signed-in portal.
6. Decide whether dynamic client registration is needed for the selected ChatGPT connection mode. Keep it disabled by default; if enabled later, require approval and monitor/revoke unknown clients.
7. Set the server-side secret `MCP_AUTH_ISSUER` to the exact issuer URL, for example `https://<project-ref>.supabase.co/auth/v1`. Never commit private environment values or any secret key.
8. Configure `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the MCP server runtime. Configure the Supabase Edge Function runtime with its standard `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEYS`, and `SUPABASE_SECRET_KEYS` values. Do not copy the secret key into the MCP server.
9. Keep Edge Function JWT verification enabled. Test invalid/expired tokens, non-staff users, inactive staff, staff without attendance permission, staff with empty class assignments, cross-class access, malformed dates, oversized request bodies, and reports exceeding the row ceiling.
10. Deploy only to an isolated test environment first. Verify discovery metadata, OAuth authorization-code + PKCE S256, issuer/audience validation, token expiry, refresh/revocation, consent approval, consent denial, expired authorization requests, already-consented requests, and user grant revocation.
11. Apply `20261228190000_chatgpt_mcp_rate_limits.sql` in an isolated test project before deploying the Edge Function. The function calls an atomic database RPC that permits 60 class-list calls or 30 attendance reports per authenticated user per 60-second window and fails closed if the RPC is unavailable. Add gateway-level IP/abuse controls before public exposure.
12. Only after a separate approval, plan a production rollout. Never change the existing school website or database as part of this scaffold rollout.

## Important limitations

- OAuth server availability is a Supabase Auth capability that must be explicitly configured; this code does not enable it.
- The consent UI prototype does not provide a login system or grant school roles.
- User grant revocation is implemented in the prototype; an administrator-wide OAuth client management screen is not.
- The rate-limit migration has not been applied to any project; the limiter is inactive until the migration is applied.
- The Edge Function and MCP server have not completed an end-to-end OAuth handshake in a test project.
- No student roster import, guardian linking, announcement publishing, attendance approval, or other write tool is enabled.
- CI type checks and unit tests do not establish ChatGPT connectivity.
