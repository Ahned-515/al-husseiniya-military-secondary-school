# MCP server runtime

This is an isolated, read-only first-stage MCP server. It uses the caller's Supabase access token and the Supabase anon/publishable key; it does not use the service-role key and does not write to the database.

## Environment

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` or `SUPABASE_PUBLISHABLE_KEY`
- Optional `SCHOOL_ACADEMIC_YEAR` (defaults to `2026/2027`)

Do not commit environment files or credentials.

## Run locally

Install Deno, set the environment variables in your local secret manager, then:

```sh
deno task check
deno task dev
```

The endpoint uses MCP Streamable HTTP on POST. Every request requires a valid Supabase user access token in the Authorization header. The token is verified with Supabase Auth. RLS remains active because database requests use the caller's JWT.

## Current tools

- `school_list_classes`: authorized classes and aggregate student counts.
- `school_attendance_report`: aggregate attendance counts for an authorized class and date range.

No student names, guardian phone numbers, bulk exports, account provisioning, approval, publication, or write tools are exposed.

## Important deployment gate

This JWT-based local adapter is an internal integration scaffold, not yet a ChatGPT-ready public OAuth 2.1 authorization server. Before connecting it to ChatGPT, implement and test OAuth 2.1 authorization-code flow with PKCE, metadata discovery, token audience/resource validation, consent, revocation, and per-user scope mapping according to the current OpenAI MCP requirements. Do not expose this endpoint publicly as a ChatGPT integration until that gate is complete.

Before deployment, run `deno task check`, integration tests against a non-production Supabase project, and a permission test for every role. Do not point it at production until the school's security review approves it.

Automated checks: `deno check index.ts validation.ts` and `deno test --allow-net validation_test.ts` run in GitHub Actions for integration changes.
