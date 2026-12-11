(() => {
  const pageTitles = {
    index: "الرئيسية",
    about: "عن المدرسة",
    activities: "الأنشطة المدرسية",
    calendar: "التقويم المدرسي",
    complaints: "الشكاوى والمقترحات",
    contact: "تواصل معنا",
    faq: "الأسئلة الشائعة",
    forum: "منتدى الطلاب",
    gallery: "معرض الصور",
    honors: "المتفوقون والمكرمون",
    library: "المكتبة المدرسية",
    news: "الأخبار والإعلانات",
    portal: "بوابة الطالب",
    results: "نتائج الامتحانات",
    services: "الخدمات المدرسية",
    "student-corner": "ركن الطالب",
    teachers: "هيئة التدريس والقيادات",
    timetable: "الجداول الدراسية"
  };

  const pageKey = (location.pathname.split("/").pop() || "index.html")
    .replace(/\.html$/i, "")
    .toLowerCase();

  if (!Object.prototype.hasOwnProperty.call(pageTitles, pageKey)) return;
  if (navigator.doNotTrack === "1" || !window.supabase?.createClient ||
      !window.SCHOOL_SUPABASE_URL || !window.SCHOOL_SUPABASE_ANON_KEY) return;

  const getVisitorId = () => {
    const key = "school_analytics_visitor_v1";
    try {
      let value = localStorage.getItem(key);
      if (!value) {
        value = crypto.randomUUID();
        localStorage.setItem(key, value);
      }
      return value;
    } catch (_) {
      try {
        let value = sessionStorage.getItem(key);
        if (!value) {
          value = crypto.randomUUID();
          sessionStorage.setItem(key, value);
        }
        return value;
      } catch (_) {
        return null;
      }
    }
  };

  const visitorId = getVisitorId();
  if (!visitorId) return;

  const recordVisit = async () => {
    if (document.visibilityState !== "visible") return;
    try {
      const client = window.supabase.createClient(
        window.SCHOOL_SUPABASE_URL,
        window.SCHOOL_SUPABASE_ANON_KEY,
        { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
      );
      const { error } = await client.rpc("record_school_page_visit", {
        p_page_key: pageKey,
        p_visitor_id: visitorId
      });
      if (error) console.warn("School page analytics unavailable:", error.message);
    } catch (error) {
      console.warn("School page analytics unavailable:", error);
    }
  };

  window.addEventListener("load", () => window.setTimeout(recordVisit, 1200), { once: true });
})();