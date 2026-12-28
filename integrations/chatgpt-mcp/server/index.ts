import { McpServer } from "npm:@modelcontextprotocol/sdk@1.12.1/server/mcp.js";
import { StreamableHTTPServerTransport } from "npm:@modelcontextprotocol/sdk@1.12.1/server/streamableHttp.js";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { z } from "zod";
import { classKey, isValidReportRange, MAX_ATTENDANCE_ROWS, MAX_ROSTER_SIZE } from "./validation.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
const ACADEMIC_YEAR = Deno.env.get("SCHOOL_ACADEMIC_YEAR") ?? "2026/2027";

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_ANON_KEY/PUBLISHABLE_KEY");
}

type Access = {
  user: User;
  role: "admin" | "staff";
  allowedClasses: string[];
  db: SupabaseClient;
};

const json = (value: unknown) => JSON.stringify(value);
const classKey = (grade: string, className: string) => grade + "||" + className;
const validDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

async function authenticate(req: Request): Promise<Access | Response> {
  const authorization = req.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) {
    return new Response("Unauthorized", { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  }

  const token = authorization.slice(7).trim();
  if (!token || token.length > 8192) return new Response("Unauthorized", { status: 401 });

  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return new Response("Invalid session", { status: 401 });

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
    ? permissions.attendance_classes.filter((v: unknown): v is string => typeof v === "string")
    : [];

  if (allowedClasses.length === 0) return new Response("Forbidden", { status: 403 });
  return { user, role: "staff", allowedClasses, db };
}

function createSchoolMcp(access: Access) {
  const server = new McpServer({
    name: "husseiniya-school",
    version: "0.1.0"
  });

  server.registerTool(
    "school_list_classes",
    {
      title: "قائمة الفصول المصرح بها",
      description: "يعرض أسماء الفصول المصرح للمستخدم برؤيتها وأعداد الطلاب فقط، دون إظهار أسماء الطلاب أو بيانات أولياء الأمور.",
      inputSchema: {}
    },
    async () => {
      const { data, error } = await access.db
        .from("school_roster_classes")
        .select("grade,class_name")
        .eq("academic_year", ACADEMIC_YEAR)
        .limit(500);

      if (error) {
        return { isError: true, content: [{ type: "text", text: "تعذر قراءة الفصول وفق صلاحيات الحساب." }] };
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
          return { isError: true, content: [{ type: "text", text: "تعذر حساب أعداد الطلاب. لم يتم إرجاع بيانات جزئية." }] };
        }
        classes.push({ ...item, student_count: count ?? 0 });
      }

      return { content: [{ type: "text", text: json({ academic_year: ACADEMIC_YEAR, classes }) }] };
    }
  );

  server.registerTool(
    "school_attendance_report",
    {
      title: "تقرير الحضور المجمع",
      description: "يعرض إحصائيات الحضور والغياب لفصل مصرح به خلال فترة محددة. لا يعرض أسماء الطلاب أو أرقام أولياء الأمور.",
      inputSchema: {
        grade: z.string().min(1).max(100),
        class_name: z.string().min(1).max(100),
        start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
      }
    },
    async ({ grade, class_name, start_date, end_date }) => {
      if (!isValidReportRange(start_date, end_date)) {
        return { isError: true, content: [{ type: "text", text: "نطاق التاريخ غير صحيح." }] };
      }

      const key = classKey(grade.trim(), class_name.trim());
      if (access.role !== "admin" && !access.allowedClasses.includes(key)) {
        return { isError: true, content: [{ type: "text", text: "ليس لديك صلاحية الاطلاع على هذا الفصل." }] };
      }

      const { data: roster, error: rosterError } = await access.db
        .from("school_student_roster")
        .select("id")
        .eq("academic_year", ACADEMIC_YEAR)
        .eq("grade", grade.trim())
        .eq("class_name", class_name.trim())
        .limit(MAX_ROSTER_SIZE + 1);

      if (rosterError || !roster) {
        return { isError: true, content: [{ type: "text", text: "تعذر قراءة نطاق الفصل." }] };
      }

      if (roster.length > MAX_ROSTER_SIZE) {
        return { isError: true, content: [{ type: "text", text: "الفصل يتجاوز حد التقرير الآمن؛ يلزم تقسيم الاستعلام." }] };
      }

      const ids = roster.map((row) => row.id);
      if (ids.length === 0) {
        return { content: [{ type: "text", text: json({ academic_year: ACADEMIC_YEAR, grade, class_name, total_students: 0, records: 0, by_status: {} }) }] };
      }

      const { data: rows, error: attendanceError } = await access.db
        .from("school_attendance")
        .select("status,approval_status,attendance_date")
        .in("roster_student_id", ids)
        .gte("attendance_date", start_date)
        .lte("attendance_date", end_date)
        .limit(MAX_ATTENDANCE_ROWS + 1);

      if (attendanceError || !rows) {
        return { isError: true, content: [{ type: "text", text: "تعذر قراءة سجلات الحضور وفق صلاحيات الحساب." }] };
      }

      if (rows.length > MAX_ATTENDANCE_ROWS) {
        return { isError: true, content: [{ type: "text", text: "عدد سجلات الحضور يتجاوز حد التقرير الآمن؛ قلّص الفترة الزمنية." }] };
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
          type: "text",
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

Deno.serve(async (req: Request) => {
  if (req.method === "GET") {
    return new Response("Husseiniya School MCP endpoint. Use Streamable HTTP POST.", {
      status: 200,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
    });
  }

  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const access = await authenticate(req);
  if (access instanceof Response) return access;

  const server = createSchoolMcp(access);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true
  });

  try {
    await server.connect(transport);
    return await transport.handleRequest(req);
  } catch {
    return new Response("MCP request failed", { status: 500, headers: { "cache-control": "no-store" } });
  } finally {
    await transport.close().catch(() => undefined);
    await server.close().catch(() => undefined);
  }
});
