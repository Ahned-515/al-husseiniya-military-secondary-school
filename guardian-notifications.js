import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getMessaging, getToken, isSupported } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging.js";

const firebaseConfig = {
  apiKey: "AIzaSyBWgq6ZvF8Qm5HFBZijDgOAwTYn6PWY44U",
  authDomain: "husseiniya-school1.firebaseapp.com",
  projectId: "husseiniya-school1",
  storageBucket: "husseiniya-school1.firebasestorage.app",
  messagingSenderId: "514217882452",
  appId: "1:514217882452:web:79ef793daa00a73eb68ec1"
};
const vapidKey = "BMY6I_djlx6LqBvs09kEh0jTnlGawsO_U0wLEuf3wMgVSp6LQGPfy8XiupZUS6k-caj7h2qTY3i6D6Q03K-YSBY";
const supabaseUrl = "https://qkmegnzwaqcunpmuvbxq.supabase.co";
const supabaseAnonKey = "sb_publishable_DDfBqYkCFBeTDaFWYSW48Q_bMQofWTA";
const form = document.getElementById("guardianPushForm");
const codeInput = document.getElementById("enrollmentCode");
const consent = document.getElementById("guardianConsent");
const button = document.getElementById("activatePushBtn");
const status = document.getElementById("guardianPushStatus");

form.addEventListener("submit", async event => {
  event.preventDefault();
  const code = codeInput.value.trim().toUpperCase();
  if (!/^[A-F0-9]{18}$/.test(code) || !consent.checked) {
    status.textContent = "أدخل رمزًا صحيحًا وفعّل الموافقة أولًا.";
    return;
  }
  button.disabled = true;
  status.textContent = "جارٍ تهيئة خدمة الإشعارات…";
  try {
    if (!("serviceWorker" in navigator) || !("Notification" in window) || !(await isSupported())) {
      throw new Error("هذا المتصفح لا يدعم إشعارات الويب المطلوبة. جرّب Chrome على جهاز Android أو افتح الموقع من متصفح مدعوم.");
    }
    const permission = await Notification.requestPermission();
    if (permission !== "granted") throw new Error("لم تسمح بالإشعارات. فعّل إذن الإشعارات من إعدادات المتصفح ثم حاول مجددًا.");
    const registration = await navigator.serviceWorker.register("./sw.js?v=20261228-push-v1", { scope: "./" });
    await navigator.serviceWorker.ready;
    const app = initializeApp(firebaseConfig);
    const messaging = getMessaging(app);
    const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
    if (!token) throw new Error("لم يتمكن المتصفح من إنشاء اشتراك الإشعارات. حاول مرة أخرى.");
    const response = await fetch(supabaseUrl + "/functions/v1/manage-guardian-push", {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": supabaseAnonKey },
      body: JSON.stringify({
        action: "redeem_enrollment_code",
        code,
        fcm_token: token,
        user_agent: navigator.userAgent
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "تعذر تفعيل الإشعارات. راجع إدارة المدرسة.");
    status.textContent = result.message || "تم تفعيل إشعارات المدرسة على هذا الجهاز.";
    form.reset();
    codeInput.disabled = true;
    consent.disabled = true;
    button.textContent = "تم تفعيل الإشعارات";
    button.disabled = true;
  } catch (error) {
    status.textContent = error.message || "حدث خطأ أثناء تفعيل الإشعارات.";
    button.disabled = false;
  }
});
