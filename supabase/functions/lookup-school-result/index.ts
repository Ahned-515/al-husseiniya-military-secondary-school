import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigin = "https://ahned-515.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store"
};
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" }
});
function normalizeName(value: string) {
  return value.normalize("NFC").trim().replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱىة]/g, c => ({ "أ":"ا", "إ":"ا", "آ":"ا", "ٱ":"ا", "ى":"ي", "ة":"ه" }[c] ?? c))
    .replace(/\s+/g, " ").toLowerCase();
}
function normalizeSeat(value: string) {
  return value.trim().replace(/[^0-9A-Za-z\u0660-\u0669\u06F0-\u06F9]/g, "")
    .replace(/[٠-٩۰-۹]/g, d => String(d.charCodeAt(0) >= 0x06F0 ? d.charCodeAt(0)-0x06F0 : d.charCodeAt(0)-0x0660));
}
async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map(v => v.toString(16).padStart(2,"0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.headers.get("origin") !== allowedOrigin) return respond({ error: "طلب غير مسموح." }, 403);
  if (req.method !== "POST") return respond({ error: "طريقة الطلب غير مدعومة." }, 405);
  if (!(req.headers.get("content-type") || "").toLowerCase().includes("application/json")) return respond({error:"صيغة الطلب غير صحيحة."},415);

  const token = (req.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return respond({ error: "سجّل الدخول من بوابة الطالب بحساب معتمد للاستعلام عن النتيجة." }, 401);

  let raw = "";
  try {
    raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > 2048) return respond({ error: "الطلب أكبر من المسموح." }, 413);
  } catch { return respond({ error: "بيانات البحث غير صحيحة." }, 400); }
  let body: { name?: string; seat_number?: string };
  try { body = JSON.parse(raw); } catch { return respond({ error: "بيانات البحث غير صحيحة." }, 400); }
  const name = typeof body.name === "string" ? normalizeName(body.name) : "";
  const seat = typeof body.seat_number === "string" ? normalizeSeat(body.seat_number) : "";
  if (name.length < 4 || name.length > 160 || seat.length < 2 || seat.length > 20) {
    return respond({ error: "أدخل الاسم الكامل ورقم الجلوس بصورة صحيحة." }, 400);
  }

  const url = Deno.env.get("SUPABASE_URL") || "";
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || (() => {
    try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default || ""; } catch { return ""; }
  })();
  if (!url || !secret) return respond({ error: "خدمة النتائج غير متاحة مؤقتًا." }, 503);
  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) return respond({ error: "انتهت جلسة الدخول. سجّل الدخول مرة أخرى." }, 401);
  const userId = authData.user.id;

  // Enforce both network and account limits before any profile or seat lookup.
  const ip = (req.headers.get("cf-connecting-ip") || "unknown").trim();
  const keys = [await sha256("ip:" + ip + ":" + secret), await sha256("user:" + userId + ":" + secret)];
  for (const key of keys) {
    const { data: reservation, error } = await admin.rpc("reserve_school_result_lookup", { p_ip_hash: key }).maybeSingle();
    if (error || !reservation) return respond({ error: "تعذر تنفيذ البحث الآن. حاول لاحقًا." }, 503);
    if (!reservation.allowed) return respond({ error: "وصلت للحد المؤقت لمحاولات البحث. حاول بعد 10 دقائق." }, 429);
  }
  await admin.from("school_result_lookup_attempts").delete()
    .lt("created_at", new Date(Date.now() - 86400000).toISOString());

  const { data: profile, error: profileError } = await admin.from("user_profiles")
    .select("id,role,status,seat_number").eq("id", userId).maybeSingle();
  if (profileError || !profile || profile.status !== "approved" || !["student","guardian"].includes(profile.role)) {
    return respond({ error: "الحساب غير معتمد أو غير مخوّل للاستعلام عن النتائج." }, 403);
  }

  let allowedSeats: string[] = [];
  if (profile.role === "student") {
    if (profile.seat_number) allowedSeats = [normalizeSeat(profile.seat_number)];
  } else {
    const { data: links, error: linksError } = await admin.from("guardian_student_links")
      .select("student_id").eq("guardian_id", userId).eq("status", "approved").limit(5);
    if (linksError) return respond({ error: "تعذر التحقق من ارتباط الحساب بالطالب." }, 503);
    const ids = (links || []).map(x => x.student_id).filter(Boolean);
    if (ids.length) {
      const { data: students, error: studentsError } = await admin.from("user_profiles")
        .select("seat_number").in("id", ids).eq("role", "student").eq("status", "approved");
      if (studentsError) return respond({ error: "تعذر التحقق من بيانات الطالب." }, 503);
      allowedSeats = (students || []).map(x => normalizeSeat(x.seat_number || "")).filter(Boolean);
    }
  }
  if (!allowedSeats.includes(seat)) return respond({ error: "لا توجد نتيجة مطابقة للحساب والبيانات المدخلة." }, 200);

  const { data: batches, error: batchError } = await admin.from("school_result_batches")
    .select("id,title,academic_year,created_at").eq("is_published", true)
    .order("created_at", { ascending: false }).limit(100);
  if (batchError) return respond({ error: "تعذر الوصول إلى النتائج حاليًا." }, 503);
  const batchIds = (batches || []).map(x => x.id);
  if (!batchIds.length) return respond({ error: "لا توجد نتيجة مطابقة." }, 200);

  const { data: matches, error: resultError } = await admin.from("school_student_results")
    .select("student_name,seat_number,grades,batch_id").eq("normalized_name", name)
    .eq("seat_number", seat).in("batch_id", batchIds).limit(2);
  if (resultError) return respond({ error: "تعذر الوصول إلى النتائج حاليًا." }, 503);
  const batchById = new Map((batches || []).map(x => [x.id, x]));
  const match = (matches || []).find(x => batchById.has(x.batch_id));
  if (!match) return respond({ error: "لا توجد نتيجة مطابقة للحساب والبيانات المدخلة." }, 200);
  const batch = batchById.get(match.batch_id)!;
  return respond({ result: { student_name: match.student_name, seat_number: match.seat_number,
    exam_title: batch.title, academic_year: batch.academic_year, grades: match.grades } });
});