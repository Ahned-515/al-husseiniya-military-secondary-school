import { createClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";

const config = window.SCHOOL_OAUTH_CONFIG ?? {};
const supabaseUrl = config.supabaseUrl || window.SCHOOL_SUPABASE_URL || "";
const publishableKey = config.publishableKey || window.SCHOOL_SUPABASE_ANON_KEY || "";
const loading = document.getElementById("loading");
const errorBox = document.getElementById("error");
const consent = document.getElementById("consent");
const signedOut = document.getElementById("signed-out");
const status = document.getElementById("status");
const approveButton = document.getElementById("approve");
const denyButton = document.getElementById("deny");
const retryButton = document.getElementById("retry");

const params = new URLSearchParams(window.location.search);
const authorizationId = params.get("authorization_id");

let supabase;
let decisionInProgress = false;

function showError(message) {
  loading.hidden = true;
  consent.hidden = true;
  signedOut.hidden = true;
  errorBox.textContent = message;
  errorBox.hidden = false;
}

function setBusy(busy, message = "") {
  decisionInProgress = busy;
  approveButton.disabled = busy;
  denyButton.disabled = busy;
  status.textContent = message;
}

function safeRedirect(urlValue) {
  const target = new URL(urlValue);
  const isLocalDevelopment = target.hostname === "localhost" || target.hostname === "127.0.0.1";
  if (target.protocol !== "https:" && !(isLocalDevelopment && target.protocol === "http:")) {
    throw new Error("Unsafe redirect protocol");
  }
  window.location.assign(target.href);
}

function safeLoginUrl(path, nextPath) {
  const target = new URL(path, window.location.origin);
  if (target.origin !== window.location.origin) {
    throw new Error("Login path must stay on this origin");
  }
  target.searchParams.set("next", nextPath);
  return target.href;
}

function displayScope(scope) {
  const labels = {
    openid: "التحقق من هوية الحساب (openid)",
    profile: "معلومات الملف الشخصي (profile)",
    email: "عنوان البريد الإلكتروني (email)",
    offline_access: "إمكانية تجديد الجلسة (offline_access)"
  };
  const list = document.getElementById("scope-list");
  list.replaceChildren();
  const items = String(scope ?? "").split(/\s+/).filter(Boolean);
  if (items.length === 0) {
    const item = document.createElement("li");
    item.textContent = "لم يحدد التطبيق نطاقات إضافية.";
    list.append(item);
    return;
  }
  for (const itemValue of items) {
    const item = document.createElement("li");
    item.textContent = labels[itemValue] ?? itemValue;
    list.append(item);
  }
}

async function loadAuthorization() {
  errorBox.hidden = true;
  consent.hidden = true;
  signedOut.hidden = true;
  loading.hidden = false;
  status.textContent = "";

  if (!authorizationId || authorizationId.length > 512) {
    showError("طلب التفويض غير مكتمل أو غير صالح. افتح عملية الربط من التطبيق مرة أخرى.");
    return;
  }

  if (!supabaseUrl || !publishableKey) {
    showError("لم يتم إعداد عنوان Supabase ومفتاح النشر. راجع ملف الإعدادات قبل تشغيل شاشة الموافقة.");
    return;
  }

  try {
    const authOptions = { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true };
    if (config.storageKey) authOptions.storageKey = config.storageKey;
    supabase = createClient(supabaseUrl, publishableKey, { auth: authOptions });

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      loading.hidden = true;
      if (config.loginPath) {
        const nextPath = window.location.pathname + window.location.search;
        window.location.assign(safeLoginUrl(config.loginPath, nextPath));
        return;
      }
      signedOut.hidden = false;
      return;
    }

    const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
    if (error || !data) {
      showError("تعذر التحقق من طلب التفويض. قد يكون الطلب منتهي الصلاحية أو غير صالح.");
      return;
    }

    if (!("authorization_id" in data)) {
      safeRedirect(data.redirect_url);
      return;
    }

    document.getElementById("client-name").textContent = data.client?.name || "تطبيق غير معروف";
    document.getElementById("redirect-uri").textContent = data.redirect_uri || "غير متاح";
    displayScope(data.scope);
    loading.hidden = true;
    consent.hidden = false;
  } catch {
    showError("حدث خطأ أثناء تحميل طلب التفويض. تحقق من الاتصال ثم أعد المحاولة.");
  }
}

async function submitDecision(decision) {
  if (decisionInProgress || !supabase || !authorizationId) return;
  setBusy(true, decision === "approve" ? "جارٍ إرسال الموافقة…" : "جارٍ إرسال الرفض…");
  try {
    const result = decision === "approve"
      ? await supabase.auth.oauth.approveAuthorization(authorizationId)
      : await supabase.auth.oauth.denyAuthorization(authorizationId);

    if (result.error || !result.data?.redirect_url) {
      setBusy(false);
      status.textContent = "لم يكتمل القرار. قد يكون الطلب منتهي الصلاحية؛ ابدأ الربط من جديد.";
      return;
    }
    safeRedirect(result.data.redirect_url);
  } catch {
    setBusy(false);
    status.textContent = "تعذر تنفيذ القرار. أعد بدء عملية الربط وحاول مرة أخرى.";
  }
}

approveButton.addEventListener("click", () => submitDecision("approve"));
denyButton.addEventListener("click", () => submitDecision("deny"));
retryButton.addEventListener("click", loadAuthorization);

loadAuthorization();