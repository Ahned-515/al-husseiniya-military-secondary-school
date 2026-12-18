import { createClient } from "npm:@supabase/supabase-js@2";

const origin = "https://ahned-515.github.io";
const cors = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin"
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });

async function hashIdentifier(value: string, pepper: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(pepper), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map(value => value.toString(16).padStart(2, "0")).join("");
}


async function finalizeAttempt(admin: ReturnType<typeof createClient>, attemptId: number, succeeded: boolean, failureCode: string | null): Promise<boolean> {
  const { error } = await admin.from("school_admin_login_attempts")
    .update({ succeeded, failure_code: failureCode })
    .eq("id", attemptId);
  return !error;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.headers.get("origin") !== origin) return reply({ error: "طلب غير مسموح." }, 403);
  if (req.method !== "POST") return reply({ error: "طريقة الطلب غير مدعومة." }, 405);

  let body: { identity?: string; username?: string; password?: string };
  try { body = await req.json(); } catch { return reply({ error: "بيانات الدخول غير صحيحة." }, 400); }

  const identity = String(body.identity || body.username || "").trim().toLowerCase();
  const password = String(body.password || "");
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity) && identity.length <= 254;
  const isUsername = /^[a-z0-9_]{3,30}$/.test(identity);
  if ((!isEmail && !isUsername) || password.length < 8 || password.length > 128) {
    return reply({ error: "اسم المستخدم أو كلمة المرور غير صحيحة." }, 400);
  }

  const url = Deno.env.get("SUPABASE_URL") || "";
  const publishableMap = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}";
  const secretMap = Deno.env.get("SUPABASE_SECRET_KEYS") || "{}";
  let publishable = "", secret = "";
  try {
    publishable = JSON.parse(publishableMap).default || "";
    secret = JSON.parse(secretMap).default || "";
  } catch { /* handled below */ }
  if (!url || !publishable || !secret) return reply({ error: "خدمة تسجيل الدخول غير متاحة حاليًا." }, 503);

  const identifierHash = await hashIdentifier(identity, secret);
  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const ip = (req.headers.get("cf-connecting-ip") || "unknown").trim();
  const ipHash = await hashIdentifier("ip:" + ip, secret);
  const loginIdentifierHash = await hashIdentifier("login:" + identity, secret);
  const { data: networkLimit, error: networkLimitError } = await admin.rpc("reserve_school_username_login_attempt", {
    p_ip_hash: ipHash, p_identifier_hash: loginIdentifierHash
  }).maybeSingle();
  if (networkLimitError || !networkLimit) return reply({ error: "خدمة تسجيل الدخول غير متاحة حاليًا." }, 503);
  if (!networkLimit.allowed) return reply({ error: "تم إيقاف المحاولة مؤقتًا لكثرة المحاولات. حاول بعد 15 دقيقة." }, 429);
  await admin.from("school_username_login_attempts").delete()
    .lt("created_at", new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString());
  const identifierType = isEmail ? "email" : "username";
  const { data: attemptId, error: reserveError } = await admin.rpc("reserve_school_admin_login_attempt", {
    p_identifier_hash: identifierHash,
    p_identifier_type: identifierType
  });
  if (reserveError) return reply({ error: "خدمة تسجيل الدخول غير متاحة حاليًا." }, 503);
  if (attemptId === null || attemptId === undefined) {
    return reply({ error: "تم إيقاف المحاولة مؤقتًا لكثرة المحاولات. حاول بعد 15 دقيقة." }, 429);
  }
  // Keep the audit table bounded without storing passwords, IP addresses, or raw identifiers.
  await admin.from("school_admin_login_attempts").delete()
    .lt("attempted_at", new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString());

  let email = identity;
  if (isUsername) {
    const { data: account, error: accountError } = await admin
      .from("school_admin_accounts")
      .select("user_id,is_active")
      .eq("username", identity)
      .maybeSingle();
    if (accountError) return reply({ error: "خدمة تسجيل الدخول غير متاحة حاليًا." }, 503);
    if (!account || !account.is_active) {
      if (!await finalizeAttempt(admin, attemptId, false, "invalid_credentials")) {
        return reply({ error: "خدمة تسجيل الدخول غير متاحة حاليًا." }, 503);
      }
      return reply({ error: "اسم المستخدم أو كلمة المرور غير صحيحة." }, 401);
    }
    const { data: target, error: targetError } = await admin.auth.admin.getUserById(account.user_id);
    if (targetError || !target.user?.email) {
      if (!await finalizeAttempt(admin, attemptId, false, "invalid_credentials")) {
        return reply({ error: "خدمة تسجيل الدخول غير متاحة حاليًا." }, 503);
      }
      return reply({ error: "اسم المستخدم أو كلمة المرور غير صحيحة." }, 401);
    }
    email = target.user.email;
  }

  const authClient = createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await authClient.auth.signInWithPassword({ email, password });
  if (error || !data.session || !data.user) {
    if (!await finalizeAttempt(admin, attemptId, false, "invalid_credentials")) {
      return reply({ error: "خدمة تسجيل الدخول غير متاحة حاليًا." }, 503);
    }
    return reply({ error: "اسم المستخدم أو كلمة المرور غير صحيحة." }, 401);
  }

  const role = data.user.app_metadata?.role;
  const permissions = data.user.app_metadata?.school_permissions;
  const allowed = role === "admin" || (role === "school_staff" && Array.isArray(permissions) && permissions.length > 0);
  if (!allowed) {
    await authClient.auth.signOut();
    if (!await finalizeAttempt(admin, attemptId, false, "not_admin")) {
      await authClient.auth.signOut();
      return reply({ error: "خدمة تسجيل الدخول غير متاحة حاليًا." }, 503);
    }
    return reply({ error: "هذا الحساب غير مصرح له بدخول لوحة الإدارة." }, 403);
  }

  const auditRecorded = await finalizeAttempt(admin, attemptId, true, null);
  if (!auditRecorded) {
    await authClient.auth.signOut();
    return reply({ error: "تعذر تسجيل عملية الدخول بأمان. حاول مرة أخرى." }, 503);
  }
  return reply({ session: data.session });
});