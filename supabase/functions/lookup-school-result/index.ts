import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigin = "https://ahned-515.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "X-Content-Type-Options": "nosniff"
};
function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" } });
}
function normalizeName(value: string) { return value.normalize("NFC").trim().replace(/\s+/g, " "); }
async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map(v => v.toString(16).padStart(2, "0")).join("");
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.headers.get("origin") !== allowedOrigin) return response({ error: "طلب غير مسموح." }, 403);
  if (req.method !== "POST") return response({ error: "طريقة الطلب غير مدعومة." }, 405);
  if (Number(req.headers.get("content-length") || "0") > 2048) return response({ error: "الطلب أكبر من المسموح." }, 413);
  let body: { name?: string; seat_number?: string };
  try { body = await req.json(); } catch { return response({ error: "بيانات البحث غير صحيحة." }, 400); }
  const name = typeof body.name === "string" ? normalizeName(body.name) : "";
  const seat = typeof body.seat_number === "string" ? body.seat_number.trim() : "";
  if (name.length < 4 || name.length > 160 || !/^[\p{L}\p{N}٠-٩-]{2,20}$/u.test(seat)) {
    return response({ error: "أدخل الاسم الكامل ورقم جلوس صحيحًا." }, 400);
  }
  const ip = (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || "unknown").trim();
  const ipHash = await sha256(ip + ":" + (Deno.env.get("SUPABASE_URL") || "school"));
  const url = Deno.env.get("SUPABASE_URL");
  const secretMapRaw = Deno.env.get("SUPABASE_SECRET_KEYS");
  let secretKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!secretKey && secretMapRaw) { try { secretKey = JSON.parse(secretMapRaw).default || ""; } catch { /* checked below */ } }
  if (!url || !secretKey) return response({ error: "خدمة النتائج غير متاحة مؤقتًا." }, 503);
  const admin = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count, error: rateError } = await admin.from("school_result_lookup_attempts")
    .select("created_at", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", since);
  if (rateError) return response({ error: "تعذر تنفيذ البحث الآن." }, 503);
  if ((count || 0) >= 8) return response({ error: "وصلت للحد المؤقت لمحاولات البحث. حاول بعد 10 دقائق." }, 429);
  const { error: logError } = await admin.from("school_result_lookup_attempts").insert({ ip_hash: ipHash });
  if (logError) return response({ error: "تعذر تنفيذ البحث الآن." }, 503);
  await admin.from("school_result_lookup_attempts").delete().lt("created_at", new Date(Date.now() - 86400000).toISOString());
  const escapedName = name.replace(/[\\%_]/g, "\\$&");
  const { data, error } = await admin.from("school_results")
    .select("academic_year,grade,total,max_total,details")
    .eq("is_published", true).ilike("student_name", escapedName).eq("seat_number", seat).limit(2);
  if (error) return response({ error: "تعذر الوصول إلى النتائج حاليًا." }, 503);
  if (!data || data.length !== 1) return response({ error: "لم يتم العثور على نتيجة مطابقة للاسم ورقم الجلوس." }, 404);
  return response({ result: data[0] });
});