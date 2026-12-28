# MCP server runtime

This is an isolated, read-only MCP server prototype. It authenticates each request with the caller's Supabase OAuth access token and forwards the narrowly defined read operation to a dedicated school Edge Function. The MCP runtime does not hold a Supabase secret/service-role key and does not access school tables directly.

## MCP server environment

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY` (public key; required for the internal Edge Function request)
- Optional `MCP_AUTH_ISSUER` (exact Supabase Auth issuer URL)

Do not commit environment files or credentials. The publishable key is not a secret, but keep runtime configuration out of source control.

## School Edge Function environment

The deployed `chatgpt-school-read` function uses the Supabase Edge Function environment:
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEYS`
- `SUPABASE_SECRET_KEYS`
- Optional `SCHOOL_ACADEMIC_YEAR` (defaults to `2026/2027`)

The secret key is used only inside the Edge Function to read tables that intentionally have no end-user RLS policies. It is never configured in the MCP server, browser, GitHub repository, or model-facing tool output. Keep JWT verification enabled for the function; do not set `verify_jwt = false`.

## Request flow

1. `withOAuthProtectedResource()` publishes MCP protected-resource metadata and the authentication challenge.
2. `withSupabase({ auth: "user" })` verifies the caller's Supabase token.
3. The MCP server forwards that same bearer token to `/functions/v1/chatgpt-school-read` with the publishable key.
4. The Edge Function calls Supabase Auth `getUser()` again, resolves trusted `app_metadata.role`, checks active staff status and assigned attendance classes, then performs only the two allowlisted read operations.
5. The function returns class counts or aggregate attendance statistics only. It never returns student names, student identifiers, or guardian contact details.

The Edge Function uses a server-only secret key to bypass RLS for its narrowly scoped reads. Therefore its own authentication, role checks, class scoping, request validation, and minimal response shape are mandatory security controls; RLS is not the authorization boundary for these two operations.

## Current tools

- `school_list_classes`: authorized classes and aggregate student counts.
- `school_attendance_report`: aggregate attendance counts for an authorized class and date range.

The report reads attendance in stable 1,000-row pages and rejects results exceeding the configured 10,000-row ceiling rather than silently truncating at the Supabase API default.

No student names, guardian phone numbers, bulk exports, account provisioning, attendance approval, publication, or write tools are exposed.

## Local checks

Install Deno and Node.js, then from this directory:

```sh
deno task check
deno task test
node --check --input-type=module < ../consent-ui/consent.js
node --check --input-type=module < ../consent-ui/grants.js
deno check ../../../supabase/functions/chatgpt-school-read/index.ts
deno test --allow-net ../../../supabase/functions/chatgpt-school-read/validation_test.ts
```

## Deployment gates

This repository contains code only; it does not deploy the MCP server, Edge Function, or consent UI. Test the full OAuth authorization-code + PKCE flow, protected-resource discovery, issuer and token validation, consent, denial, revocation, every role, assigned-class boundaries, rate limits, and error handling in a separate non-production Supabase project first.

The current implementation has request-size limits and upstream timeouts, but durable per-user rate limiting is not implemented yet. Add it at the hosting/API gateway before any public deployment. Do not point this prototype at the live school project or production website without a separate explicit approval and security review.
