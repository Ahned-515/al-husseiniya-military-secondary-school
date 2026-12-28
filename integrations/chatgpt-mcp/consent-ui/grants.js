import { createClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";

const config = window.SCHOOL_OAUTH_CONFIG ?? {};
const supabaseUrl = config.supabaseUrl || window.SCHOOL_SUPABASE_URL || "";
const publishableKey = config.publishableKey || window.SCHOOL_SUPABASE_ANON_KEY || "";
const loading = document.getElementById("loading");
const errorBox = document.getElementById("error");
const signedOut = document.getElementById("signed-out");
const grantList = document.getElementById("grant-list");
const empty = document.getElementById("empty");
const status = document.getElementById("status");
const retryButton = document.getElementById("retry");

let supabase;
let pendingClientId = null;

function showError(message) {
  loading.hidden = true;
  grantList.hidden = true;
  empty.hidden = true;
  signedOut.hidden = true;
  errorBox.textContent = message;
  errorBox.hidden = false;
}

function safeLoginUrl(path, nextPath) {
  const target = new URL(path, window.location.origin);
  if (target.origin !== window.location.origin) throw new Error("Login path must stay on this origin");
  target.searchParams.set("next", nextPath);
  return target.href;
}

function renderGrants(grants) {
  grantList.replaceChildren();
  empty.hidden = grants.length !== 0;
  grantList.hidden = grants.length === 0;

  for (const grant of grants) {
    const card = document.createElement("article");
    card.className = "grant-card";

    const heading = document.createElement("h3");
    heading.textContent = grant.client_name || "تطبيق غير معروف";

    const meta = document.createElement("p");
    meta.className = "grant-meta";
    const date = grant.created_at ? new Date(grant.created_at) : null;
    meta.textContent = date && !Number.isNaN(date.getTime())
      ? "تاريخ منح الوصول: " + date.toLocaleString("ar-EG")
      : "تاريخ منح الوصول غير متاح";

    const scopes = document.createElement("p");
    scopes.className = "grant-scopes";
    const scopeValues = Array.isArray(grant.scopes) ? grant.scopes : [];
    scopes.textContent = scopeValues.length
      ? "الصلاحيات: " + scopeValues.join("، ")
      : "لا توجد صلاحيات إضافية معروضة";

    const revoke = document.createElement("button");
    revoke.type = "button";
    revoke.className = "revoke-button";
    revoke.textContent = "إلغاء وصول هذا التطبيق";
    revoke.addEventListener("click", () => revokeGrant(grant.client_id, grant.client_name || "التطبيق"));

    card.append(heading, meta, scopes, revoke);
    grantList.append(card);
  }
}

async function loadGrants() {
  loading.hidden = false;
  errorBox.hidden = true;
  signedOut.hidden = true;
  grantList.hidden = true;
  empty.hidden = true;
  status.textContent = "";

  if (!supabaseUrl || !publishableKey) {
    showError("لم يتم إعداد عنوان Supabase ومفتاح النشر. راجع ملف الإعدادات.");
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

    const { data, error } = await supabase.auth.oauth.getUserGrants();
    if (error || !Array.isArray(data)) {
      showError("تعذر تحميل قائمة التطبيقات المصرح بها.");
      return;
    }

    loading.hidden = true;
    renderGrants(data);
  } catch {
    showError("حدث خطأ أثناء تحميل التفويضات. تحقق من الاتصال ثم أعد المحاولة.");
  }
}

async function revokeGrant(clientId, clientName) {
  if (!clientId || pendingClientId) return;
  const confirmed = window.confirm(
    "هل تريد إلغاء وصول " + clientName + "؟ ستنتهي جلسات هذا التطبيق وتُبطل رموز التجديد الخاصة به."
  );
  if (!confirmed) return;

  pendingClientId = clientId;
  status.textContent = "جارٍ إلغاء الوصول…";
  for (const button of grantList.querySelectorAll("button")) button.disabled = true;

  try {
    const { error } = await supabase.auth.oauth.revokeGrant(clientId);
    if (error) {
      status.textContent = "تعذر إلغاء الوصول. أعد المحاولة لاحقًا.";
      return;
    }
    await loadGrants();
    status.textContent = "تم إلغاء وصول التطبيق.";
  } catch {
    status.textContent = "حدث خطأ أثناء إلغاء الوصول.";
  } finally {
    pendingClientId = null;
    for (const button of grantList.querySelectorAll("button")) button.disabled = false;
  }
}

retryButton.addEventListener("click", loadGrants);
loadGrants();