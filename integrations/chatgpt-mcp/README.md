# ChatGPT Integration — Husseiniya School

This directory defines a separate integration boundary between ChatGPT and the school portal. It does not modify the live website, Supabase schema, student records, or existing Edge Functions.

## Current status

- An isolated MCP server scaffold, static OAuth consent UI, and user grant-management prototype exist in this branch.
- No MCP endpoint or consent page is deployed.
- No credentials, student data, guardian phone numbers, or production URLs containing secrets belong in this directory.
- The integration must be deployed separately and connected only after OAuth and authorization tests pass.

## Setup notes

See [OAuth 2.1 setup gates](./OAUTH_SETUP.md) and the [consent UI prototype](./consent-ui/README.md) before configuring or deploying any environment.

## Architecture

ChatGPT (MCP client) → HTTPS MCP server → authenticated school API adapter → existing Supabase Edge Functions / narrowly scoped database operations.

The MCP server must never connect to Postgres using a browser key or expose a Supabase service-role/secret key to ChatGPT. Privileged credentials, if required by the server-side adapter, stay in server-side secret storage.

## Authentication

Use OAuth 2.1 authorization-code flow with PKCE for human users. Identify the signed-in user on every request; do not trust a user ID, role, email, or permission sent in tool arguments. Validate issuer, audience, signature, expiry, scopes, and session revocation as appropriate.

The server must map the authenticated school account to its current server-side role and class permissions. Roles are not interchangeable:
- System owner / school administrator
- Principal (approval authority)
- Attendance officer
- Class officer (only assigned classes)
- Read-only staff

A ChatGPT connection must not inherit the permissions of the person who created the server.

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

A first read-only MCP HTTP server exists under `server/`. It defines two tools: authorized class listing with aggregate student counts, and aggregate attendance reporting for a permitted class/date range. It uses Supabase's OAuth resource-discovery middleware and user-scoped authentication middleware. Each request is verified against the configured Supabase issuer and the caller-scoped client keeps RLS in force. It does not use a service-role key and exposes no write operations.

A separate static consent UI prototype exists under `consent-ui/`. It reads authorization requests, displays the requesting client and scopes, and performs explicit approve/deny decisions. A separate page lists and revokes only the signed-in user's OAuth grants. Neither page is wired into the live portal, and the sign-in return path still needs to be integrated and tested in a non-production environment.

GitHub Actions checks cover browser JavaScript syntax, Deno type-checking, and six validation unit tests. They do not prove the browser consent flow, OAuth handshake, or ChatGPT connectivity. Do not deploy against production or connect it to ChatGPT before all gates pass.
