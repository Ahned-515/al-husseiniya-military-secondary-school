# Security Model

## Non-negotiable controls

1. Authenticate every caller using OAuth 2.1; no shared static bearer secret pasted into ChatGPT.
2. Resolve roles and class assignments from trusted server-side claims/data. Never authorize from user-editable profile metadata or tool arguments.
3. Enforce authorization inside the school Edge Function, not only in the MCP server.
4. Keep Supabase secret/service-role credentials inside the Edge Function runtime only. Never commit them or send them to the MCP runtime, browser, or model.
5. Use allowlisted operations and validated schemas. Reject unknown actions, oversized payloads, invalid dates, unexpected class IDs, and duplicate student identifiers.
6. Apply atomic per-user rate limits in the school Edge Function and add gateway-level IP/abuse controls before public deployment.
7. Use idempotency keys for future writes and append-only audit events.
8. Return minimal responses; redact phone numbers, tokens, emails, and student identifiers unless essential and authorized.
9. Separate preview from execution. Require a second explicit confirmation for bulk changes, publication, attendance approval, or archival.
10. Fail closed when identity, role, class assignment, approval state, or audit write cannot be verified.

## Role matrix

| Capability | Owner/Admin | Principal | Attendance officer | Class officer | Read-only |
|---|---:|---:|---:|---:|---:|
| View aggregate school reports | Yes | Yes | Scoped | Scoped | Yes |
| View assigned class roster | Yes | Yes | Scoped | Assigned only | No by default |
| Prepare attendance batch | Yes | Yes | Assigned scope | Assigned scope | No |
| Approve/return attendance batch | Yes | Yes | No | No | No |
| Import/update student roster | Yes | Approval required | No | No | No |
| Link guardian account | Yes | Approval required | No | No | No |
| Prepare announcement | Yes | Yes | No | No | No |
| Publish announcement | Yes | Yes / configured delegate | No | No | No |
| Irreversible deletion | Not exposed | Not exposed | Not exposed | Not exposed | Not exposed |

The production role mapping must be reconciled with the actual school governance model before enabling writes. A role label alone is not sufficient; active account state, assigned classes, and approval authority must also be checked.

## Sensitive-data handling

Student records concern minors. Do not ingest bulk student lists or guardian phone numbers into chat transcripts. Use the school's authenticated admin portal for file upload and pass only an opaque batch identifier to ChatGPT. The batch API must enforce ownership, expiration, and one-time execution semantics.

## Read-only implementation boundary

The MCP server verifies the OAuth bearer token with Supabase middleware, then forwards the same token to the dedicated `chatgpt-school-read` Edge Function. The function calls Supabase Auth `getUser()` independently and checks trusted `app_metadata.role`, active `school_admin_accounts` state, `permissions.attendance`, and assigned `attendance_classes` before reading.

The Edge Function uses the server-only Supabase secret key to access narrowly scoped read data because some tables, including the class catalog, intentionally have no end-user RLS policies. It exposes only two actions: authorized class names with counts, and aggregate attendance counts. It does not expose student names, guardian details, raw attendance rows, or writes. This function-level authorization is critical because its database client bypasses RLS.

Attendance rows are fetched in stable pages and the function fails closed above the configured 10,000-row ceiling. The request body is streamed with an 8 KiB ceiling. The MCP-to-function call has a timeout. A database-backed atomic fixed-window limiter now allows 60 class-list calls or 30 attendance reports per user per 60 seconds; it fails closed if the limiter RPC is unavailable. The SQL migration must be applied in an isolated test project before this control is active.

## Known implementation risks to resolve before deployment

- The consent UI is not yet wired into the live portal sign-in route.
- OAuth 2.1 must be enabled and tested in a non-production Supabase project; signing-key changes must not be made on the live project without a migration plan.
- The Edge Function must be deployed with JWT verification enabled and its secret key must remain in Supabase's server-side environment.
- Apply and test the new rate-limit SQL migration in an isolated test project; add gateway-level IP/abuse controls and verify hosting request-size and timeout behavior.
- Existing attendance function checks a browser Origin header. Server-to-server MCP calls use a separate authenticated read function; do not remove Origin validation from the browser endpoint.
- Existing attendance flow writes attendance, audit, and event data through multiple calls. Review transactionality and failure recovery before exposing approval tools.
- Existing staff provisioning response includes a temporary password. Do not expose this response through MCP; replace it with a one-time invitation/reset flow before any account-provisioning tool is enabled.
- Reconcile administrator role updates and audit logging so a partial failure cannot leave role state inconsistent.
- Confirm RLS policies, storage policies, and function-level authorization against the live schema before any write capability is enabled.

## Incident response

On any authorization mismatch, unexpected data exposure, audit failure, or repeated invalid requests: stop the operation, return a generic error, retain a redacted security event, and require administrator review. Never retry a potentially non-idempotent write automatically.
