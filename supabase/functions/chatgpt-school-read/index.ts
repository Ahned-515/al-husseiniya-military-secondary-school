import { createClient } from "npm:@supabase/supabase-js@2.57.0";
import { classKey, isValidReportRange, readBodyLimited } from "./validation.ts";

const MAX_ROSTER_SIZE = 500;
const MAX_ATTENDANCE_ROWS = 10_000;
const PAGE_SIZE = 1000;
const MAX_BODY_BYTES = 8_192;
const ACADEMIC_YEAR = Deno.env.get("SCHOOL_ACADEMIC_YEAR") ?? "2026/2027";

const reply = (body: unknown, status = 200) => Response.json(body, {
  status,
  headers: { "Cache-Control": "no-store", "Vary": "Authorization" }
});

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);

  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return reply({ error: "Unauthorized." }, 401);

  const declaredLength = Number(req.headers.get("Content-Length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return reply({ error: "Request is too large." }, 413);
  }

  const limitedBody = await readBodyLimited(req.body, MAX_BODY_BYTES);
  if (!limitedBody.ok) {
    return limitedBody.reason === "too_large"
      ? reply({ error: "Request is too large." }, 413)
      : reply({ error: "Invalid request." }, 400);
  }
  const bodyBytes = limitedBody.bytes;
  let rawBody: string;
  try {
    rawBody = new TextDecoder("utf-8", { fatal: true }).decode(bodyBytes);
  } catch {
    return reply({ error: "Invalid request encoding." }, 400);
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return reply({ error: "Invalid request." }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return reply({ error: "Invalid request." }, 400);
  }

  const action = body.action;
  if (action !== "classes" && action !== "attendance_report") {
    return reply({ error: "Unsupported action." }, 400);
  }

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  let publishableKey = "";
  let secretKey = "";
  try {
    publishableKey = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}").default ?? "";
    secretKey = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}").default ?? "";
  } catch {
    return reply({ error: "School read service is not configured." }, 503);
  }
  if (!url || !publishableKey || !secretKey) {
    return reply({ error: "School read service is not configured." }, 503);
  }

  const userClient = createClient(url, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  const user = authData?.user;
  if (authError || !user) return reply({ error: "Unauthorized." }, 401);

  const admin = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const rateLimit = await admin.rpc("consume_chatgpt_mcp_rate_limit", {
    p_user_id: user.id,
    p_action: action,
    p_limit: action === "classes" ? 60 : 30,
    p_window_seconds: 60
  });

  if (rateLimit.error || !Array.isArray(rateLimit.data) || !rateLimit.data[0]) {
    return reply({ error: "Rate limit service is unavailable." }, 503);
  }

  const rateLimitResult = rateLimit.data[0] as {
    allowed?: boolean;
    retry_after_seconds?: number;
  };

  if (rateLimitResult.allowed !== true) {
    const retryAfter = Math.max(1, Math.min(3600, Number(rateLimitResult.retry_after_seconds) || 60));
    return new Response(JSON.stringify({ error: "Too many requests. Please retry later." }), {
      status: 429,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Vary": "Authorization",
        "Retry-After": String(retryAfter)
      }
    });
  }

  let allowedClasses: string[] = [];
  const isAdmin = user.app_metadata?.role === "admin";

  if (!isAdmin) {
    if (user.app_metadata?.role !== "school_staff") return reply({ error: "Forbidden." }, 403);
    const { data: account, error } = await admin
      .from("school_admin_accounts")
      .select("permissions,is_active")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error || !account || account.is_active !== true || account.permissions?.attendance !== true) {
      return reply({ error: "Forbidden." }, 403);
    }

    allowedClasses = Array.isArray(account.permissions?.attendance_classes)
      ? account.permissions.attendance_classes.filter((value: unknown): value is string => typeof value === "string")
      : [];
    if (allowedClasses.length === 0) return reply({ error: "Forbidden." }, 403);
  }

  if (action === "classes") {
    const { data, error } = await admin
      .from("school_roster_classes")
      .select("grade,class_name")
      .eq("academic_year", ACADEMIC_YEAR)
      .limit(501);

    if (error || !data) return reply({ error: "Unable to read class list." }, 503);
    if (data.length > 500) return reply({ error: "Class catalog exceeds the safe limit." }, 413);

    const unique = new Map<string, { grade: string; class_name: string }>();
    for (const row of data) {
      const grade = String(row.grade ?? "").trim();
      const className = String(row.class_name ?? "").trim();
      if (!grade || !className) continue;
      const key = classKey(grade, className);
      if (isAdmin || allowedClasses.includes(key)) unique.set(key, { grade, class_name: className });
    }

    const classes = [];
    for (const item of unique.values()) {
      const { count, error: countError } = await admin
        .from("school_student_roster")
        .select("id", { count: "exact", head: true })
        .eq("academic_year", ACADEMIC_YEAR)
        .eq("grade", item.grade)
        .eq("class_name", item.class_name);

      if (countError) return reply({ error: "Unable to calculate class totals." }, 503);
      classes.push({ ...item, student_count: count ?? 0 });
    }

    return reply({ academic_year: ACADEMIC_YEAR, classes });
  }

  const grade = typeof body.grade === "string" ? body.grade.trim() : "";
  const className = typeof body.class_name === "string" ? body.class_name.trim() : "";
  const startDate = body.start_date;
  const endDate = body.end_date;

  if (!grade || grade.length > 100 || !className || className.length > 100) {
    return reply({ error: "Invalid class." }, 400);
  }
  if (typeof startDate !== "string" || typeof endDate !== "string" || !isValidReportRange(startDate, endDate)) {
    return reply({ error: "Invalid date range." }, 400);
  }

  const key = classKey(grade, className);
  if (!isAdmin && !allowedClasses.includes(key)) return reply({ error: "Forbidden." }, 403);

  const { data: roster, error: rosterError } = await admin
    .from("school_student_roster")
    .select("id")
    .eq("academic_year", ACADEMIC_YEAR)
    .eq("grade", grade)
    .eq("class_name", className)
    .limit(MAX_ROSTER_SIZE + 1);

  if (rosterError || !roster) return reply({ error: "Unable to read class roster." }, 503);
  if (roster.length > MAX_ROSTER_SIZE) return reply({ error: "Class exceeds the safe report limit." }, 413);

  const ids = roster.map((row) => row.id);
  if (ids.length === 0) {
    return reply({
      academic_year: ACADEMIC_YEAR, grade, class_name: className,
      start_date: startDate, end_date: endDate,
      total_students: 0, attendance_records: 0, by_status: {}, by_approval_status: {}
    });
  }

  const rows: Array<{ status: string | null; approval_status: string | null }> = [];
  for (let offset = 0; offset <= MAX_ATTENDANCE_ROWS; offset += PAGE_SIZE) {
    const pageEnd = Math.min(offset + PAGE_SIZE - 1, MAX_ATTENDANCE_ROWS);
    const { data: page, error } = await admin
      .from("school_attendance")
      .select("id,status,approval_status,attendance_date")
      .in("roster_student_id", ids)
      .gte("attendance_date", startDate)
      .lte("attendance_date", endDate)
      .order("attendance_date", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, pageEnd);

    if (error || !page) return reply({ error: "Unable to read attendance records." }, 503);
    rows.push(...page);
    if (rows.length > MAX_ATTENDANCE_ROWS) return reply({ error: "Attendance report exceeds the safe limit." }, 413);
    if (page.length < pageEnd - offset + 1) break;
  }

  const byStatus: Record<string, number> = {};
  const byApproval: Record<string, number> = {};
  for (const row of rows) {
    const status = String(row.status ?? "unknown");
    const approval = String(row.approval_status ?? "unknown");
    byStatus[status] = (byStatus[status] ?? 0) + 1;
    byApproval[approval] = (byApproval[approval] ?? 0) + 1;
  }

  return reply({
    academic_year: ACADEMIC_YEAR,
    grade,
    class_name: className,
    start_date: startDate,
    end_date: endDate,
    total_students: roster.length,
    attendance_records: rows.length,
    by_status: byStatus,
    by_approval_status: byApproval
  });
});
