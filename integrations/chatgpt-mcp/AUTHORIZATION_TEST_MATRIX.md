# Authorization Test Matrix — ChatGPT School MCP

This document is a pre-deployment test plan. It does not grant permissions or change production roles.

## Current implementation boundary

The read Edge Function currently allows:
- `app_metadata.role === "admin"`: school-wide class aggregates and attendance aggregates.
- `app_metadata.role === "school_staff"`: only when an active `school_admin_accounts` row exists, `permissions.attendance === true`, and `permissions.attendance_classes` contains the normalized class key.

No principal-specific, read-only-staff, or separate class-officer role mapping is implemented by this MCP endpoint yet. Do not infer these roles from names, email addresses, user-editable metadata, or UI visibility.

## Required positive tests

| Identity fixture | Expected result |
|---|---|
| Admin with trusted app_metadata role | Can list school classes and retrieve aggregate attendance for a valid class/date range |
| Active staff account with attendance permission and one assigned class | Can list only the assigned class and retrieve its aggregate report |
| Active staff account with attendance permission and multiple assigned classes | Can access only those assigned classes |
| Staff permissions updated server-side to add/remove a class | Next request reflects the current assignment; no stale cached grant |

## Required negative tests

| Identity fixture / request | Expected result |
|---|---|
| Missing, malformed, expired, or revoked bearer token | 401; no data |
| Authenticated user with no trusted school role | 403; no data |
| Staff role but no matching account row | 403; no data |
| Inactive staff account | 403; no data |
| Attendance permission absent or false | 403; no data |
| Empty assigned-class list | 403; no data |
| Staff requests an unassigned class | 403; no data |
| Client sends a role, user ID, or permission in tool arguments | Ignored; authorization comes from verified identity and server-side records |
| Invalid calendar date, reversed range, or range over 366 days | 400; no data |
| Rate-limit RPC unavailable or malformed | 503; fail closed |
| Rate limit exceeded | 429 with Retry-After |
| Class catalog over 500, roster over 500, or attendance rows over 10,000 | Explicit error; never return a partial report |
| Unexpected action or oversized/malformed body | 400/413; no data |

## Data-minimization assertions

For every successful response, assert that it contains no student names, roster IDs, guardian names, phone numbers, email addresses, access tokens, or raw attendance rows. Only class labels/counts and aggregate attendance counters are permitted.

## Required test environment and release gates

1. Use a separate non-production Supabase project. Do not use the live school project as a test fixture.
2. Apply and test the rate-limit migration only in that isolated project.
3. Seed synthetic users and synthetic class/attendance data for every row above.
4. Verify OAuth authorization-code + PKCE, consent denial, grant revocation, expired token, and audience/issuer validation end-to-end.
5. Verify the Edge Function's JWT verification remains enabled and server-only secrets never appear in browser bundles, Git history, logs, or MCP tool responses.
6. Add hosting-level request limits and abuse controls; verify timeout and rate-limit behavior.
7. Obtain an independent security review before enabling any write capability.

## Explicitly out of scope

This test plan does not authorize student roster export, guardian contact lookup, roster imports, guardian linking, attendance submission/approval, announcement publishing, deletion, migration of production roles, merging the pull request, or deployment.
