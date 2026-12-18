import { createClient } from "npm:@supabase/supabase-js@2";
const origin = "https://ahned-515.github.io";
const cors = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Vary": "Origin",
  "X-Content-Type-Options": "nosniff"
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=120" }
});
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.headers.get("origin") !== origin) return reply({ error: "طلب غير مسموح." }, 403);
  if (req.method !== "GET") return reply({ error: "طريقة الطلب غير مدعومة." }, 405);
  const url = Deno.env.get("SUPABASE_URL") || "";
  let publishable = "";
  try { publishable = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default || ""; } catch {}
  publishable = publishable || req.headers.get("apikey") || "";
  if (!url || !publishable) return reply({ error: "المعرض غير متاح مؤقتًا." }, 503);
  const publicClient = createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await publicClient.from("school_gallery")
    .select("id,title,caption,storage_path,created_at")
    .eq("is_published", true).order("created_at", { ascending: false }).limit(30);
  if (error) return reply({ error: "تعذر تحميل الصور." }, 503);
  if (!data?.length) return reply({ items: [] });
  const { data: signed, error: signError } = await publicClient.storage.from("school-gallery")
    .createSignedUrls(data.map(item => item.storage_path), 3600);
  if (signError || !signed) return reply({ error: "تعذر تجهيز صور المعرض." }, 503);
  const urlByPath = new Map(signed.map(item => [item.path, item.signedUrl]));
  return reply({ items: data.map(item => ({
    id: item.id, title: item.title, caption: item.caption,
    created_at: item.created_at, image_url: urlByPath.get(item.storage_path) || ""
  })) });
});