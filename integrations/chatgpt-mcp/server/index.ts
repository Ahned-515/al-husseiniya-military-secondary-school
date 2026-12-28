import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { fromSupabaseUrl, withOAuthProtectedResource, withSupabase } from "@supabase/server";
import { pipeline } from "@supabase/middleware";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import * as z from "zod";
import { classKey, isValidReportRange, MAX_ATTENDANCE_ROWS, MAX_ROSTER_SIZE } from "./validation.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const ACADEMIC_YEAR = Deno.env.get("SCHOOL_ACADEMIC_YEAR") ?? "2026/2027";
const MCP_AUTH_ISSUER = Deno.env.get("MCP_AUTH_ISSUER");

if (!SUPABASE_URL) {
  throw new Error("Missing SUPABASE_URL");
}

type Access = {
  user: User;
  role: "admin" | "staff";
  allowedClasses: string[];
  db: SupabaseClient;
};

const json = (value: unknown) => JSON.stringify(value);

async function resolveAccess(db: SupabaseClient): Promise<Access | Response> {
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) return new Response("Unauthorized", { status: 401 });

  const user = data.user;
  if (user.app_metadata?.role === "admin") {
    return { user, role: "admin", allowedClasses: [], db };
  }

  if (user.app_metadata?.role !== "school_staff") {
    return new Response("Forbidden", { status: 403 });
  }

  const { data: account, error: accountError } = await db
    .from("school_admin_accounts")
    .select("permissions,is_active")
    .eq("user_id", user.id)
    .maybeSingle();

  if (accountError || !account || account.is_active !== true) {
    return new Response("Forbidden", { status: 403 });
  }

  const permissions = account.permissions ?? {};
  if (permissions.attendance !== true) return new Response("Forbidden", { status: 403 });

  const allowedClasses = Array.isArray(permissions.attendance_classes)
    ? permissions.attendance_classes.filter((value: unknown): value is string => typeof value === "string")
    : [];

  if (allowedClasses.length === 0) return new Response("Forbidden", { status: 403 });
  return { user, role: "staff", allowedClasses, db };
}

