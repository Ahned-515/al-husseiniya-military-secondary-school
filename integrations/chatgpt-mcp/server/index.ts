import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { fromSupabaseUrl, withOAuthProtectedResource, withSupabase } from "@supabase/server";
import { pipeline } from "@supabase/middleware";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import * as z from "zod";
import { isValidDate, isValidReportRange } from "./validation.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_PUBLISHABLE_KEY = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
const MCP_AUTH_ISSUER = Deno.env.get("MCP_AUTH_ISSUER");

if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY");
}

type Access = {
  user: User;
  authorization: string;
};

async function resolveAccess(db: SupabaseClient, authorization: string): Promise<Access | Response> {
  if (!authorization.startsWith("Bearer ")) return new Response("Unauthorized", { status: 401 });
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) return new Response("Unauthorized", { status: 401 });
  return { user: data.user, authorization };
}

async function callSchoolRead(access: Access, payload: Record<string, unknown>) {
  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/chatgpt-school-read`, {
      method: "POST",
      headers: {
        Authorization: access.authorization,
        apikey: SUPABASE_PUBLISHABLE_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000)
    });

    if (!response.ok) {
      return {
        isError: true,
        content: [{
          type: "text" as const,
          text: response.status === 401
            ? "انتهت جلسة الدخول أو تعذر التحقق منها."
            : response.status === 403
              ? "ليس لديك صلاحية تنفيذ هذا الاستعلام."
              : "تعذر تنفيذ الاستعلام وفق ضوابط المدرسة. لم يتم إرجاع بيانات جزئية."
        }]
      };
    }

    const result: unknown = await response.json();
    return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
  } catch {
    return {
      isError: true,
      content: [{ type: "text" as const, text: "خدمة القراءة المدرسية غير متاحة مؤقتًا. حاول لاحقًا." }]
    };
  }
}

function createSchoolMcp(access: Access) {
  const server = new McpServer({
    name: "husseiniya-school",
    version: "0.3.0"
  });

  server.registerTool(
    "school_list_classes",
    {
      description: "يعرض أسماء الفصول المصرح للمستخدم برؤيتها وأعداد الطلاب فقط، دون إظهار أسماء الطلاب أو بيانات أولياء الأمور.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true }
    },
    async () => await callSchoolRead(access, { action: "classes" })
  );

  server.registerTool(
    "school_attendance_report",
    {
      description: "يعرض إحصائيات الحضور والغياب لفصل مصرح به خلال فترة محددة. لا يعرض أسماء الطلاب أو أرقام أولياء الأمور.",
      inputSchema: z.object({
        grade: z.string().trim().min(1).max(100),
        class_name: z.string().trim().min(1).max(100),
        start_date: z.string().refine(isValidDate, "Invalid ISO calendar date"),
        end_date: z.string().refine(isValidDate, "Invalid ISO calendar date")
      }),
      annotations: { readOnlyHint: true }
    },
    async ({ grade, class_name, start_date, end_date }) => {
      if (!isValidReportRange(start_date, end_date)) {
        return { isError: true, content: [{ type: "text" as const, text: "نطاق التاريخ غير صحيح." }] };
      }
      return await callSchoolRead(access, {
        action: "attendance_report",
        grade,
        class_name,
        start_date,
        end_date
      });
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
    const access = await resolveAccess(supabase, req.headers.get("Authorization") ?? "");
    if (access instanceof Response) return access;
    const handler = createMcpHandler(() => createSchoolMcp(access));
    return handler.fetch(req);
  }
);

Deno.serve(app);
