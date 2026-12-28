# Security Model

## Non-negotiable controls

1. Authenticate every caller using OAuth 2.1; no shared static bearer secret pasted into ChatGPT.
2. Resolve roles and class assignments from trusted server-side claims/data. Never authorize from user-editable profile metadata or tool arguments.
3. Enforce authorization again inside the school API/Edge Function. MCP-side checks are not the only control.
4. Keep Supabase secret/service-role credentials server-side only. Never commit them or send them to the model.
5. Use allowlisted operations and validated schemas. Reject unknown fields, oversized payloads, invalid dates, unexpected class IDs, and duplicate student identifiers.
6. Apply per-user rate limits, request-size limits, timeouts, and replay protection.
7. Use idempotency keys for writes and append-only audit events.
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

## Known implementation risks to resolve before deployment

- Existing attendance function checks a browser Origin header. Server-to-server MCP calls need a dedicated authenticated path; do not simply remove Origin validation from the browser endpoint.
- Existing attendance flow writes attendance, audit, and event data through multiple calls. Review transactionality and failure recovery before exposing approval tools.
- Existing staff provisioning response includes a temporary password. Do not expose this response through MCP; replace it with a one-time invitation/reset flow before any account-provisioning tool is enabled.
- Reconcile administrator role updates and audit logging so a partial failure cannot leave role state inconsistent.
- Confirm RLS policies, storage policies, and function-level authorization against the live schema before any write capability is enabled.

## Incident response

On any authorization mismatch, unexpected data exposure, audit failure, or repeated invalid requests: stop the operation, return a generic error, retain a redacted security event, and require administrator review. Never retry a potentially non-idempotent write automatically.


## Scaffold implementation boundary

The current `server/index.ts` verifies a Supabase access token with Supabase Auth, derives the role from trusted `app_metadata`, reads staff class permissions from `school_admin_accounts`, and uses the caller-scoped Supabase client so RLS applies. It intentionally has no service-role credential, no write methods, and no raw roster/guardian data response.

This does not replace the OAuth 2.1 authorization server required for a public ChatGPT MCP connection. Do not treat possession of a Supabase JWT as the final ChatGPT authentication design. OAuth discovery, PKCE, resource/audience binding, consent, revocation, and token-to-school-role mapping are deployment blockers.
