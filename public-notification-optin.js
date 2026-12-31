(() => {
  "use strict";
  if (window.__schoolPublicPushInit) return;
  window.__schoolPublicPushInit = true;

  const KEY = "husseiniya-public-push-prompt-snooze-v2";
  const COOLDOWN = 48 * 60 * 60 * 1000;
  const SUPABASE_URL = window.SCHOOL_SUPABASE_URL || "";
  const API_KEY = window.SCHOOL_SUPABASE_ANON_KEY || "";
  const FUNCTION_URL = SUPABASE_URL.replace(/\/$/, "") + "/functions/v1/public-web-push";
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window) || !API_KEY) return;

  async function call(action, extra = {}) {
    const response = await fetch(FUNCTION_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": API_KEY },
      body: JSON.stringify({ action, ...extra })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "تعذر الاتصال بخدمة الإشعارات.");
    return data;
  }

  function urlBase64ToUint8Array(value) {
    const padding = "=".repeat((4 - value.length % 4) % 4);
    const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(base64);
    return Uint8Array.from(raw, char => char.charCodeAt(0));
  }

  async function activatePush() {
    const registration = await navigator.serviceWorker.register("./sw.js?v=20261231-stable-background-update-v1", { updateViaCache: "none" });
    await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const config = await call("get_public_key");
      if (!config.publicKey) throw new Error("مفتاح الإشعارات غير متاح.");
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(config.publicKey)
      });
    }
    await call("subscribe", { subscription: subscription.toJSON() });
    try { localStorage.setItem(KEY, String(Date.now() + 365 * 24 * 60 * 60 * 1000)); } catch {}
    return true;
  }

  async function showPrompt() {
    if (document.getElementById("schoolPublicNotificationPrompt") || Notification.permission !== "default") return;
    try { if (Date.now() < Number(localStorage.getItem(KEY) || 0)) return; } catch {}
    const style = document.createElement("style");
    style.textContent = `
      #schoolPublicNotificationPrompt{position:fixed;z-index:9999;bottom:18px;right:16px;width:min(390px,calc(100vw - 32px));background:#fff;color:#172b3b;border:1px solid #e5d4ad;border-radius:16px;box-shadow:0 14px 42px #102b4630;padding:17px;font-family:Cairo,Arial,sans-serif;direction:rtl}
      #schoolPublicNotificationPrompt .spn-head{display:flex;align-items:center;gap:10px;margin-bottom:8px}
      #schoolPublicNotificationPrompt .spn-icon{width:40px;height:40px;display:grid;place-items:center;border-radius:12px;background:#102b46;color:#f0d28d;font-size:21px;flex:none}
      #schoolPublicNotificationPrompt h2{font-size:15px;margin:0;color:#102b46}
      #schoolPublicNotificationPrompt p{font-size:12px;line-height:1.9;color:#687b8c;margin:6px 0 12px}
      #schoolPublicNotificationPrompt .spn-actions{display:flex;gap:8px}
      #schoolPublicNotificationPrompt button{border:0;border-radius:9px;padding:9px 12px;font:700 12px Cairo,Arial,sans-serif;cursor:pointer}
      #schoolPublicNotificationPrompt .spn-enable{background:#d8b15e;color:#172b3b;flex:1}
      #schoolPublicNotificationPrompt .spn-later{background:#edf2f6;color:#34495b}
      #schoolPublicNotificationPrompt .spn-close{margin-right:auto;background:transparent;color:#687b8c;padding:2px 7px;font-size:19px}
      #schoolPublicNotificationPrompt .spn-status{font-size:11px;margin:9px 0 0;color:#315b42}
      #schoolPublicNotificationPrompt button:focus-visible{outline:3px solid #d8b15e;outline-offset:2px}
      body.dark #schoolPublicNotificationPrompt{background:#172a3c;color:#e6edf3;border-color:#806b43}
      body.dark #schoolPublicNotificationPrompt h2{color:#f0cb78}
      body.dark #schoolPublicNotificationPrompt .spn-later{background:#263d51;color:#e6edf3}
      @media(max-width:480px){#schoolPublicNotificationPrompt{bottom:10px;right:10px;width:calc(100vw - 20px)}}
    `;
    document.head.appendChild(style);
    const box = document.createElement("aside");
    box.id = "schoolPublicNotificationPrompt";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-labelledby", "schoolPublicNotificationTitle");
    box.innerHTML = `
      <div class="spn-head"><span class="spn-icon" aria-hidden="true">🔔</span>
      <div><h2 id="schoolPublicNotificationTitle">إشعارات مدرسة الحسينية</h2></div>
      <button class="spn-close" type="button" aria-label="إغلاق">×</button></div>
      <p>تابع أخبار المدرسة والإعلانات والصور والفيديوهات فور نشرها. فعّل الإشعارات لتصلك التنبيهات حتى عند إغلاق الموقع.</p>
      <div class="spn-actions"><button class="spn-enable" type="button">تفعيل الإشعارات</button>
      <button class="spn-later" type="button">لاحقًا</button></div>
      <p class="spn-status" role="status" aria-live="polite" hidden></p>`;
    document.body.appendChild(box);
    const status = box.querySelector(".spn-status");
    const close = () => box.remove();
    const snooze = () => { try { localStorage.setItem(KEY, String(Date.now() + COOLDOWN)); } catch {} close(); };
    box.querySelector(".spn-close").addEventListener("click", snooze);
    box.querySelector(".spn-later").addEventListener("click", snooze);
    box.querySelector(".spn-enable").addEventListener("click", async event => {
      const button = event.currentTarget;
      button.disabled = true;
      button.textContent = "جارٍ التفعيل…";
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") throw new Error(permission === "denied"
          ? "تم رفض الإذن من المتصفح. يمكنك تغييره لاحقًا من إعدادات الموقع في Chrome."
          : "لم يتم منح الإذن. يمكنك المحاولة مرة أخرى لاحقًا.");
        await activatePush();
        status.hidden = false;
        status.textContent = "تم تفعيل الاشتراك بنجاح. ستصلك أخبار المدرسة وإعلاناتها على هذا الجهاز.";
        button.hidden = true;
        box.querySelector(".spn-later").textContent = "إغلاق";
        box.querySelector(".spn-later").onclick = close;
      } catch (error) {
        status.hidden = false;
        status.textContent = error?.message || "تعذر تفعيل الإشعارات الآن. حاول مرة أخرى.";
        button.disabled = false;
        button.textContent = "إعادة المحاولة";
      }
    });
  }

  function addGrantedPushControl() {
    if (document.getElementById("schoolPushCheckButton")) return;
    const button = document.createElement("button");
    button.id = "schoolPushCheckButton";
    button.type = "button";
    button.textContent = "🔔 فحص إشعارات المدرسة";
    button.style.cssText = "position:fixed;z-index:9998;bottom:14px;left:12px;border:0;border-radius:999px;padding:10px 15px;background:#102b46;color:#f0d28d;font:700 12px Cairo,Arial,sans-serif;box-shadow:0 5px 20px #102b4640;cursor:pointer;direction:rtl";
    const status = document.createElement("span");
    status.setAttribute("role","status");
    status.style.cssText = "position:fixed;z-index:9998;bottom:60px;left:12px;max-width:min(340px,calc(100vw - 24px));padding:9px 12px;border-radius:10px;background:#fff;color:#172b3b;box-shadow:0 5px 20px #102b4630;font:12px Cairo,Arial,sans-serif;direction:rtl;display:none";
    document.body.append(button,status);
    button.addEventListener("click", async () => {
      button.disabled = true;
      button.textContent = "جارٍ فحص الاشتراك…";
      status.style.display = "block";
      try {
        await activatePush();
        status.textContent = "تم تسجيل هذا الجهاز في خدمة إشعارات المدرسة. لم نرسل إشعارًا تجريبيًا بعد.";
        button.textContent = "✓ إشعارات المدرسة";
      } catch (error) {
        status.textContent = error?.message || "تعذر تسجيل الجهاز. حاول مرة أخرى.";
        button.textContent = "إعادة فحص الإشعارات";
      } finally {
        button.disabled = false;
      }
    });
  }

  window.addEventListener("load", () => {
    window.setTimeout(() => {
      if (Notification.permission === "granted") {
        addGrantedPushControl();
        activatePush().catch(error => console.warn("School Web Push subscription:", error));
      } else if (Notification.permission === "default") {
        showPrompt();
      }
    }, 1800);
  }, { once: true });
})();