(() => {
  "use strict";
  const KEY = "husseiniya-public-push-prompt-snooze-v1";
  const COOLDOWN = 48 * 60 * 60 * 1000;
  if (!("Notification" in window) || !("serviceWorker" in navigator)) return;
  if (Notification.permission !== "default") return;
  try { if (Date.now() < Number(localStorage.getItem(KEY) || 0)) return; } catch {}

  const showPrompt = () => {
    if (document.getElementById("schoolPublicNotificationPrompt") || Notification.permission !== "default") return;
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
      <p>تابع أخبار المدرسة والإعلانات والصور والفيديوهات فور نشرها. فعّل الإشعارات لتصلك التنبيهات على هذا الجهاز.</p>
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
        if (permission === "granted") {
          status.hidden = false;
          status.textContent = "تم السماح بإشعارات المتصفح. يتطلب وصول التنبيهات الفعلية استكمال ربط خدمة الإرسال الآمنة.";
          button.hidden = true;
          box.querySelector(".spn-later").textContent = "إغلاق";
          box.querySelector(".spn-later").onclick = close;
          try {
            const registration = await navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" });
            await registration.update();
          } catch (error) { console.warn("School service worker registration failed:", error); }
          try { localStorage.setItem(KEY, String(Date.now() + 365 * 24 * 60 * 60 * 1000)); } catch {}
        } else if (permission === "denied") {
          status.hidden = false;
          status.textContent = "تم رفض الإذن من المتصفح. يمكنك تغييره لاحقًا من إعدادات الموقع في Chrome.";
          button.hidden = true;
          box.querySelector(".spn-later").textContent = "إغلاق";
          box.querySelector(".spn-later").onclick = close;
        } else {
          button.disabled = false;
          button.textContent = "تفعيل الإشعارات";
          status.hidden = false;
          status.textContent = "لم يتم منح الإذن. يمكنك المحاولة مرة أخرى لاحقًا.";
        }
      } catch {
        button.disabled = false;
        button.textContent = "تفعيل الإشعارات";
        status.hidden = false;
        status.textContent = "تعذر طلب الإذن الآن. حاول مرة أخرى لاحقًا.";
      }
    });
  };
  window.addEventListener("load", () => window.setTimeout(showPrompt, 9000), { once: true });
})();