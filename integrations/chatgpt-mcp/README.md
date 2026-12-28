# ChatGPT Integration — Husseiniya School

This directory defines a separate integration boundary between ChatGPT and the school portal. It does not modify the live website, Supabase schema, student records, or existing Edge Functions.

## Current status

- An isolated MCP server scaffold, static OAuth consent UI, user grant-management page, and dedicated read-only school Edge Function exist in this branch.
- No MCP endpoint, consent page, or new Edge Function is deployed.
- No credentials, student data, guardian phone numbers, or production URLs containing secrets belong in this directory.
- The integration must be deployed separately and connected only after OAuth and authorization tests pass.

## Setup notes

See [OAuth 2.1 setup gates](./OAUTH_SETUP.md), the [security model](./SECURITY_MODEL.md), and the [consent UI prototype](./consent-ui/README.md) before configuring or deploying any environment.

## Architecture

ChatGPT (MCP client) → OAuth-authenticated MCP server → dedicated authenticated school read Edge Function → narrowly scoped Supabase reads.

The MCP runtime holds only the Supabase URL and publishable key. The Edge Function independently validates the user token and school role, then uses its server-only secret key to read tables that lack end-user RLS policies. The secret key is never sent to ChatGPT or exposed in browser code.

## Authentication and authorization

Use OAuth 2.1 authorization-code flow with PKCE for human users. Identify the signed-in user on every request; do not trust a user ID, role, email, or permission sent in tool arguments. Validate issuer, audience, signature, expiry, scopes, and session revocation as appropriate.

The Edge Function maps the authenticated school account to its current server-side role and class permissions. Roles are not interchangeable:
- System owner / school administrator
- Principal (approval authority)
- Attendance officer
- Class officer (only assigned classes)
- Read-only staff

A ChatGPT connection must not inherit the permissions of the person who created the server. OAuth identity scopes do not replace school role and class checks.

## Data minimization

- Return counts and aggregate attendance statistics by default.
- Do not return full student rosters or guardian phone numbers unless a narrowly scoped workflow requires it and the user is authorized.
- Prefer upload-to-admin-portal followed by a batch ID. ChatGPT receives the batch status and validation summary, not the raw personal-data file.
- Never put student or guardian personal data in application logs, error traces, tool descriptions, or analytics.

## Approval and destructive actions

- Attendance submission remains pending until the principal approves it.
- Publishing announcements/media requires the configured school publisher approval.
- Student moves, guardian-link changes, bulk imports, and record corrections use preview → validation → explicit confirmation → execution.
- Deletion is soft-delete/archival with restore capability and an audit record. No irreversible bulk deletion tool is provided.
- Every write operation uses an idempotency key and records actor, scope, target, timestamp, outcome, and reason without copying unnecessary personal data.

## Delivery stages

1. Read-only tools and aggregate reports.
2. Secure batch intake and preview for roster imports.
3. Approved write workflows (student changes, guardian linking, announcements).
4. Attendance review/approval tools with append-only audit history.
5. Independent security review and staged deployment.

## Compatibility

Custom MCP server connections in ChatGPT are plan- and client-dependent. Verify current OpenAI eligibility before attempting to connect; building this repository scaffold does not itself create a ChatGPT connection.

## Implemented scaffold (not deployed)

The MCP server defines two read-only tools: authorized class listing with aggregate student counts, and aggregate attendance reporting for a permitted class/date range. It authenticates each caller through Supabase's OAuth resource-discovery and user-token middleware, then forwards the caller's bearer token to the dedicated `chatgpt-school-read` Edge Function.

The Edge Function independently verifies the user with Auth, checks the trusted role and active attendance-class permissions, and performs the limited reads using a server-only secret key. This is required because some school tables intentionally have no end-user RLS policies. The function returns only aggregate data and never returns student names or guardian contact details.

A separate static consent UI prototype exists under `consent-ui/`. It displays the requesting client and scopes, performs explicit approve/deny decisions, and provides a page for users to list and revoke their own OAuth grants. The pages read the existing public school Supabase configuration and reuse the default auth session when hosted on the same origin, but they are not deployed or configured as the live OAuth authorization route.

GitHub Actions checks cover browser JavaScript syntax, MCP and Edge Function type-checking, and unit tests for both validation modules. They do not prove the browser consent flow, OAuth handshake, Edge Function deployment, or ChatGPT connectivity. The Edge Function now enforces a database-backed per-user fixed-window limit (60 class-list calls or 30 attendance reports per 60 seconds) through an atomic RPC. The migration is committed but has not been applied to any Supabase project; apply and test it only in an isolated non-production environment. Gateway-level IP/abuse controls and full end-to-end tests remain deployment blockers. Do not deploy against production or connect it to ChatGPT before all gates pass.
