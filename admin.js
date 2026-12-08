(() => {
  const $ = id => document.getElementById(id);
  const configured = window.SCHOOL_SUPABASE_URL && !window.SCHOOL_SUPABASE_URL.includes("YOUR-PROJECT") &&
    window.SCHOOL_SUPABASE_ANON_KEY && !window.SCHOOL_SUPABASE_ANON_KEY.includes("YOUR_SUPABASE");
  const status = $("loginStatus");
  let client = null;
  let currentUser = null;

  if (configured && window.supabase?.createClient) {
    client = window.supabase.createClient(window.SCHOOL_SUPABASE_URL, window.SCHOOL_SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    status.textContent = "اتصال قاعدة البيانات جاهز. استخدم حسابًا إداريًا معتمدًا.";
  } else {
    status.textContent = "لوحة الإدارة جاهزة من ناحية الواجهة، لكن يلزم إنشاء مشروع Supabase للمدرسة وإضافة بيانات الاتصال لتفعيل الدخول والحفظ.";
  }

  const setStatus = (message, error = false) => {
    status.textContent = message;
    status.style.background = error ? "#fff0f0" : "#f6f2e8";
    status.style.color = error ? "#a33" : "#806329";
  };

  async function enterDashboard(user) {
    if (!user || user.app_metadata?.role !== "admin") {
      await client.auth.signOut();
      setStatus("هذا الحساب غير مصرح له بدخول لوحة الإدارة.", true);
      return;
    }
    currentUser = user;
    $("loginView").hidden = true;
    $("dashboardView").hidden = false;
    $("logoutBtn").hidden = false;
    $("userLabel").textContent = user.email || "مسؤول الإدارة";
    await loadNews();
  }

  async function loadNews() {
    const list = $("newsList");
    list.innerHTML = '<div class="empty-state">جارٍ تحميل الإعلانات…</div>';
    const { data, error } = await client.from("school_news")
      .select("id,title,body,is_published,created_at")
      .order("created_at", { ascending: false }).limit(50);
    if (error) {
      list.innerHTML = '<div class="empty-state">تعذر تحميل الأخبار. تأكد من تنفيذ ملف إعداد قاعدة البيانات وسياسات الحماية.</div>';
      console.error(error);
      return;
    }
    $("newsCount").textContent = data.length;
    $("publishedCount").textContent = data.filter(item => item.is_published).length;
    if (!data.length) {
      list.innerHTML = '<div class="empty-state">لا توجد إعلانات حتى الآن. يمكنك إضافة أول إعلان.</div>';
      return;
    }
    list.replaceChildren(...data.map(item => {
      const row = document.createElement("article");
      row.className = "news-item";
      const info = document.createElement("div");
      const title = document.createElement("h3");
      const body = document.createElement("p");
      const meta = document.createElement("div");
      title.textContent = item.title;
      body.textContent = item.body;
      meta.className = "news-meta";
      meta.textContent = (item.is_published ? "منشور" : "مسودة") + " • " + new Date(item.created_at).toLocaleDateString("ar-EG");
      info.append(title, body, meta);
      const del = document.createElement("button");
      del.className = "delete-btn";
      del.type = "button";
      del.textContent = "حذف";
      del.addEventListener("click", () => deleteNews(item.id));
      row.append(info, del);
      return row;
    }));
  }

  async function deleteNews(id) {
    if (!confirm("هل تريد حذف هذا الإعلان نهائيًا؟")) return;
    const { error } = await client.from("school_news").delete().eq("id", id);
    if (error) return alert("لم يتم الحذف: " + error.message);
    await loadNews();
  }

  $("loginForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!client) return setStatus("لا يمكن تسجيل الدخول قبل إعداد اتصال Supabase الخاص بالمدرسة.", true);
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    setStatus("جارٍ التحقق من بيانات الدخول…");
    const { data, error } = await client.auth.signInWithPassword({
      email: $("email").value.trim(),
      password: $("password").value
    });
    button.disabled = false;
    if (error) return setStatus("تعذر تسجيل الدخول: تحقق من البيانات أو إعداد الحساب.", true);
    await enterDashboard(data.user);
  });

  $("showNewsForm").addEventListener("click", () => { $("newsForm").hidden = !$("newsForm").hidden; });
  $("cancelNews").addEventListener("click", () => { $("newsForm").reset(); $("newsForm").hidden = true; });
  $("newsForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!client || !currentUser) return;
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    const { error } = await client.from("school_news").insert({
      title: $("newsTitle").value.trim(),
      body: $("newsBody").value.trim(),
      is_published: $("newsPublished").checked,
      created_by: currentUser.id
    });
    button.disabled = false;
    if (error) return alert("تعذر حفظ الإعلان: " + error.message);
    event.currentTarget.reset();
    event.currentTarget.hidden = true;
    await loadNews();
  });

  $("logoutBtn").addEventListener("click", async () => {
    if (client) await client.auth.signOut();
    currentUser = null;
    $("dashboardView").hidden = true;
    $("loginView").hidden = false;
    $("logoutBtn").hidden = true;
    $("userLabel").textContent = "غير مسجل الدخول";
  });

  document.querySelectorAll(".side-link").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".side-link").forEach(item => item.classList.remove("active"));
      button.classList.add("active");
      const labels = { overview: "لوحة الإدارة", news: "الأخبار والإعلانات", content: "محتوى الموقع", users: "المستخدمون", messages: "الشكاوى والمقترحات", settings: "الإعدادات" };
      $("pageTitle").textContent = labels[button.dataset.view] || "لوحة الإدارة";
      if (button.dataset.view !== "overview" && button.dataset.view !== "news") {
        alert("هذا القسم ضمن المرحلة التالية من تطوير لوحة الإدارة.");
      } else {
        $("newsPanel").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  });

  if (client) {
    client.auth.getSession().then(({ data }) => {
      if (data.session) enterDashboard(data.session.user);
    });
    client.auth.onAuthStateChange((_event, session) => {
      if (session?.user) enterDashboard(session.user);
    });
  }
})();