function createSchoolMcp(access: Access) {
  const server = new McpServer({
    name: "husseiniya-school",
    version: "0.2.0"
  });

  server.registerTool(
    "school_list_classes",
    {
      description: "يعرض أسماء الفصول المصرح للمستخدم برؤيتها وأعداد الطلاب فقط، دون إظهار أسماء الطلاب أو بيانات أولياء الأمور.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true }
    },
    async () => {
      const { data, error } = await access.db
        .from("school_roster_classes")
        .select("grade,class_name")
        .eq("academic_year", ACADEMIC_YEAR)
        .limit(500);

      if (error) {
        return { isError: true, content: [{ type: "text" as const, text: "تعذر قراءة الفصول وفق صلاحيات الحساب." }] };
      }

      const unique = new Map<string, { grade: string; class_name: string }>();
      for (const row of data ?? []) {
        const grade = String(row.grade ?? "").trim();
        const className = String(row.class_name ?? "").trim();
        if (!grade || !className) continue;
        const key = classKey(grade, className);
        if (access.role === "admin" || access.allowedClasses.includes(key)) {
          unique.set(key, { grade, class_name: className });
        }
      }

      const classes = [];
      for (const item of unique.values()) {
        const { count, error: countError } = await access.db
          .from("school_student_roster")
          .select("id", { count: "exact", head: true })
          .eq("academic_year", ACADEMIC_YEAR)
          .eq("grade", item.grade)
          .eq("class_name", item.class_name);

        if (countError) {
          return { isError: true, content: [{ type: "text" as const, text: "تعذر حساب أعداد الطلاب. لم يتم إرجاع بيانات جزئية." }] };
        }
        classes.push({ ...item, student_count: count ?? 0 });
      }

      return { content: [{ type: "text" as const, text: json({ academic_year: ACADEMIC_YEAR, classes }) }] };
    }
  );

  server.registerTool(
    "school_attendance_report",
    {
      description: "يعرض إحصائيات الحضور والغياب لفصل مصرح به خلال فترة محددة. لا يعرض أسماء الطلاب أو أرقام أولياء الأمور.",
      inputSchema: z.object({
        grade: z.string().trim().min(1).max(100),
        class_name: z.string().trim().min(1).max(100),
        start_date: z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/),
        end_date: z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/)
      }),
      annotations: { readOnlyHint: true }
    },
    async ({ grade, class_name, start_date, end_date }) => {
      if (!isValidReportRange(start_date, end_date)) {
        return { isError: true, content: [{ type: "text" as const, text: "نطاق التاريخ غير صحيح." }] };
      }

      const key = classKey(grade, class_name);
      if (access.role !== "admin" && !access.allowedClasses.includes(key)) {
        return { isError: true, content: [{ type: "text" as const, text: "ليس لديك صلاحية الاطلاع على هذا الفصل." }] };
      }

      const { data: roster, error: rosterError } = await access.db
        .from("school_student_roster")
        .select("id")
        .eq("academic_year", ACADEMIC_YEAR)
        .eq("grade", grade)
        .eq("class_name", class_name)
        .limit(MAX_ROSTER_SIZE + 1);

      if (rosterError || !roster) {
        return { isError: true, content: [{ type: "text" as const, text: "تعذر قراءة نطاق الفصل." }] };
      }

      if (roster.length > MAX_ROSTER_SIZE) {
        return { isError: true, content: [{ type: "text" as const, text: "الفصل يتجاوز حد التقرير الآمن؛ يلزم تقسيم الاستعلام." }] };
      }

      const ids = roster.map((row) => row.id);
      if (ids.length === 0) {
        return { content: [{ type: "text" as const, text: json({ academic_year: ACADEMIC_YEAR, grade, class_name, total_students: 0, records: 0, by_status: {} }) }] };
      }

      const rows: Array<{ status: string | null; approval_status: string | null; attendance_date: string }> = [];
      const pageSize = 1000;
      let attendanceError: unknown = null;

      for (let offset = 0; offset <= MAX_ATTENDANCE_ROWS; offset += pageSize) {
        const pageEnd = Math.min(offset + pageSize - 1, MAX_ATTENDANCE_ROWS);
        const { data: page, error } = await access.db
          .from("school_attendance")
          .select("id,status,approval_status,attendance_date")
          .in("roster_student_id", ids)
          .gte("attendance_date", start_date)
          .lte("attendance_date", end_date)
          .order("attendance_date", { ascending: true })
          .order("id", { ascending: true })
          .range(offset, pageEnd);

        if (error || !page) {
          attendanceError = error ?? new Error("Attendance page was empty");
          break;
        }

        rows.push(...page);
        if (rows.length > MAX_ATTENDANCE_ROWS) break;
        if (page.length < pageEnd - offset + 1) break;
      }

      if (attendanceError || rows.length > MAX_ATTENDANCE_ROWS) {
        return { isError: true, content: [{ type: "text" as const, text: rows.length > MAX_ATTENDANCE_ROWS
          ? "عدد سجلات الحضور يتجاوز حد التقرير الآمن؛ قلّص الفترة الزمنية."
          : "تعذر قراءة سجلات الحضور وفق صلاحيات الحساب. لم يتم إرجاع بيانات جزئية." }] };
      }

      const byStatus: Record<string, number> = {};
      const byApproval: Record<string, number> = {};
      for (const row of rows) {
        const status = String(row.status ?? "unknown");
        const approval = String(row.approval_status ?? "unknown");
        byStatus[status] = (byStatus[status] ?? 0) + 1;
        byApproval[approval] = (byApproval[approval] ?? 0) + 1;
      }

      return {
        content: [{
          type: "text" as const,
          text: json({
            academic_year: ACADEMIC_YEAR,
            grade,
            class_name,
            start_date,
            end_date,
            total_students: roster.length,
            attendance_records: rows.length,
            by_status: byStatus,
            by_approval_status: byApproval
          })
        }]
      };
    }
  );

  return server;
}

const oauthResource = MCP_AUTH_ISSUER
  ? withOAuthProtectedResource({ authorizationServer: MCP_AUTH_ISSUER })
  : withOAuthProtectedResource();

const app = pipeline(
  [
    oauthResource,
    withSupabase({
      auth: "user",
      issuer: fromSupabaseUrl(SUPABASE_URL)
    })
  ],
  async (req, { supabase }) => {
    const access = await resolveAccess(supabase);
    if (access instanceof Response) return access;
    const handler = createMcpHandler(() => createSchoolMcp(access));
    return handler.fetch(req);
  }
);

Deno.serve(app);
