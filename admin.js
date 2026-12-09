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
    await loadGallery();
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


  const galleryBucket = "school-gallery";
  const galleryStatus = $("galleryStatus");
  function setGalleryStatus(message, error = false) {
    if (!galleryStatus) return;
    galleryStatus.textContent = message;
    galleryStatus.style.background = error ? "#fff0f0" : "#f6f2e8";
    galleryStatus.style.color = error ? "#a33" : "#806329";
  }

  async function loadGallery() {
    const list = $("adminGalleryList");
    if (!list || !client || !currentUser) return;
    list.replaceChildren();
    const loading = document.createElement("div");
    loading.className = "empty-state";
    loading.textContent = "جارٍ تحميل الصور…";
    list.append(loading);
    const { data, error } = await client.from("school_gallery")
      .select("id,title,caption,storage_path,is_published,created_at")
      .order("created_at", { ascending: false }).limit(100);
    if (error) {
      list.replaceChildren();
      const message = document.createElement("div");
      message.className = "empty-state";
      message.textContent = "تعذر تحميل المعرض. تحقق من إعدادات قاعدة البيانات.";
      list.append(message);
      console.error(error);
      return;
    }
    $("galleryCount").textContent = data.length + " صورة";
    if (!data.length) {
      list.replaceChildren();
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "لا توجد صور بعد. ارفع أول صور المدرسة من النموذج.";
      list.append(empty);
      return;
    }
    list.replaceChildren(...data.map(item => {
      const card = document.createElement("article");
      card.className = "admin-gallery-card";
      const image = document.createElement("img");
      image.src = client.storage.from(galleryBucket).getPublicUrl(item.storage_path).data.publicUrl;
      image.alt = item.title;
      image.loading = "lazy";
      const info = document.createElement("div");
      info.className = "admin-gallery-info";
      const title = document.createElement("b");
      title.textContent = item.title;
      const caption = document.createElement("small");
      caption.textContent = item.caption || "بدون وصف";
      const state = document.createElement("small");
      state.className = "gallery-state";
      state.textContent = item.is_published ? "منشورة على الموقع" : "غير منشورة";
      info.append(title, caption, state);
      const actions = document.createElement("div");
      actions.className = "gallery-actions";
      const toggle = document.createElement("button");
      toggle.className = "secondary-btn";
      toggle.type = "button";
      toggle.textContent = item.is_published ? "إخفاء" : "نشر";
      toggle.addEventListener("click", async () => {
        toggle.disabled = true;
        const { error } = await client.from("school_gallery").update({ is_published: !item.is_published }).eq("id", item.id);
        if (error) alert("تعذر تحديث حالة الصورة: " + error.message);
        await loadGallery();
      });
      const remove = document.createElement("button");
      remove.className = "delete-btn";
      remove.type = "button";
      remove.textContent = "حذف";
      remove.addEventListener("click", async () => {
        if (!confirm("هل تريد حذف هذه الصورة نهائيًا؟")) return;
        remove.disabled = true;
        const { error: storageError } = await client.storage.from(galleryBucket).remove([item.storage_path]);
        if (storageError) {
          remove.disabled = false;
          return alert("تعذر حذف ملف الصورة: " + storageError.message);
        }
        const { error } = await client.from("school_gallery").delete().eq("id", item.id);
        if (error) return alert("تم حذف الملف لكن تعذر حذف بياناته: " + error.message);
        await loadGallery();
      });
      actions.append(toggle, remove);
      card.append(image, info, actions);
      return card;
    }));
  }

  $("galleryForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    if (!client || !currentUser) return;
    const files = Array.from($("galleryFiles").files || []);
    if (!files.length) return setGalleryStatus("اختر صورة واحدة على الأقل.", true);
    if (files.some(file => !["image/jpeg","image/png","image/webp","image/gif"].includes(file.type) || file.size > 10 * 1024 * 1024)) {
      return setGalleryStatus("تأكد أن كل الملفات صور مدعومة ولا يتجاوز حجم الصورة 10 ميجابايت.", true);
    }
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    let saved = 0;
    const title = $("galleryTitle").value.trim();
    const caption = $("galleryCaption").value.trim();
    const published = $("galleryPublished").checked;
    for (const file of files) {
      setGalleryStatus("جارٍ رفع الصورة " + (saved + 1) + " من " + files.length + "…");
      const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
      const path = "uploads/" + crypto.randomUUID() + "." + extension;
      const { error: uploadError } = await client.storage.from(galleryBucket).upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) {
        setGalleryStatus("تعذر رفع إحدى الصور: " + uploadError.message, true);
        break;
      }
      const { error: rowError } = await client.from("school_gallery").insert({
        title, caption, storage_path: path, is_published: published, created_by: currentUser.id
      });
      if (rowError) {
        await client.storage.from(galleryBucket).remove([path]);
        setGalleryStatus("رُفعت الصورة لكن تعذر حفظ بياناتها: " + rowError.message, true);
        break;
      }
      saved++;
    }
    button.disabled = false;
    if (saved) {
      $("galleryForm").reset();
      setGalleryStatus("تم حفظ " + saved + " صورة بنجاح.");
      await loadGallery();
    }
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
      const labels = { overview: "لوحة الإدارة", news: "الأخبار والإعلانات", gallery: "معرض الصور", content: "محتوى الموقع", users: "المستخدمون", messages: "الشكاوى والمقترحات", settings: "الإعدادات" };
      $("pageTitle").textContent = labels[button.dataset.view] || "لوحة الإدارة";
      const view = button.dataset.view;
      $("newsPanel").hidden = view !== "news" && view !== "overview";
      $("galleryPanel").hidden = view !== "gallery";
      if (view === "gallery") {
        $("galleryPanel").scrollIntoView({ behavior: "smooth", block: "start" });
        loadGallery();
      } else if (view === "news" || view === "overview") {
        $("newsPanel").scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        alert("هذا القسم ضمن المرحلة التالية من تطوير لوحة الإدارة.");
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