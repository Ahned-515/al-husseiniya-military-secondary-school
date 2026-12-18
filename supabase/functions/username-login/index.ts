import { createClient } from "npm:@supabase/supabase-js@2";

const origin = "https://ahned-515.github.io";
const cors = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin"
};
async function hashIdentifier(value: string, pepper: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pepper),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map(v => v.toString(16).padStart(2, "0")).join("");
}
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...cors, "Content-Type": "application/json; charset=utf-8" }
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.headers.get("origin") !== origin) return reply({ error: "طلب غير مسموح." }, 403);
  if (req.method !== "POST") return reply({ error: "طريقة الطلب غير مدعومة." }, 405);

  let body: { username?: string; password?: string };
  try { body = await req.json(); } catch { return reply({ error: "بيانات الدخول غير صحيحة." }, 400); }
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!/^[a-z0-9._-]{3,24}$/.test(username) || password.length < 1 || password.length > 128) {
    return reply({ error: "اسم المستخدم أو كلمة المرور غير صحيحة." }, 400);
  }

  const url = Deno.env.get("SUPABASE_URL") || "";
  let publishable = "";
  let secret = "";
  try {
    publishable = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default || "";
    secret = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default || "";
  } catch {}
  if (!url || !publishable || !secret) return reply({ error: "خدمة تسجيل الدخول غير متاحة حاليًا." }, 503);

  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const ip = (req.headers.get("cf-connecting-ip") || "unknown").trim();
  const ipHash = await hashIdentifier("ip:" + ip, secret);
  const identifierHash = await hashIdentifier("username:" + username, secret);
  const { data: limit, error: limitError } = await admin.rpc("reserve_school_username_login_attempt", {
    p_ip_hash: ipHash, p_identifier_hash: identifierHash
  }).maybeSingle();
  if (limitError || !limit) return reply({ error: "خدمة تسجيل الدخول غير متاحة حاليًا." }, 503);
  if (!limit.allowed) return reply({ error: "تم إيقاف المحاولة مؤقتًا لكثرة المحاولات. حاول بعد 15 دقيقة." }, 429);
  await admin.from("school_username_login_attempts").delete()
    .lt("created_at", new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString());
  const { data: profile, error: lookupError } = await admin
    .from("user_profiles")
    .select("id")
    .ilike("username", username)
    .maybeSingle();

  if (lookupError || !profile?.id) {
    return reply({ error: "اسم المستخدم أو كلمة المرور غير صحيحة." }, 401);
  }

  const { data: userData, error: userError } = await admin.auth.admin.getUserById(profile.id);
  const email = userData?.user?.email;
  if (userError || !email) return reply({ error: "اسم المستخدم أو كلمة المرور غير صحيحة." }, 401);

  const authClient = createClient(url, publishable, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  const { data, error } = await authClient.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    return reply({ error: "اسم المستخدم أو كلمة المرور غير صحيحة. تأكد من بياناتك وحاول مرة أخرى." }, 401);
  }

  return reply({
    session: {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token
    }
  });
});