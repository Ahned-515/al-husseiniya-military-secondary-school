# MCP Tool Catalog

All tool names below are proposed contracts unless explicitly listed as implemented. The current code exposes only the two read-only tools listed at the end. The server now uses Supabase OAuth discovery and user-scoped authentication middleware; every tool must still enforce school role and class scope server-side.

## Stage 1 — read-only

### school_list_classes
Returns the classes the caller is authorized to see, plus aggregate enrollment counts. Does not return student names.

### school_get_student_summary
Inputs: a short-lived opaque student reference or a tightly scoped search token. Returns only the minimum fields required for the requested task. Must not be available to read-only visitors.

### school_attendance_report
Inputs: date range and optional class reference. Returns aggregate totals and trends. Class officers are limited to assigned classes.

### school_get_batch_status
Inputs: opaque batch ID. Returns owner-bound batch state, row counts, validation errors by category, and expiry. Never returns the original uploaded file.

### school_get_activity_summary
Returns redacted audit summaries for the caller's permitted scope.

## Stage 2 — prepare and preview

### school_prepare_roster_import
Inputs: admin-portal batch ID and academic year. Validates class references, duplicate rows, and roster consistency. Returns counts and a preview summary only.

### school_prepare_student_update
Inputs: opaque student reference and allowed field changes. Returns a before/after diff with sensitive fields masked.

### school_prepare_guardian_link
Inputs: opaque student reference and guardian invitation reference. Does not return a raw guardian phone number.

### school_prepare_announcement
Inputs: title, body, audience, and media references already uploaded to school storage. Creates a draft only.

## Stage 3 — confirmed execution

### school_execute_roster_import
Requires a validated batch, an idempotency key, explicit confirmation, and required administrator approval.

### school_execute_student_update
Requires a prepared change, an idempotency key, explicit confirmation, and approval where required.

### school_execute_guardian_link
Requires a verified guardian invitation and required school approval.

### school_publish_announcement
Requires a prepared draft, publication permission, explicit confirmation, and an audit event.

### school_review_attendance_batch
Only principal/owner roles can approve or return a batch. The tool must verify the current pending state and record reviewer identity and reason.

## Deliberately excluded

- Permanent deletion of student or guardian records.
- Returning bulk lists of student names and guardian phone numbers into chat.
- Exporting all school data.
- Creating administrator accounts with passwords returned to the model.
- Bypassing principal approval or class-level permissions.

## Common write envelope

Every write tool should accept:
- `prepared_operation_id`: short-lived opaque identifier issued by the server.
- `idempotency_key`: unique per intended execution.
- `confirmation`: explicit confirmation token bound to the user, operation, and preview hash.

The server must reject expired, replayed, altered, or cross-user operation tokens.


## Implemented in the isolated scaffold

The following read-only tools have code in `server/index.ts` but are not deployed:
- `school_list_classes`
- `school_attendance_report`

All remaining tools are planned only. No write or approval tool is enabled.
