(() => {
  const $ = id => document.getElementById(id);

  const sidebarToggle = $("sidebarToggle");
  const sidebarBackdrop = $("sidebarBackdrop");
  const sidebar = $("adminSidebar");
  const sidebarSearch = $("sidebarSearch");
  sidebarSearch?.addEventListener("input",()=>{
    const query=sidebarSearch.value.trim().toLocaleLowerCase("ar");
    sidebar?.querySelectorAll(".side-link").forEach(item=>{item.hidden=query!==""&&!item.textContent.toLocaleLowerCase("ar").includes(query);});
  });
  const closeSidebar = () => {
    document.body.classList.remove("admin-menu-open");
    sidebarToggle?.setAttribute("aria-expanded","false");
    sidebarToggle?.setAttribute("aria-label","فتح القائمة");
    if (sidebarBackdrop) sidebarBackdrop.hidden = true;
  };
  const toggleSidebar = () => {
    const opening = !document.body.classList.contains("admin-menu-open");
    document.body.classList.toggle("admin-menu-open", opening);
    sidebarToggle?.setAttribute("aria-expanded",String(opening));
    sidebarToggle?.setAttribute("aria-label",opening?"إغلاق القائمة":"فتح القائمة");
    if (sidebarBackdrop) sidebarBackdrop.hidden = !opening;
    if (sidebar) sidebar.setAttribute("aria-hidden",String(!opening && window.innerWidth<=700));
  };
  sidebarToggle?.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();toggleSidebar();});
  sidebarBackdrop?.addEventListener("click",closeSidebar);
  document.addEventListener("keydown",event=>{if(event.key==="Escape")closeSidebar();});
  window.addEventListener("resize",()=>{if(window.innerWidth>700){closeSidebar();sidebar?.removeAttribute("aria-hidden");}else if(!document.body.classList.contains("admin-menu-open")){sidebar?.setAttribute("aria-hidden","true");}});
  if(window.innerWidth<=700)sidebar?.setAttribute("aria-hidden","true");
  const configured = window.SCHOOL_SUPABASE_URL && !window.SCHOOL_SUPABASE_URL.includes("YOUR-PROJECT") &&
    window.SCHOOL_SUPABASE_ANON_KEY && !window.SCHOOL_SUPABASE_ANON_KEY.includes("YOUR_SUPABASE");
  const status = $("loginStatus");
  let client = null;
  let currentUser = null;

  async function sendPublicPush({title,body,url}) {
    if (!client || !currentUser) return {ok:false};
    try {
      const {data,error}=await client.functions.invoke("public-web-push",{body:{action:"send",title,body,url}});
      if(error || data?.error) {
        console.warn("Public school notification was not sent:", error || data?.error);
        return {ok:false,error:error?.message || data?.error};
      }
      console.info("Public school notification result:",data);
      return data || {ok:true};
    } catch(error) {
      console.warn("Public school notification failed:",error);
      return {ok:false,error:error?.message};
    }
  }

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

  let isMainAdmin = false;
  let isSchoolStaff = false;
  let canApproveAttendance = false;
  let passwordSetupInProgress = false;
  const staffPermissions = () => Array.isArray(currentUser?.app_metadata?.school_permissions) ? currentUser.app_metadata.school_permissions : [];
  function offerStaffNotificationOptIn(user) {
    if (!user || (!isMainAdmin && !isSchoolStaff)) return;
    if (!("Notification" in window) || Notification.permission !== "default") return;
    const storageKey = "school-notification-opt-in-dismissed:" + user.id;
    try { if (localStorage.getItem(storageKey) === "1") return; } catch {}
    if (document.getElementById("staffNotificationOptIn")) return;

    const overlay = document.createElement("div");
    overlay.id = "staffNotificationOptIn";
    overlay.className = "staff-notification-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "staffNotificationTitle");
    overlay.innerHTML = `
      <section class="staff-notification-card">
        <div class="staff-notification-icon" aria-hidden="true">🔔</div>
        <button class="staff-notification-close" type="button" aria-label="إغلاق">×</button>
        <span class="staff-notification-eyebrow">تنبيهات الموظفين</span>
        <h2 id="staffNotificationTitle">فعّل إشعارات المدرسة</h2>
        <p>اسمح للمتصفح بعرض تنبيهات المدرسة على هذا الجهاز، حتى لا تفوتك الإعلانات والتنبيهات الإدارية.</p>
        <p class="staff-notification-note">يمكنك تغيير الإذن لاحقًا من إعدادات إشعارات Chrome.</p>
        <div class="staff-notification-actions">
          <button class="staff-notification-enable" type="button">تفعيل الإشعارات</button>
          <button class="staff-notification-later" type="button">ليس الآن</button>
        </div>
        <p class="staff-notification-status" role="status" aria-live="polite"></p>
      </section>`;
    document.body.appendChild(overlay);

    const statusNode = overlay.querySelector(".staff-notification-status");
    const enableButton = overlay.querySelector(".staff-notification-enable");
    const close = () => overlay.remove();
    const dismiss = () => {
      try { localStorage.setItem(storageKey, "1"); } catch {}
      close();
    };
    overlay.querySelector(".staff-notification-close").addEventListener("click", dismiss);
    overlay.querySelector(".staff-notification-later").addEventListener("click", dismiss);
    enableButton.addEventListener("click", async () => {
      enableButton.disabled = true;
      statusNode.textContent = "جارٍ طلب إذن الإشعارات…";
      try {
        const permission = await Notification.requestPermission();
        if (permission === "granted") {
          try { localStorage.setItem(storageKey, "1"); } catch {}
          statusNode.textContent = "تم السماح بإشعارات المتصفح على هذا الجهاز.";
          enableButton.hidden = true;
          overlay.querySelector(".staff-notification-later").textContent = "إغلاق";
          overlay.querySelector(".staff-notification-later").onclick = close;
        } else if (permission === "denied") {
          statusNode.textContent = "تم رفض الإذن. يمكنك السماح به لاحقًا من إعدادات الموقع في Chrome.";
          enableButton.hidden = true;
          overlay.querySelector(".staff-notification-later").textContent = "إغلاق";
          overlay.querySelector(".staff-notification-later").onclick = close;
        } else {
          statusNode.textContent = "لم يتم منح الإذن. يمكنك المحاولة لاحقًا من إعدادات المتصفح.";
          enableButton.disabled = false;
        }
      } catch {
        statusNode.textContent = "تعذر طلب الإذن الآن. تحقق من إعدادات المتصفح وحاول مرة أخرى.";
        enableButton.disabled = false;
      }
    });
  }

  async function enterDashboard(user) {
    if (passwordSetupInProgress) return;
    const role = user?.app_metadata?.role;
    isMainAdmin = role === "admin";
    isSchoolStaff = role === "school_staff" && user?.app_metadata?.school_staff_active === true && staffPermissionsFor(user).length > 0;
    if (!isMainAdmin && !isSchoolStaff) {
      await client.auth.signOut();
      setStatus("هذا الحساب غير مصرح له بدخول لوحة الإدارة.", true);
      return;
    }
    if (user.user_metadata?.must_change_password) {
      passwordSetupInProgress = true;
      const nextPassword = prompt("هذه أول مرة يدخل فيها الحساب. اختر كلمة مرور جديدة لا تقل عن 10 أحرف:");
      const confirmPassword = nextPassword === null ? null : prompt("أعد كتابة كلمة المرور الجديدة للتأكيد:");
      if (!nextPassword || nextPassword.length < 10 || nextPassword !== confirmPassword) {
        passwordSetupInProgress = false;
        await client.auth.signOut();
        setStatus("لم يتم تغيير كلمة المرور. أعد تسجيل الدخول وجرّب مرة أخرى.", true);
        return;
      }
      const { data: changed, error: changeError } = await client.auth.updateUser({
        password: nextPassword,
        data: { ...user.user_metadata, must_change_password: false }
      });
      passwordSetupInProgress = false;
      if (changeError) {
        await client.auth.signOut();
        setStatus("تعذر تحديث كلمة المرور: " + changeError.message, true);
        return;
      }
      user = changed.user || user;
    }
    currentUser = user;
    canApproveAttendance = isMainAdmin;
    try {
      const attendanceCapabilities = await attendanceRequest({ action: "capabilities" });
      canApproveAttendance = isMainAdmin || attendanceCapabilities.can_approve === true;
    } catch {
      canApproveAttendance = isMainAdmin;
    }
    $("loginView").hidden = true;
    $("dashboardView").hidden = false;
    window.setTimeout(() => offerStaffNotificationOptIn(user), 650);
    $("logoutBtn").hidden = false;
    $("userLabel").textContent = user.user_metadata?.display_name || (isMainAdmin ? "المسؤول الرئيسي" : "مسؤول مساعد");
    document.querySelectorAll("[data-main-admin-only]").forEach(node => node.hidden = !isMainAdmin);
    if (isSchoolStaff) {
      document.querySelectorAll(".overview-shortcuts").forEach(node=>node.hidden=true);
      $("comingGrid").hidden=true;
      const staffViewPermissions = {news:"news",gallery:"gallery",teachers:"teachers",content:"content",timetable:"timetable",events:"events",library:"library",notifications:"notifications",messages:"messages",attendance:"attendance"};
      const allowed = new Set(["overview", ...Object.entries(staffViewPermissions).filter(([view,key])=>staffPermissions().includes(key)).map(([view])=>view)]);
      if(staffPermissions().includes("stats")) allowed.add("stats");
      document.querySelectorAll(".side-link[data-view]").forEach(node => {
        if (!allowed.has(node.dataset.view)) node.hidden = true;
      });
      document.querySelectorAll('a.side-link[href="union-admin.html"]').forEach(node => {
        node.hidden = !staffPermissions().includes("union");
      });
      $("welcomeCard").querySelector("h2").textContent = "مرحبًا بك في لوحة العمل";
      $("welcomeCard").querySelector("p").textContent = "يمكنك إدارة الأخبار والإعلانات ومعرض الصور والمواد المصرح بها لحسابك.";
      await Promise.all([loadNews(), loadGallery(), loadStaffOverview()]);
    } else {
      document.querySelectorAll(".overview-shortcuts").forEach(node=>node.hidden=false);
      $("comingGrid").hidden=false;
      document.querySelectorAll(".side-link[data-view]").forEach(node => node.hidden = false);
      document.querySelectorAll('a.side-link[href="union-admin.html"]').forEach(node => node.hidden = false);
      await Promise.all([loadNews(), loadGallery(), loadAdminOverview()]);
    }
  }
  function staffPermissionsFor(user) {
    const value = user?.app_metadata?.school_permissions;
    return Array.isArray(value) ? value : [];
  }
  async function loadStaffOverview() {
    const cards = [
      ["newsCount","school_news"],["galleryPendingCount","school_gallery"],
      ["unionDraftsCount","school_union_posts"]
    ];
    await Promise.all(cards.map(async ([id,table])=>{
      const {count,error}=await client.from(table).select("id",{count:"exact",head:true});
      const target=$(id);if(target)target.textContent=error?"—":String(count||0);
    }));
    const p=$("overviewAlerts");
    if(p){p.replaceChildren(el("div","overview-clear","يمكنك متابعة الأخبار ومعرض الصور من الأقسام المخصصة لحسابك."));}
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
      const actions = document.createElement("div");
      actions.className = "module-actions";
      const edit = document.createElement("button");
      edit.className = "secondary-btn";
      edit.type = "button";
      edit.textContent = "تعديل";
      edit.addEventListener("click", async () => {
        const nextTitle = prompt("تعديل عنوان الإعلان:", item.title);
        if (nextTitle === null || !nextTitle.trim()) return;
        const nextBody = prompt("تعديل تفاصيل الإعلان:", item.body);
        if (nextBody === null || !nextBody.trim()) return;
        const { error } = await client.from("school_news").update({ title: nextTitle.trim(), body: nextBody.trim() }).eq("id", item.id);
        if (error) return alert("تعذر تعديل الإعلان: " + error.message);
        await loadNews();
      });
      const publish = document.createElement("button");
      publish.className = "secondary-btn";
      publish.type = "button";
      publish.textContent = item.is_published ? "إخفاء" : "نشر";
      publish.addEventListener("click", async () => {
        const { error } = await client.from("school_news").update({ is_published: !item.is_published }).eq("id", item.id);
        if (error) return alert("تعذر تحديث حالة الإعلان: " + error.message);
        if (!item.is_published) await sendPublicPush({title:"خبر جديد من مدرسة الحسينية",body:item.title,url:"news.html"});
        await loadNews();
      });
      const del = document.createElement("button");
      del.className = "delete-btn";
      del.type = "button";
      del.textContent = "حذف";
      del.addEventListener("click", () => deleteNews(item.id));
      actions.append(edit,publish,del);
      row.append(info, actions);
      return row;
    }));
  }

  async function loadAdminOverview() {
    const cards = [
      { key:"pendingUsersCount", table:"user_profiles", column:"status", value:"pending", icon:"👥", title:"طلبات حسابات تنتظر المراجعة", view:"users", action:"مراجعة الحسابات" },
      { key:"newComplaintsCount", table:"school_complaints", column:"status", value:"new", icon:"✉️", title:"شكاوى ومقترحات جديدة", view:"messages", action:"فتح صندوق الرسائل" },
      { key:"unionDraftsCount", table:"school_student_union", column:"is_published", value:false, icon:"🎓", title:"أعضاء اتحاد طلاب غير منشورين", view:"union", action:"مراجعة أعضاء الاتحاد" },
      { key:"galleryPendingCount", table:"school_gallery", column:"is_published", value:false, icon:"🖼️", title:"صور تنتظر النشر", view:"gallery", action:"مراجعة الصور" },
      { key:"newsDraftsCount", table:"school_news", column:"is_published", value:false, icon:"📰", title:"إعلانات محفوظة كمسودات", view:"news", action:"مراجعة الإعلانات" }
    ];
    const requests = cards.map(async item => {
      const { count, error } = await client.from(item.table).select("id",{count:"exact",head:true}).eq(item.column,item.value);
      return { ...item, count: error ? null : (count || 0), error };
    });
    requests.push((async()=>{
      const {count,error}=await client.from("school_events").select("id",{count:"exact",head:true}).gte("starts_at",new Date().toISOString());
      return {key:"upcomingEventsCount",table:"school_events",icon:"📅",title:"مواعيد وفعاليات قادمة",view:"events",action:"إدارة التقويم",count:error?null:(count||0),error};
    })());
    const results=await Promise.all(requests);
    results.forEach(item=>{const target=$(item.key);if(target)target.textContent=item.count===null?"—":item.count;});
    const target=$("overviewAlerts");
    if(target){
      const actionable=results.filter(item=>item.count>0);
      target.replaceChildren();
      if(!actionable.length){
        const empty=el("div","overview-clear","✓ لا توجد مهام معلقة ظاهرة حاليًا. راجع الأقسام دوريًا للتأكد من تحديث المحتوى.");
        target.append(empty);
      }else{
        actionable.sort((a,b)=>b.count-a.count);
        actionable.forEach(item=>{
          const card=el("article","overview-alert");
          card.append(el("span","overview-alert-icon",item.icon),el("div","overview-alert-copy"));
          const copy=card.querySelector(".overview-alert-copy");
          copy.append(el("b","",item.title),el("small","",item.count+" عنصر يحتاج إلى مراجعة"));
          const button=el("button","secondary-btn",item.action);button.type="button";
          button.addEventListener("click",()=>openAdminView(item.view));
          card.append(button);target.append(card);
        });
      }
      const failed=results.filter(item=>item.error);
      if(failed.length)target.append(el("p","overview-note","⚠️ تعذر تحميل بعض مؤشرات لوحة المتابعة: "+failed.map(item=>item.title).join("، ")+" — راجع صلاحيات قاعدة البيانات والاتصال ثم أعد فتح اللوحة."));
    }
    const updated=$("overviewUpdated");
    if(updated)updated.textContent="آخر تحديث: "+new Date().toLocaleTimeString("ar-EG",{hour:"2-digit",minute:"2-digit"});
  }

  $("refreshOverviewBtn")?.addEventListener("click",loadAdminOverview);

  function openAdminView(view) {
    const button=document.querySelector('.side-link[data-view="'+view+'"]');
    if(button)button.click();
  }

  async function deleteNews(id) {
    if (!confirm("هل تريد حذف هذا الإعلان نهائيًا؟")) return;
    const { error } = await client.from("school_news").delete().eq("id", id);
    if (error) return alert("لم يتم الحذف: " + error.message);
    await loadNews();
  }

  $("openUnionMediaGallery")?.addEventListener("click", () => openAdminView("gallery"));

  $("loginForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!client) return setStatus("لا يمكن تسجيل الدخول قبل إعداد اتصال Supabase الخاص بالمدرسة.", true);
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    setStatus("جارٍ التحقق من بيانات الدخول…");
    const identity = $("email").value.trim();
    const result = await client.functions.invoke("school-username-login", {
      body: { identity, password: $("password").value }
    });
    button.disabled = false;
    if (result.error || !result.data?.session) {
      const message = result.data?.error || (result.error?.context?.status === 429
        ? "تم إيقاف المحاولة مؤقتًا لكثرة المحاولات. حاول بعد 15 دقيقة."
        : "تعذر تسجيل الدخول. تحقق من البيانات أو حاول لاحقًا.");
      return setStatus(message, true);
    }
    const sessionResult = await client.auth.setSession(result.data.session);
    if (sessionResult.error) return setStatus("تعذر إنشاء جلسة آمنة. حاول مرة أخرى.", true);
    await enterDashboard(sessionResult.data?.user || result.data.session.user);
  });

  const newsStatus = $("newsStatus");
  function setNewsStatus(message, error = false) {
    if (!newsStatus) return;
    newsStatus.textContent = message;
    newsStatus.hidden = false;
    newsStatus.setAttribute("role", "status");
    newsStatus.setAttribute("aria-live", "polite");
    newsStatus.style.background = error ? "#fff0f0" : "#f6f2e8";
    newsStatus.style.color = error ? "#a33" : "#806329";
  }
  $("showNewsForm").addEventListener("click", () => {
    $("newsForm").hidden = !$("newsForm").hidden;
    if (!$("newsForm").hidden && newsStatus) newsStatus.hidden = true;
  });
  $("cancelNews").addEventListener("click", () => {
    $("newsForm").reset();
    $("newsForm").hidden = true;
    if (newsStatus) newsStatus.hidden = true;
  });
  $("newsForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!client || !currentUser) return setNewsStatus("انتهت جلسة الدخول. سجّل الدخول مرة أخرى.", true);
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = "جارٍ الحفظ…";
    const isPublished = $("newsPublished").checked;
    const { error } = await client.from("school_news").insert({
      title: $("newsTitle").value.trim(),
      body: $("newsBody").value.trim(),
      is_published: isPublished,
      created_by: currentUser.id
    });
    button.disabled = false;
    button.textContent = "حفظ الإعلان";
    if (error) return setNewsStatus("تعذر حفظ الإعلان: " + error.message, true);
    if (isPublished) await sendPublicPush({title:"إعلان جديد من مدرسة الحسينية",body:$("newsTitle").value.trim(),url:"news.html"});
    form.reset();
    form.hidden = true;
    setNewsStatus(isPublished ? "تم حفظ الإعلان ونشره بنجاح." : "تم حفظ الإعلان كمسودة، ولم يظهر للزوار.", false);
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
      .select("id,title,caption,storage_path,media_type,is_published,created_at")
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
    $("galleryCount").textContent = data.length + " ملف وسائط";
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
      const image = document.createElement(item.media_type === "video" ? "video" : "img");
      client.storage.from(galleryBucket).createSignedUrl(item.storage_path, 3600).then(({data,error}) => { if (!error && data?.signedUrl) image.src = data.signedUrl; });
      if (item.media_type === "video") { image.controls = true; image.preload = "metadata"; } else { image.alt = item.title; image.loading = "lazy"; }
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
        else if (!item.is_published) await sendPublicPush({title:item.media_type === "video" ? "فيديو جديد من مدرسة الحسينية" : "صور جديدة من مدرسة الحسينية",body:item.title,url:"gallery.html"});
        await loadGallery();
      });
      const edit = document.createElement("button");
      edit.className = "secondary-btn";
      edit.type = "button";
      edit.textContent = "تعديل";
      edit.addEventListener("click", async () => {
        const nextTitle = prompt("عنوان الصورة:", item.title);
        if (nextTitle === null || !nextTitle.trim()) return;
        const nextCaption = prompt("وصف الصورة:", item.caption || "");
        if (nextCaption === null) return;
        const { error } = await client.from("school_gallery").update({title:nextTitle.trim(),caption:nextCaption.trim()}).eq("id",item.id);
        if (error) return alert("تعذر تعديل بيانات الصورة: "+error.message);
        await loadGallery();
      });
      const remove = document.createElement("button");
      remove.className = "delete-btn";
      remove.type = "button";
      remove.textContent = "حذف";
      remove.addEventListener("click", async () => {
        if (!confirm("هل تريد حذف هذه الصورة نهائيًا؟")) return;
        remove.disabled = true;
        const { error: rowError } = await client.from("school_gallery").delete().eq("id", item.id);
        if (rowError) {
          remove.disabled = false;
          return alert("تعذر حذف الصورة من المعرض: " + rowError.message);
        }
        const { error: storageError } = await client.storage.from(galleryBucket).remove([item.storage_path]);
        if (storageError) {
          alert("تم حذف الصورة من المعرض، لكن تعذر حذف الملف من التخزين. أبلغ المسؤول الرئيسي لمراجعته: " + storageError.message);
        }
        await loadGallery();
      });
      actions.append(toggle, edit, remove);
      card.append(image, info, actions);
      return card;
    }));
  }

  $("galleryForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    if (!client || !currentUser) {
      setGalleryStatus("انتهت جلسة الدخول. سجّل الدخول مرة أخرى ثم حاول.", true);
      return;
    }

    const form = event.currentTarget;
    const files = Array.from($("galleryFiles")?.files || []);
    if (!files.length) {
      setGalleryStatus("اختر صورة أو فيديو واحدًا على الأقل.", true);
      return;
    }

    const invalidFile = files.find(file => {
      const image = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type);
      const video = ["video/mp4", "video/webm"].includes(file.type);
      return (!image && !video) || file.size > (video ? 100 : 10) * 1024 * 1024;
    });
    if (invalidFile) {
      setGalleryStatus("الملف " + invalidFile.name + " غير مدعوم أو يتجاوز الحد المسموح. الصور حتى 10 ميجابايت والفيديوهات حتى 100 ميجابايت.", true);
      return;
    }

    const button = form.querySelector('button[type="submit"]');
    const title = $("galleryTitle").value.trim();
    const caption = $("galleryCaption").value.trim();
    const published = $("galleryPublished").checked;
    let saved = 0;
    let failed = false;
    if (button) {
      button.disabled = true;
      button.textContent = "جارٍ رفع الملفات…";
    }

    try {
      for (const file of files) {
        setGalleryStatus("جارٍ رفع الملف " + (saved + 1) + " من " + files.length + "…");
        const isVideo = file.type.startsWith("video/");
        const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
        const uniqueId = globalThis.crypto?.randomUUID
          ? globalThis.crypto.randomUUID()
          : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
        const path = "uploads/" + uniqueId + "." + extension;

        const { error: uploadError } = await client.storage.from(galleryBucket).upload(path, file, {
          contentType: file.type,
          upsert: false
        });
        if (uploadError) {
          failed = true;
          setGalleryStatus("تعذر رفع الملف: " + uploadError.message, true);
          break;
        }

        const { error: rowError } = await client.from("school_gallery").insert({
          title,
          caption,
          storage_path: path,
          media_type: isVideo ? "video" : "image",
          is_published: published,
          created_by: currentUser.id
        });
        if (rowError) {
          await client.storage.from(galleryBucket).remove([path]);
          failed = true;
          setGalleryStatus("تم رفع الملف مؤقتًا لكن تعذر حفظ بياناته: " + rowError.message, true);
          break;
        }
        saved++;
      }
    } catch (error) {
      failed = true;
      console.error("Gallery upload failed:", error);
      setGalleryStatus("حدث خطأ غير متوقع أثناء الرفع: " + (error?.message || "يرجى المحاولة مرة أخرى."), true);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = "رفع الصور وحفظها";
      }
    }

    if (saved > 0) {
      if (published) await sendPublicPush({title:"وسائط جديدة من مدرسة الحسينية",body:"تم نشر " + saved + " ملف صور أو فيديوهات جديد.",url:"gallery.html"});
      form.reset();
      await loadGallery();
      if (failed) {
        setGalleryStatus("تم حفظ " + saved + " ملف بنجاح، لكن تعذر إكمال بقية الملفات. راجع رسالة الخطأ السابقة.", true);
      } else {
        setGalleryStatus("تم حفظ " + saved + " ملف وسائط بنجاح.");
      }
    }
  });


  const modulePanel = $("modulePanel");
  const moduleForm = $("moduleForm");
  const moduleList = $("moduleList");
  const moduleStatus = document.createElement("div");
  moduleStatus.className = "status";
  moduleStatus.setAttribute("role", "status");
  const moduleDefs = {
    content: { title:"محتوى الموقع", table:"school_content", columns:"id,slug,title,body,sort_order,is_published,updated_at", fields:[
      {name:"slug",label:"معرّف القسم",required:true,placeholder:"about-school"},
      {name:"title",label:"عنوان القسم",required:true},
      {name:"body",label:"المحتوى",type:"textarea",required:true},
      {name:"sort_order",label:"ترتيب العرض",type:"number",value:"0"},
      {name:"is_published",label:"نشر المحتوى",type:"checkbox",value:true}
    ]},
    timetable: { title:"الجداول الدراسية", table:"school_timetable", columns:"id,stage,grade,class_name,weekday,period_number,subject,teacher_name,starts_at,ends_at,is_published", fields:[
      {name:"stage",label:"المرحلة",required:true,placeholder:"الثانوي / البكالوريا"},
      {name:"grade",label:"الصف",required:true,placeholder:"الصف الثاني بكالوريا"},
      {name:"class_name",label:"الفصل",placeholder:"2/1"},
      {name:"weekday",label:"اليوم",type:"select",options:[["0","الأحد"],["1","الاثنين"],["2","الثلاثاء"],["3","الأربعاء"],["4","الخميس"],["5","الجمعة"],["6","السبت"]],value:"0"},
      {name:"period_number",label:"رقم الحصة",type:"number",value:"1"},
      {name:"subject",label:"المادة",required:true},
      {name:"teacher_name",label:"اسم المعلم"},
      {name:"starts_at",label:"بداية الحصة",type:"time"},
      {name:"ends_at",label:"نهاية الحصة",type:"time"},
      {name:"is_published",label:"نشر الجدول",type:"checkbox",value:true}
    ]},
    events: { title:"الامتحانات والفعاليات", table:"school_events", columns:"id,event_type,title,description,starts_at,ends_at,location,external_url,is_published,created_at", fields:[
      {name:"event_type",label:"نوع الفعالية",type:"select",options:[["exam","امتحان"],["activity","نشاط"],["meeting","اجتماع"],["holiday","إجازة"],["other","أخرى"]],value:"exam"},
      {name:"title",label:"العنوان",required:true},
      {name:"description",label:"التفاصيل",type:"textarea"},
      {name:"starts_at",label:"موعد البداية",type:"datetime-local"},
      {name:"ends_at",label:"موعد النهاية",type:"datetime-local"},
      {name:"location",label:"المكان"},
      {name:"external_url",label:"رابط خارجي (اختياري)",type:"url"},
      {name:"is_published",label:"نشر الفعالية",type:"checkbox",value:true}
    ]},
    library: { title:"المكتبة التعليمية", table:"school_library", columns:"id,title,description,subject,stage,grade,track,resource_type,resource_url,storage_path,is_published,created_at", fields:[
      {name:"title",label:"اسم الكتاب أو المورد",required:true},
      {name:"description",label:"وصف مختصر",type:"textarea"},
      {name:"subject",label:"المادة"},
      {name:"stage",label:"المرحلة"},
      {name:"grade",label:"الصف"},
      {name:"track",label:"المسار"},
      {name:"resource_type",label:"نوع المورد",type:"select",options:[["link","رابط خارجي"],["pdf","ملف PDF"],["document","مستند"],["video","فيديو"]],value:"link"},
      {name:"resource_url",label:"رابط المورد",type:"url"},
      {name:"resource_file",label:"رفع ملف (اختياري)",type:"file"},
      {name:"is_published",label:"إتاحة المورد للطلاب",type:"checkbox",value:true}
    ]},
    teachers: { title:"دليل المعلمين", table:"school_teachers", columns:"id,display_name,subject,bio,image_url,sort_order,is_published,created_at", fields:[
      {name:"display_name",label:"اسم المعلم",required:true},
      {name:"subject",label:"القسم أو التخصص",type:"select",required:true,options:[["معلمو اللغة العربية","معلمو اللغة العربية"],["معلمو الرياضيات","معلمو الرياضيات"],["معلمو الفيزياء","معلمو الفيزياء"],["معلمو الكيمياء","معلمو الكيمياء"],["معلمو الأحياء","معلمو الأحياء"],["معلمو اللغة الإنجليزية","معلمو اللغة الإنجليزية"],["معلمو اللغة الفرنسية","معلمو اللغة الفرنسية"],["معلمو التاريخ","معلمو التاريخ"],["معلمو البرمجة","معلمو البرمجة"],["شؤون الطلاب","شؤون الطلاب"],["الأخصائيون","الأخصائيون"]]},
      {name:"bio",label:"نبذة مختصرة",type:"textarea"},
      {name:"image_file",label:"صورة المعلم (من الهاتف)",type:"file"},
      {name:"sort_order",label:"ترتيب العرض",type:"number",value:"0"},
      {name:"is_published",label:"إظهار في دليل المعلمين",type:"checkbox",value:true}
    ]},
    union: { title:"اتحاد الطلاب", table:"school_student_union", columns:"id,member_name,committee,role_title,description,image_url,academic_year,is_published,created_at", fields:[
      {name:"member_name",label:"اسم الطالب",required:true},
      {name:"committee",label:"اللجنة أو النشاط",required:true,placeholder:"مثال: اللجنة الاجتماعية"},
      {name:"role_title",label:"الدور أو المنصب",required:true,placeholder:"مثال: أمين اللجنة"},
      {name:"description",label:"وصف المشاركة",type:"textarea"},
      {name:"image_file",label:"صورة عضو الاتحاد (من الهاتف)",type:"file"},
      {name:"academic_year",label:"العام الدراسي",value:"2026/2027"},
      {name:"is_published",label:"نشر البيانات",type:"checkbox",value:false}
    ]},
    honors: { title:"لوحة شرف المتفوقين", table:"school_honors", columns:"id,student_name,grade,achievement,academic_year,image_url,sort_order,is_published,created_at", fields:[
      {name:"student_name",label:"اسم الطالب",required:true},
      {name:"grade",label:"الصف"},
      {name:"achievement",label:"الإنجاز أو سبب التكريم",type:"textarea"},
      {name:"image_file",label:"صورة الطالب المتفوق (من الهاتف)",type:"file"},
      {name:"academic_year",label:"العام الدراسي"},
      {name:"sort_order",label:"ترتيب العرض",type:"number",value:"0"},
      {name:"is_published",label:"إظهار على الموقع",type:"checkbox",value:true}
    ]},
    homework: { title:"الواجبات المدرسية", table:"school_homework", columns:"id,title,description,subject,grade,class_name,due_at,resource_url,is_published,created_at", fields:[
      {name:"title",label:"عنوان الواجب",required:true},
      {name:"description",label:"تفاصيل الواجب",type:"textarea"},
      {name:"subject",label:"المادة",required:true},
      {name:"grade",label:"الصف"},
      {name:"class_name",label:"الفصل"},
      {name:"due_at",label:"موعد التسليم",type:"datetime-local"},
      {name:"resource_url",label:"رابط ملف أو شرح (اختياري)",type:"url"},
      {name:"is_published",label:"نشر الواجب",type:"checkbox",value:true}
    ]},
    questions: { title:"بنك الأسئلة", table:"school_question_bank", columns:"id,question,subject,grade,topic,difficulty,options,answer,explanation,is_published,created_at", fields:[
      {name:"question",label:"نص السؤال",type:"textarea",required:true},
      {name:"subject",label:"المادة",required:true},
      {name:"grade",label:"الصف"},
      {name:"topic",label:"الدرس أو الوحدة"},
      {name:"difficulty",label:"مستوى الصعوبة",type:"select",options:[["easy","سهل"],["medium","متوسط"],["hard","صعب"]],value:"medium"},
      {name:"options",label:"الاختيارات — كل اختيار في سطر مستقل",type:"textarea",value:"اختيار أول\\nاختيار ثان"},
      {name:"answer",label:"الإجابة الصحيحة"},
      {name:"explanation",label:"شرح الإجابة",type:"textarea"},
      {name:"is_published",label:"نشر السؤال",type:"checkbox",value:true}
    ]},
    notifications: { title:"مركز الإشعارات", table:"school_notifications", columns:"id,title,body,notification_type,is_published,created_at", fields:[{name:"title",label:"عنوان الإشعار",required:true},{name:"body",label:"التفاصيل",type:"textarea"},{name:"notification_type",label:"نوع الإشعار",type:"select",options:[["general","عام"],["exam","امتحان"],["urgent","عاجل"],["activity","نشاط"]],value:"general"},{name:"is_published",label:"إرسال ونشر الإشعار",type:"checkbox",value:true}]},
    archive: { title:"أرشيف الأنشطة العسكرية", table:"school_military_archive", columns:"id,title,description,activity_date,image_url,is_published,created_at", fields:[{name:"title",label:"عنوان النشاط",required:true},{name:"description",label:"وصف النشاط",type:"textarea"},{name:"activity_date",label:"تاريخ النشاط",type:"date"},{name:"image_file",label:"صورة النشاط",type:"file"},{name:"is_published",label:"نشر في الأرشيف",type:"checkbox",value:true}]},
    attendance: { title:"الحضور والغياب", table:"school_attendance", columns:"id,student_id,attendance_date,status,notes,created_at", fields:[{name:"student_id",label:"الطالب المعتمد",type:"select",options:[],required:true},{name:"attendance_date",label:"تاريخ اليوم",type:"date",required:true,value:new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())},{name:"status",label:"حالة الحضور",type:"select",options:[["present","حاضر"],["absent","غائب"],["late","متأخر"],["excused","غياب بعذر"]],value:"present"},{name:"notes",label:"ملاحظات"}]},
    results: { title:"نتائج الطلاب", table:"school_results", columns:"id,student_id,student_name,academic_year,grade,seat_number,total,max_total,details,is_published,created_at", fields:[
      {name:"student_id",label:"ربط بحساب طالب (اختياري)",type:"select",options:[],required:false},
      {name:"student_name",label:"اسم الطالب كما في كشف المدرسة",required:true},
      {name:"academic_year",label:"العام الدراسي",required:true,placeholder:"2026/2027"},
      {name:"grade",label:"الصف"},
      {name:"seat_number",label:"رقم الجلوس",required:true},
      {name:"total",label:"المجموع",type:"number"},
      {name:"max_total",label:"النهاية الكبرى",type:"number"},
      {name:"details",label:"تفاصيل الدرجات بصيغة JSON",type:"textarea",value:"{}"},
      {name:"is_published",label:"إتاحة النتيجة للطالب",type:"checkbox",value:true}
    ]}
  };

  function moduleMessage(message, error=false) {
    moduleStatus.textContent = message;
    moduleStatus.style.color = error ? "#a33" : "#806329";
    moduleStatus.style.background = error ? "#fff0f0" : "#f6f2e8";
  }
  function el(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }
  function makeModuleField(field, users=[]) {
    const wrap = el("div","module-field");
    const label = el("label","",field.label);
    label.htmlFor = "mf_" + field.name;
    let control;
    if (field.type === "textarea") {
      control = document.createElement("textarea");
      control.rows = 3;
      control.value = field.value || "";
    } else if (field.type === "select") {
      control = document.createElement("select");
      (field.options || []).forEach(([value,labelText]) => {
        const option = document.createElement("option");
        option.value = value; option.textContent = labelText; control.append(option);
      });
      control.value = field.value ?? "";
      if (field.name === "student_id") {
        const blank = document.createElement("option"); blank.value = ""; blank.textContent = "بدون ربط بحساب"; control.append(blank);
        users.forEach(user => {
          const option = document.createElement("option");
          option.value = user.id;
          option.textContent = (user.display_name || "طالب بلا اسم") + " — " + (user.seat_number || "بدون رقم جلوس");
          control.append(option);
        });
      }
    } else {
      control = document.createElement("input");
      control.type = field.type || "text";
      if (field.type === "checkbox") control.checked = Boolean(field.value);
      else control.value = field.value ?? "";
      if (field.placeholder) control.placeholder = field.placeholder;
    }
    control.id = "mf_" + field.name;
    control.name = field.name;
    control.required = Boolean(field.required);
    if (field.type === "file") control.accept = field.name === "image_file" ? "image/jpeg,image/png,image/webp" : ".pdf,.doc,.docx";
    wrap.append(label,control);
    return wrap;
  }

  async function loadSectionsModule() {
    const {data,error}=await client.from("school_site_sections").select("section_key,title,page_path,is_visible,sort_order").order("sort_order");
    if(error){moduleList.replaceChildren(el("div","empty-state","تعذر تحميل إعدادات ظهور الأقسام: "+error.message));return;}
    $("moduleCount").textContent=(data||[]).length+" قسم";
    moduleList.replaceChildren();
    moduleForm.hidden=true;
    moduleList.append(el("p","section-manager-help","فعّل أو أوقف أي قسم. التغيير يُحفظ فورًا ويظهر للزوار بعد تحديث الموقع."));
    (data||[]).forEach(item=>{
      const row=el("article","section-visibility-row");
      const copy=el("div","section-visibility-copy");
      copy.append(el("b","",item.title),el("small","",item.page_path==="index.html"?"الصفحة الرئيسية":"صفحة مستقلة"));
      const label=el("label","switch-control");
      const input=document.createElement("input");input.type="checkbox";input.checked=Boolean(item.is_visible);input.setAttribute("aria-label",(item.is_visible?"إخفاء ":"إظهار ")+item.title);
      const slider=el("span","switch-slider");
      label.append(input,slider);
      const state=el("small",item.is_visible?"section-state visible":"section-state hidden-state",item.is_visible?"ظاهر للزوار":"مخفي");
      input.addEventListener("change",async()=>{
        input.disabled=true;state.textContent="جارٍ الحفظ…";
        const {error:updateError}=await client.from("school_site_sections").update({is_visible:input.checked,updated_at:new Date().toISOString()}).eq("section_key",item.section_key);
        input.disabled=false;
        if(updateError){input.checked=!input.checked;state.textContent="تعذر الحفظ";return moduleMessage("لم يتم تحديث القسم: "+updateError.message,true);}
        item.is_visible=input.checked;state.textContent=input.checked?"ظاهر للزوار":"مخفي";state.className=input.checked?"section-state visible":"section-state hidden-state";
        moduleMessage("تم تحديث ظهور قسم «"+item.title+"».");
      });
      row.append(copy,label,state);moduleList.append(row);
    });
  }

  async function loadResultFilesModule() {
    const box=el("div","result-file-admin-box");
    box.append(el("h3","form-subtitle","استيراد كشف درجات الطلاب"));
    box.append(el("p","branding-help","ارفع ملف Excel أو CSV يحتوي درجات الطلاب. يجب أن يحتوي على عمود باسم الطالب وعمود رقم الجلوس، وباقي الأعمدة تكون المواد والدرجات. لن يتم إتاحة الكشف الكامل للزوار."));
    const form=document.createElement("form");form.className="result-file-upload-form";
    const titleWrap=el("div","module-field"),titleLabel=el("label","","اسم الامتحان أو الكشف");
    const title=document.createElement("input");title.required=true;title.maxLength=160;title.placeholder="مثال: نتيجة الفصل الدراسي الأول";
    titleWrap.append(titleLabel,title);
    const yearWrap=el("div","module-field"),yearLabel=el("label","","العام الدراسي");
    const year=document.createElement("input");year.required=true;year.value="2026/2027";
    yearWrap.append(yearLabel,year);
    const fileWrap=el("div","module-field"),fileLabel=el("label","","ملف درجات الطلاب");
    const file=document.createElement("input");file.type="file";file.required=true;file.accept=".xlsx,.xls,.csv";
    fileWrap.append(fileLabel,file);
    const publishWrap=el("label","check-row"),publish=document.createElement("input");publish.type="checkbox";publish.checked=false;publishWrap.append(publish,el("span","","إتاحة الاستعلام عن النتائج فور الاستيراد (اتركه غير محدد لحفظ الكشف كمسودة)"));
    const submit=el("button","primary-btn","استيراد درجات الطلاب");submit.type="submit";
    const status=el("div","status","الصيغ المدعومة: Excel أو CSV. الحد الأقصى 20 ميجابايت. لا ترفع PDF أو صورة.");
    form.append(titleWrap,yearWrap,fileWrap,publishWrap,submit,status);
    form.addEventListener("submit",async event=>{
      event.preventDefault();
      const selected=file.files?.[0];if(!selected)return;
      if(!window.XLSX){status.textContent="تعذر تحميل قارئ ملفات Excel. حدّث الصفحة وحاول مرة أخرى.";return;}
      if(selected.size>20*1024*1024){status.textContent="حجم الملف يجب ألا يتجاوز 20 ميجابايت.";return;}
      const extension=selected.name.toLowerCase().split(".").pop();
      if(!["xlsx","xls","csv"].includes(extension)){status.textContent="اختر ملف Excel أو CSV فقط.";return;}
      submit.disabled=true;status.textContent="جارٍ قراءة ملف الدرجات…";
      let records=[];
      try{
        const buffer=await selected.arrayBuffer();
        const workbook=XLSX.read(buffer,{type:"array",raw:false});
        const firstSheet=workbook.SheetNames[0];
        if(!firstSheet)throw new Error("الملف لا يحتوي على ورقة بيانات.");
        const sheet=workbook.Sheets[firstSheet];
        const rows=XLSX.utils.sheet_to_json(sheet,{defval:"",raw:false});
        if(!rows.length)throw new Error("لا توجد بيانات طلاب داخل الملف.");
        const keys=Object.keys(rows[0]||{});
        const normalizeHeader=value=>String(value||"").normalize("NFKC").replace(/[\u064B-\u065F\u0670\u0640]/g,"").replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه").replace(/[\s_\-./]+/g,"").toLowerCase();
        const nameKey=keys.find(key=>{const h=normalizeHeader(key);return (h.includes("اسم")&&(h.includes("طالب")||h.includes("رباعي")||h==="الاسم"))||["studentname","fullname","name"].includes(h);});
        const seatKey=keys.find(key=>{const h=normalizeHeader(key);return h.includes("جلوس")||["seatnumber","seatno","seat"].includes(h);});
        if(!nameKey||!seatKey)throw new Error("لم أجد عمود اسم الطالب ورقم الجلوس. تأكد من كتابة عناوين الأعمدة في أول صف.");
        const normalizeName=value=>String(value||"").normalize("NFKC").replace(/[\u064B-\u065F\u0670\u0640]/g,"").replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه").replace(/\s+/g," ").trim().toLocaleLowerCase("ar");
        const normalizeSeat=value=>String(value??"").trim().replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[^0-9A-Za-z]/g,"");
        const seen=new Set();
        records=rows.map(row=>{
          const studentName=String(row[nameKey]??"").trim();
          const seatNumber=normalizeSeat(row[seatKey]);
          const normalizedName=normalizeName(studentName);
          if(!studentName||!seatNumber)return null;
          if(seen.has(seatNumber))throw new Error("رقم الجلوس "+seatNumber+" مكرر في الملف. صحح التكرار قبل الاستيراد.");
          seen.add(seatNumber);
          const grades={};
          Object.entries(row).forEach(([key,value])=>{
            const header=normalizeHeader(key);
            const privateField=["رقمقومي","الرقمالقومي","قومي","تليفون","هاتف","موبايل","وليالامر","البريدالالكتروني","العنوان"].some(term=>header.includes(term));
            if(key===nameKey||key===seatKey||privateField||value===null||value===undefined||String(value).trim()==="")return;
            grades[String(key).trim()]=typeof value==="number"?value:String(value).trim();
          });
          return {student_name:studentName,normalized_name:normalizedName,seat_number:seatNumber,grades};
        }).filter(Boolean);
        if(!records.length)throw new Error("لم أجد صفوفًا تحتوي على اسم ورقم جلوس صحيحين.");
      }catch(parseError){submit.disabled=false;status.textContent=parseError.message||"تعذر قراءة الملف.";return;}
      status.textContent="تمت قراءة "+records.length+" طالب. جارٍ حفظ النتائج بأمان…";
      const {data:batch,error:batchError}=await client.from("school_result_batches").insert({
        title:title.value.trim(),academic_year:year.value.trim(),source_file_name:selected.name,
        record_count:records.length,is_published:publish.checked,created_by:currentUser.id
      }).select("id").single();
      if(batchError){submit.disabled=false;status.textContent="تعذر إنشاء كشف النتائج: "+batchError.message;return;}
      let saved=0,saveError=null;
      for(let i=0;i<records.length;i+=200){
        const chunk=records.slice(i,i+200).map(record=>({...record,batch_id:batch.id}));
        const {error}=await client.from("school_student_results").insert(chunk);
        if(error){saveError=error;break;}
        saved+=chunk.length;status.textContent="تم حفظ "+saved+" من "+records.length+" طالب…";
      }
      if(saveError){
        await client.from("school_result_batches").delete().eq("id",batch.id);
        submit.disabled=false;status.textContent="لم يكتمل الاستيراد وتم التراجع عن الدفعة. راجع الملف: "+saveError.message;return;
      }
      const wasPublished=publish.checked;form.reset();year.value="2026/2027";publish.checked=false;submit.disabled=false;
      status.textContent="تم استيراد درجات "+saved+" طالب بنجاح. "+(wasPublished?"وتم إتاحة الاستعلام عنها.":"والكشف محفوظ كمسودة غير منشورة.");
      await renderBatches();
    });
    box.append(form);
    moduleList.replaceChildren(box);
    const listBox=el("div","result-file-admin-list");
    moduleList.append(listBox);
    async function renderBatches(){
      const {data,error}=await client.from("school_result_batches").select("id,title,academic_year,source_file_name,record_count,is_published,created_at").order("created_at",{ascending:false});
      listBox.replaceChildren(el("h3","form-subtitle","كشوف الدرجات المستوردة"));
      if(error){listBox.append(el("p","empty-state","تعذر تحميل كشوف الدرجات: "+error.message));return;}
      $("moduleCount").textContent=(data||[]).length+" كشف";
      if(!data?.length){listBox.append(el("p","empty-state","لم يتم استيراد أي كشف درجات بعد."));return;}
      data.forEach(item=>{
        const row=el("article","result-file-admin-row"),info=el("div","result-file-admin-info");
        info.append(el("b","",item.title),el("small","",item.academic_year+" • "+item.record_count+" طالب • "+item.source_file_name),el("small",item.is_published?"section-state visible":"section-state hidden-state",item.is_published?"الاستعلام متاح":"غير منشور"));
        const actions=el("div","module-actions");
        const toggle=el("button","secondary-btn",item.is_published?"إيقاف الاستعلام":"إتاحة الاستعلام");toggle.type="button";
        toggle.addEventListener("click",async()=>{
          const {error:err}=await client.from("school_result_batches").update({is_published:!item.is_published}).eq("id",item.id);
          if(err)return alert("تعذر تحديث حالة الكشف: "+err.message);
          await renderBatches();
        });
        const del=el("button","delete-btn","حذف الكشف");del.type="button";
        del.addEventListener("click",async()=>{
          if(!confirm("سيتم حذف جميع درجات هذا الكشف نهائيًا. هل تريد المتابعة؟"))return;
          const {error:err}=await client.from("school_result_batches").delete().eq("id",item.id);
          if(err)return alert("تعذر حذف الكشف: "+err.message);
          await renderBatches();
        });
        actions.append(toggle,del);row.append(info,actions);listBox.append(row);
      });
    }
    await renderBatches();
  }

  async function loadForumModule(){
    const {data:settings,error}=await client.from("school_forum_settings").select("*").eq("id",1).single();
    if(error){moduleList.replaceChildren(el("div","empty-state","تعذر تحميل إعدادات المنتدى: "+error.message));return;}
    const box=el("div","forum-admin-settings");
    box.append(el("p","branding-help","تحكم في فتح المنتدى وشروط الدخول وصلاحيات المشاركة والرد والتفاعل والإشعارات."));
    const form=document.createElement("form");form.className="news-form";
    const field=(label,control)=>{const wrap=el("label","forum-admin-field");wrap.append(el("span","",label),control);form.append(wrap);};
    const title=document.createElement("input");title.value=settings.forum_name;title.maxLength=160;field("اسم المنتدى",title);
    const rules=document.createElement("textarea");rules.rows=5;rules.maxLength=5000;rules.value=settings.rules;field("شروط المنتدى",rules);
    const toggles={is_open:"فتح المنتدى",posting_enabled:"السماح بنشر الرسائل",replies_enabled:"السماح بالردود",reactions_enabled:"السماح بالتفاعلات",notifications_enabled:"إرسال إشعارات الرسائل"};
    const inputs={};
    Object.entries(toggles).forEach(([key,label])=>{const wrap=el("label","check-row");const input=document.createElement("input");input.type="checkbox";input.checked=!!settings[key];inputs[key]=input;wrap.append(input,el("span","",label));form.append(wrap);});
    const save=el("button","primary-btn","حفظ إعدادات المنتدى");save.type="submit";form.append(save);
    const status=el("div","status","تظهر التغييرات مباشرة في صفحة المنتدى.");
    form.append(status);
    form.addEventListener("submit",async e=>{e.preventDefault();save.disabled=true;const payload={forum_name:title.value.trim(),rules:rules.value.trim(),updated_by:currentUser.id};Object.entries(inputs).forEach(([k,v])=>payload[k]=v.checked);const {error:saveError}=await client.from("school_forum_settings").update(payload).eq("id",1);save.disabled=false;status.textContent=saveError?"تعذر حفظ الإعدادات: "+saveError.message:"تم حفظ إعدادات المنتدى.";});
    box.append(form);moduleList.replaceChildren(box);
    const {data:members, error:memberError}=await client.from("school_forum_members").select("user_id,is_banned,can_post,can_reply,can_react,joined_at").order("joined_at",{ascending:false}).limit(200);
    const heading=el("h3","form-subtitle","إدارة أعضاء المنتدى وصلاحياتهم");
    moduleList.append(heading);
    if(memberError){moduleList.append(el("p","empty-state","تعذر تحميل الأعضاء: "+memberError.message));return;}
    const ids=(members||[]).map(x=>x.user_id);
    const {data:profiles}=ids.length?await client.from("user_profiles").select("id,display_name,grade,class_name").in("id",ids):{data:[]};
    const people=new Map((profiles||[]).map(p=>[p.id,p]));
    $("moduleCount").textContent=(members||[]).length+" عضو";
    if(!members?.length){moduleList.append(el("p","empty-state","لم ينضم أي طالب إلى المنتدى حتى الآن."));return;}
    members.forEach(member=>{
      const person=people.get(member.user_id)||{};
      const card=el("article","module-card forum-member-admin-card");
      card.append(el("h3","",person.display_name||"عضو المنتدى"));
      card.append(el("small","module-meta",(person.grade||"")+(person.class_name?" • "+person.class_name:"")));
      const controls=el("div","forum-member-permissions");
      const labels={is_banned:"إيقاف العضو",can_post:"نشر الرسائل",can_reply:"الردود",can_react:"التفاعلات"};
      const checks={};
      Object.entries(labels).forEach(([key,label])=>{const wrap=el("label","check-row");const input=document.createElement("input");input.type="checkbox";input.checked=!!member[key];checks[key]=input;wrap.append(input,el("span","",label));controls.append(wrap);});
      const saveMember=el("button","primary-btn compact","حفظ الصلاحيات");saveMember.type="button";
      saveMember.addEventListener("click",async()=>{saveMember.disabled=true;const payload={};Object.entries(checks).forEach(([k,v])=>payload[k]=v.checked);const {error:updateError}=await client.from("school_forum_members").update(payload).eq("user_id",member.user_id);saveMember.disabled=false;if(updateError)alert("تعذر تحديث الصلاحيات: "+updateError.message);else saveMember.textContent="تم الحفظ ✓";});
      card.append(controls,saveMember);moduleList.append(card);
    });
    const deleteHeading=el("h3","form-subtitle","إدارة المشاركات");
    const {data:posts}=await client.from("school_forum_messages").select("id,author_name,body,created_at,parent_id,category").order("created_at",{ascending:false}).limit(50);
    moduleList.append(deleteHeading);
    (posts||[]).forEach(post=>{const row=el("article","result-file-admin-row");const info=el("div","result-file-admin-info");const categoryLabel={general:"المناقشات العامة",academic:"المواد الدراسية",questions:"الأسئلة والاستفسارات",suggestions:"الاقتراحات",activities:"الأنشطة المدرسية"}[post.category]||"المناقشات العامة";info.append(el("b","",post.author_name),el("small","",post.parent_id?"رد على مشاركة":categoryLabel),el("p","",post.body.slice(0,220)));const del=el("button","delete-btn","حذف للجميع");del.type="button";del.onclick=async()=>{if(!confirm("حذف الرسالة وردودها نهائيًا من المنتدى؟"))return;const {error}=await client.from("school_forum_messages").delete().eq("id",post.id);if(error)alert("تعذر الحذف: "+error.message);else await loadForumModule();};row.append(info,del);moduleList.append(row);});
  }
  async function loadStatsModule(){
    const list=$("moduleList"), count=$("moduleCount");
    list.replaceChildren(el("div","empty-state","جارٍ جمع إحصائيات المدرسة…"));
    const metric=async(table,configure)=>{let q=client.from(table).select("id",{count:"exact",head:true});if(configure)q=configure(q);const {count,error}=await q;return {count:count??0,error};};
    const specs=[
      ["الطلاب المعتمدون","user_profiles",q=>q.eq("role","student").eq("status","approved"),"👨‍🎓"],
      ["طلبات الحسابات المعلقة","user_profiles",q=>q.eq("status","pending"),"🕓"],
      ["المعلمون المسجلون","user_profiles",q=>q.eq("role","teacher"),"👩‍🏫"],
      ["إجمالي الأخبار","school_news",null,"📰"],
      ["الأخبار المنشورة","school_news",q=>q.eq("is_published",true),"📢"],
      ["مسودات الأخبار","school_news",q=>q.eq("is_published",false),"📝"],
      ["ملفات معرض الصور","school_gallery",null,"🖼️"],
      ["الفعاليات المنشورة","school_events",q=>q.eq("is_published",true),"📅"],
      ["أعضاء المنتدى","school_forum_members",q=>q.eq("is_banned",false),"💬"],
      ["رسائل المنتدى","school_forum_messages",null,"✉️"],
      ["إشعارات المنتدى","school_forum_notifications",null,"🔔"],
      ["سجلات الحضور","school_attendance",null,"🗓️"],
      ["الشكاوى والمقترحات","school_complaints",null,"📨"],
      ["النتائج المسجلة","school_student_results",null,"🏅"]
    ];
    const results=await Promise.all(specs.map(async([label,table,filter,icon])=>({label,icon,...await metric(table,filter)})));
    if(isMainAdmin){
      const {data:activeCount,error:activeError}=await client.rpc("get_school_active_users_count");
      results.push({label:"المستخدمون النشطون خلال آخر 30 يومًا",icon:"🟢",count:activeCount??0,error:activeError});
    }
    const schoolToday=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    const attendanceStatuses=[
      ["الحاضرون اليوم","present","✅"],
      ["الغائبون اليوم","absent","⛔"],
      ["المتأخرون اليوم","late","⏰"],
      ["الحضور بعذر اليوم","excused","📝"]
    ];
    const todayAttendance=await Promise.all(attendanceStatuses.map(async([label,status,icon])=>{
      const {count,error}=await client.from("school_attendance").select("id",{count:"exact",head:true}).eq("attendance_date",schoolToday).eq("status",status);
      return {label,icon,count:count??0,error};
    }));
    results.push(...todayAttendance);
    let weeklyAttendancePanel=null;
    if(isMainAdmin){
      const [year,month,day]=schoolToday.split("-").map(Number);
      const endUtc=new Date(Date.UTC(year,month-1,day));
      const startUtc=new Date(endUtc);
      startUtc.setUTCDate(startUtc.getUTCDate()-6);
      const weekStart=startUtc.toISOString().slice(0,10);
      const {data:weekRows,error:weekError}=await client.from("school_attendance")
        .select("attendance_date,status")
        .gte("attendance_date",weekStart)
        .lte("attendance_date",schoolToday);
      weeklyAttendancePanel=el("section","admin-weekly-attendance");
      weeklyAttendancePanel.append(el("h3","","معدل الحضور والغياب — آخر 7 أيام"));
      if(weekError){
        weeklyAttendancePanel.append(el("p","admin-stats-note","تعذر تحميل بيانات الأسبوع: "+weekError.message));
      }else{
        const days=[];
        for(let offset=0;offset<7;offset++){
          const date=new Date(startUtc);
          date.setUTCDate(date.getUTCDate()+offset);
          const key=date.toISOString().slice(0,10);
          const rows=(weekRows||[]).filter(row=>row.attendance_date===key);
          const present=rows.filter(row=>row.status==="present").length;
          const late=rows.filter(row=>row.status==="late").length;
          const absent=rows.filter(row=>row.status==="absent").length;
          const excused=rows.filter(row=>row.status==="excused").length;
          const denominator=present+late+absent;
          days.push({key,present,late,absent,excused,rate:denominator?Math.round((present+late)*100/denominator):0});
        }
        const chart=el("div","admin-weekly-chart");
        days.forEach(dayData=>{
          const column=el("div","admin-weekly-day");
          const rate=el("strong","",dayData.rate+"%");
          const track=el("div","admin-weekly-track");
          const attended=el("span","admin-weekly-attended");
          attended.style.height=dayData.rate+"%";
          track.append(attended);
          const dateLabel=el("small","",dayData.key.slice(5).replace("-","/"));
          const detail=el("small","admin-weekly-detail","حضور: "+(dayData.present+dayData.late)+" • غياب: "+dayData.absent);
          column.append(rate,track,dateLabel,detail);
          column.title="حاضر: "+dayData.present+"، متأخر: "+dayData.late+"، غائب: "+dayData.absent+"، بعذر: "+dayData.excused;
          chart.append(column);
        });
        weeklyAttendancePanel.append(chart,el("p","admin-stats-note","نسبة الانتظام = (الحاضرون + المتأخرون) ÷ (الحاضرون + المتأخرون + الغائبون). حالات الغياب بعذر مستبعدة من المقام. الأيام بلا سجلات تظهر 0%."));
      }
    }
    let newsPerformancePanel=null;
    {
      const [year,month,day]=schoolToday.split("-").map(Number);
      const todayUtc=new Date(Date.UTC(year,month-1,day));
      const newsStart=new Date(todayUtc);
      newsStart.setUTCDate(newsStart.getUTCDate()-6);
      const queryFrom=new Date(newsStart.getTime()-24*60*60*1000);
      const {data:newsRows,error:newsError}=await client.from("school_news")
        .select("created_at,is_published")
        .gte("created_at",queryFrom.toISOString())
        .order("created_at",{ascending:true})
        .limit(1000);
      newsPerformancePanel=el("section","admin-news-performance");
      newsPerformancePanel.append(el("h3","","أداء الأخبار والإعلانات — آخر 7 أيام"));
      if(newsError){
        newsPerformancePanel.append(el("p","admin-stats-note","تعذر تحميل تحليل الأخبار: "+newsError.message));
      }else{
        const dateKey=value=>new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(value));
        const days=[];
        for(let offset=0;offset<7;offset++){
          const date=new Date(newsStart);
          date.setUTCDate(date.getUTCDate()+offset);
          const key=date.toISOString().slice(0,10);
          const rows=(newsRows||[]).filter(row=>dateKey(row.created_at)===key);
          days.push({key,total:rows.length,published:rows.filter(row=>row.is_published).length,drafts:rows.filter(row=>!row.is_published).length});
        }
        const maxTotal=Math.max(1,...days.map(day=>day.total));
        const chart=el("div","admin-news-chart");
        days.forEach(dayData=>{
          const column=el("div","admin-news-day");
          const total=el("strong","",String(dayData.total));
          const track=el("div","admin-news-track");
          const published=el("span","admin-news-published");
          const drafts=el("span","admin-news-drafts");
          published.style.height=(dayData.published/maxTotal*100)+"%";
          drafts.style.height=(dayData.drafts/maxTotal*100)+"%";
          track.append(published,drafts);
          column.append(total,track,el("small","",dayData.key.slice(5).replace("-","/")));
          column.title="الإجمالي: "+dayData.total+" • منشور حاليًا: "+dayData.published+" • مسودة حاليًا: "+dayData.drafts;
          chart.append(column);
        });
        const totalWeek=days.reduce((sum,item)=>sum+item.total,0);
        const publishedWeek=days.reduce((sum,item)=>sum+item.published,0);
        const draftsWeek=days.reduce((sum,item)=>sum+item.drafts,0);
        const summary=el("div","admin-news-summary");
        summary.append(
          el("span","","أُضيف خلال الفترة: "+totalWeek),
          el("span","","منشور حاليًا: "+publishedWeek),
          el("span","","مسودة حاليًا: "+draftsWeek)
        );
        newsPerformancePanel.append(summary,chart,el("p","admin-stats-note","يعرض الرسم عدد الأخبار التي أُضيفت في كل يوم خلال آخر 7 أيام، ويقسمها حسب حالتها الحالية (منشور أو مسودة)، وليس تاريخ النشر الفعلي. "+((newsRows||[]).length===1000?"تم بلوغ حد قراءة 1000 سجل؛ قد تكون الأعداد أقل من الإجمالي الفعلي.":"")));
      }
    }
    let adminActivityPanel=null;
    if(isMainAdmin){
      const [year,month,day]=schoolToday.split("-").map(Number);
      const activityToday=new Date(Date.UTC(year,month-1,day));
      const activityStart=new Date(activityToday);
      activityStart.setUTCDate(activityStart.getUTCDate()-6);
      const queryFrom=new Date(activityStart.getTime()-24*60*60*1000);
      const {data:activityRows,error:activityError}=await client.from("school_admin_activity")
        .select("created_at,action")
        .gte("created_at",queryFrom.toISOString())
        .order("created_at",{ascending:true})
        .limit(1000);
      adminActivityPanel=el("section","admin-news-performance");
      adminActivityPanel.append(el("h3","","نشاط الإدارة — آخر 7 أيام"));
      if(activityError){
        adminActivityPanel.append(el("p","admin-stats-note","تعذر تحميل سجل نشاط الإدارة: "+activityError.message));
      }else{
        const dateKey=value=>new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(value));
        const days=[];
        for(let offset=0;offset<7;offset++){
          const date=new Date(activityStart);
          date.setUTCDate(date.getUTCDate()+offset);
          const key=date.toISOString().slice(0,10);
          const rows=(activityRows||[]).filter(row=>dateKey(row.created_at)===key);
          days.push({
            key,
            add:rows.filter(row=>row.action==="إضافة").length,
            edit:rows.filter(row=>row.action==="تعديل").length,
            remove:rows.filter(row=>row.action==="حذف").length,
            other:rows.filter(row=>!["إضافة","تعديل","حذف"].includes(row.action)).length
          });
        }
        const totals=days.reduce((sum,item)=>({add:sum.add+item.add,edit:sum.edit+item.edit,remove:sum.remove+item.remove,other:sum.other+item.other}),{add:0,edit:0,remove:0,other:0});
        const maxTotal=Math.max(1,...days.map(item=>item.add+item.edit+item.remove+item.other));
        const summary=el("div","admin-news-summary");
        summary.append(
          el("span","","إضافة: "+totals.add),
          el("span","","تعديل: "+totals.edit),
          el("span","","حذف: "+totals.remove),
          el("span","","عمليات أخرى: "+totals.other),
          el("span","","الإجمالي: "+(totals.add+totals.edit+totals.remove+totals.other))
        );
        const chart=el("div","admin-news-chart");
        days.forEach(dayData=>{
          const total=dayData.add+dayData.edit+dayData.remove+dayData.other;
          const column=el("div","admin-news-day");
          const track=el("div","admin-news-track");
          const segments=[
            ["admin-news-published",dayData.add,"linear-gradient(180deg,#c7a34d,#92702b)"],
            ["admin-news-drafts",dayData.edit,"#547da8"],
            ["admin-news-drafts",dayData.remove,"#b66c61"],
            ["admin-news-drafts",dayData.other,"#9aa5b1"]
          ];
          segments.forEach(([className,value,background])=>{
            const segment=el("span",className);
            segment.style.height=(value/maxTotal*100)+"%";
            segment.style.background=background;
            if(value)segment.title=String(value);
            track.append(segment);
          });
          column.append(el("strong","",String(total)),track,el("small","",dayData.key.slice(5).replace("-","/")));
          column.title="إضافة: "+dayData.add+" • تعديل: "+dayData.edit+" • حذف: "+dayData.remove+" • أخرى: "+dayData.other;
          chart.append(column);
        });
        adminActivityPanel.append(summary,chart,el("p","admin-stats-note","يعرض العمليات المسجلة فعليًا في سجل نشاط الإدارة، وفق توقيت القاهرة. «عمليات أخرى» تشمل إجراءات مثل إنشاء حساب أو إيقافه. لا يشمل هذا المؤشر زيارات الموقع أو نشاط الزوار. "+((activityRows||[]).length===1000?"تم بلوغ حد قراءة 1000 سجل؛ قد تكون الأعداد أقل من الإجمالي الفعلي.":"")));
      }
    }
    let pageVisitsPanel=null;
    if(isMainAdmin){
      const [year,month,day]=schoolToday.split("-").map(Number);
      const visitsToday=new Date(Date.UTC(year,month-1,day));
      const visitsStart=new Date(visitsToday);
      visitsStart.setUTCDate(visitsStart.getUTCDate()-6);
      const rolling24Start=new Date(Date.now()-24*60*60*1000);
      const comparisonStart=new Date(rolling24Start.getTime()-7*24*60*60*1000);
      const queryFrom=new Date(comparisonStart);
      const {data:visitRows,error:visitError}=await client.from("school_page_visits")
        .select("page_key,visitor_id,visited_at")
        .gte("visited_at",queryFrom.toISOString())
        .order("visited_at",{ascending:false})
        .limit(5000);
      const pageNames={
        index:"الرئيسية",about:"عن المدرسة",activities:"الأنشطة المدرسية",
        calendar:"التقويم المدرسي",complaints:"الشكاوى والمقترحات",contact:"تواصل معنا",
        faq:"الأسئلة الشائعة",forum:"منتدى الطلاب",gallery:"معرض الصور",
        honors:"المتفوقون والمكرمون",library:"المكتبة المدرسية",news:"الأخبار والإعلانات",
        portal:"بوابة الطالب",results:"نتائج الامتحانات",services:"الخدمات المدرسية",
        "student-corner":"ركن الطالب",teachers:"هيئة التدريس والقيادات",timetable:"الجداول الدراسية"
      };
      pageVisitsPanel=el("section","admin-page-visits");
      pageVisitsPanel.append(el("h3","","الأقسام الأكثر زيارة — آخر 7 أيام"));
      if(visitError){
        pageVisitsPanel.append(el("p","admin-stats-note","تعذر تحميل إحصائيات الزيارات: "+visitError.message));
      }else{
        const rows=(visitRows||[]).filter(row=>{
          const key=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(row.visited_at));
          return key>=visitsStart.toISOString().slice(0,10) && key<=schoolToday;
        });
        const dateKey=value=>new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(value));
        const grouped=new Map();
        rows.forEach(row=>{
          if(!grouped.has(row.page_key))grouped.set(row.page_key,{key:row.page_key,visits:0,visitors:new Set()});
          const item=grouped.get(row.page_key);
          item.visits++;
          item.visitors.add(row.visitor_id);
        });
        const ranked=[...grouped.values()].map(item=>({
          key:item.key,title:pageNames[item.key]||item.key,visits:item.visits,unique:item.visitors.size
        })).sort((a,b)=>b.visits-a.visits||b.unique-a.unique);
        const uniqueVisitors=new Set(rows.map(row=>row.visitor_id));
        const todayVisits=rows.filter(row=>dateKey(row.visited_at)===schoolToday).length;
        const daily=[];
        for(let offset=0;offset<7;offset++){
          const date=new Date(visitsStart);
          date.setUTCDate(date.getUTCDate()+offset);
          const key=date.toISOString().slice(0,10);
          daily.push({key,total:rows.filter(row=>dateKey(row.visited_at)===key).length});
        }
        const summary=el("div","admin-news-summary");
        summary.append(
          el("span","","زيارات اليوم: "+todayVisits.toLocaleString("ar-EG")),
          el("span","","إجمالي آخر 7 أيام: "+rows.length.toLocaleString("ar-EG")),
          el("span","","زوار مميزون تقريبيًا: "+uniqueVisitors.size.toLocaleString("ar-EG")),
          el("span","","أقسام نشطة: "+ranked.length.toLocaleString("ar-EG"))
        );
        pageVisitsPanel.append(summary);
        const alertRows=(visitRows||[]).filter(row=>Number.isFinite(new Date(row.visited_at).getTime()));
        const currentByPage=new Map();
        const baselineByPage=new Map();
        alertRows.forEach(row=>{
          const time=new Date(row.visited_at).getTime();
          if(time>=rolling24Start.getTime() && time<=Date.now()){
            currentByPage.set(row.page_key,(currentByPage.get(row.page_key)||0)+1);
          }else if(time>=comparisonStart.getTime() && time<rolling24Start.getTime()){
            baselineByPage.set(row.page_key,(baselineByPage.get(row.page_key)||0)+1);
          }
        });
        const sectionAlerts=Object.entries(pageNames).map(([key,title])=>{
          const current=currentByPage.get(key)||0;
          const previous=baselineByPage.get(key)||0;
          const dailyAverage=previous/7;
          return {key,title,current,previous,dailyAverage};
        }).filter(item=>item.current>=10 && item.dailyAverage>0 && item.current>=dailyAverage*2)
          .sort((a,b)=>(b.current/b.dailyAverage)-(a.current/a.dailyAverage));
        const trafficAlert=el("div","admin-page-visit-alert");
        if(sectionAlerts.length){
          trafficAlert.classList.add("is-warning");
          trafficAlert.append(el("strong","","⚠️ تنبيه: ارتفاع ملحوظ في زيارات أقسام محددة"));
          sectionAlerts.slice(0,5).forEach(item=>{
            const increase=Math.round((item.current/item.dailyAverage-1)*100);
            trafficAlert.append(el("p","",item.title+": "+item.current.toLocaleString("ar-EG")+" زيارة خلال آخر 24 ساعة، مقابل متوسط "+item.dailyAverage.toFixed(1).replace(/\\.0$/,"")+" زيارة يوميًا خلال الأيام السبعة السابقة (زيادة تقارب "+increase.toLocaleString("ar-EG")+"٪)."));
          });
          if(sectionAlerts.length>5)trafficAlert.append(el("p","","هناك "+(sectionAlerts.length-5)+" أقسام أخرى تحقق شرط التنبيه."));
        }else{
          trafficAlert.classList.add("is-neutral");
          trafficAlert.append(
            el("strong","","متابعة الزيارات حسب القسم"),
            el("p","","لا يوجد حاليًا قسم تجاوز شرط التنبيه: 10 زيارات على الأقل خلال آخر 24 ساعة، وبمعدل لا يقل عن ضعفي متوسطه اليومي في الأيام السبعة السابقة. لا تُحسب نسبة زيادة إذا كان خط الأساس صفرًا.")
          );
        }
        pageVisitsPanel.append(trafficAlert);
        const lowActivitySections=Object.entries(pageNames).map(([key,title])=>{
          const current=currentByPage.get(key)||0;
          const previous=baselineByPage.get(key)||0;
          const dailyAverage=previous/7;
          return {key,title,current,previous,dailyAverage};
        }).filter(item=>item.previous>=14 && item.dailyAverage>=2 && item.current<=item.dailyAverage*0.4)
          .sort((a,b)=>(a.current/Math.max(a.dailyAverage,0.01))-(b.current/Math.max(b.dailyAverage,0.01)));
        const lowActivityAlert=el("div","admin-page-visit-alert is-low");
        if(lowActivitySections.length){
          lowActivityAlert.append(el("strong","","📉 تنبيه: انخفاض ملحوظ في نشاط بعض الأقسام"));
          lowActivitySections.slice(0,5).forEach(item=>{
            const decline=Math.round((1-item.current/item.dailyAverage)*100);
            lowActivityAlert.append(el("p","",item.title+": "+item.current.toLocaleString("ar-EG")+" زيارة خلال آخر 24 ساعة، مقابل متوسط "+item.dailyAverage.toFixed(1).replace(/\\.0$/,"")+" زيارة يوميًا خلال الأيام السبعة السابقة (انخفاض يقارب "+decline.toLocaleString("ar-EG")+"٪)."));
          });
          if(lowActivitySections.length>5)lowActivityAlert.append(el("p","","هناك "+(lowActivitySections.length-5)+" أقسام أخرى تحقق شرط انخفاض النشاط."));
        }else{
          lowActivityAlert.append(
            el("strong","","مؤشر استقرار نشاط الأقسام"),
            el("p","","لا يوجد حاليًا قسم انخفض نشاطه بنسبة 60٪ أو أكثر مقارنة بمتوسطه اليومي السابق. لا يظهر التنبيه إلا بعد توفر 14 زيارة على الأقل في فترة المقارنة السابقة.")
          );
        }
        pageVisitsPanel.append(lowActivityAlert);
        const zeroVisitSections=Object.entries(pageNames)
          .map(([key,title])=>({key,title,visits:grouped.get(key)?.visits||0}))
          .filter(item=>item.visits===0)
          .sort((a,b)=>a.title.localeCompare(b.title,"ar"));
        const zeroVisitReport=el("section","admin-zero-visit-report");
        const zeroVisitHeading=el("div","admin-zero-visit-heading");
        zeroVisitHeading.append(
          el("strong","","📭 أقسام لم تُسجل زيارات خلال آخر 7 أيام"),
          el("span","admin-zero-visit-count",zeroVisitSections.length.toLocaleString("ar-EG")+" من "+Object.keys(pageNames).length+" قسمًا")
        );
        zeroVisitReport.append(zeroVisitHeading);
        if(zeroVisitSections.length){
          const zeroVisitList=el("div","admin-zero-visit-list");
          zeroVisitSections.forEach(item=>zeroVisitList.append(el("span","admin-zero-visit-item",item.title)));
          zeroVisitReport.append(zeroVisitList);
        }else{
          zeroVisitReport.append(el("p","admin-stats-note","تم تسجيل زيارة واحدة على الأقل لكل قسم خلال الفترة المعروضة."));
        }
        zeroVisitReport.append(el("p","admin-zero-visit-note","هذا التقرير يوضح الأقسام التي لم تُسجل لها زيارات في السجلات المتاحة خلال آخر 7 أيام فقط، ولا يعني أنها لم تُزر مطلقًا."));
        if((visitRows||[]).length===5000){
          zeroVisitReport.classList.add("is-incomplete");
          zeroVisitReport.append(el("p","admin-zero-visit-warning","تنبيه: تم بلوغ حد قراءة 5000 سجل؛ قد تكون القائمة غير مكتملة، وقد لا تظهر بعض الزيارات في هذا التقرير."));
        }
        pageVisitsPanel.append(zeroVisitReport);
        const trendTitle=el("h4","","مقارنة الزيارات اليومية — آخر 7 أيام");
        trendTitle.style.cssText="margin:18px 0 10px;color:#142b49;font-size:14px";
        pageVisitsPanel.append(trendTitle);
        const trendChart=el("div","admin-news-chart");
        const maxDaily=Math.max(1,...daily.map(item=>item.total));
        daily.forEach(dayData=>{
          const column=el("div","admin-news-day");
          const track=el("div","admin-news-track");
          const bar=el("span","admin-news-published");
          bar.style.height=(dayData.total/maxDaily*100)+"%";
          track.append(bar);
          column.append(el("strong","",""+dayData.total.toLocaleString("ar-EG")),track,el("small","",dayData.key.slice(5).replace("-","/")));
          column.title=dayData.key+" • "+dayData.total+" زيارة";
          trendChart.append(column);
        });
        pageVisitsPanel.append(trendChart);

        const hourlyCounts=Array.from({length:24},()=>0);
        const cairoHourFormatter=new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Cairo",hour:"2-digit",hourCycle:"h23"});
        rows.forEach(row=>{
          const hour=Number(cairoHourFormatter.format(new Date(row.visited_at)));
          if(Number.isInteger(hour)&&hour>=0&&hour<24)hourlyCounts[hour]++;
        });
        const hourlyTitle=el("h4","","أكثر أوقات اليوم نشاطًا — آخر 7 أيام");
        hourlyTitle.style.cssText="margin:20px 0 8px;color:#142b49;font-size:14px";
        pageVisitsPanel.append(hourlyTitle);
        const hourlyTotal=hourlyCounts.reduce((sum,value)=>sum+value,0);
        if(hourlyTotal){
          const peakCount=Math.max(...hourlyCounts);
          const peakHours=hourlyCounts.map((count,hour)=>({count,hour})).filter(item=>item.count===peakCount);
          const peakLabel=peakHours.map(item=>String(item.hour).padStart(2,"0")+":00").join("، ");
          pageVisitsPanel.append(el("p","admin-hourly-peak","⏰ أعلى نشاط مسجل: "+peakLabel+" — "+peakCount.toLocaleString("ar-EG")+" زيارة."));
          const hourlyScroll=el("div","admin-hourly-scroll");
          const hourlyChart=el("div","admin-hourly-chart");
          hourlyCounts.forEach((count,hour)=>{
            const column=el("div","admin-hourly-column");
            const track=el("div","admin-hourly-track");
            const bar=el("span","admin-hourly-bar");
            bar.style.height=(count/Math.max(1,peakCount)*100)+"%";
            if(count===peakCount&&count>0)bar.classList.add("is-peak");
            track.append(bar);
            column.append(el("small","",""+count.toLocaleString("ar-EG")),track,el("b","",String(hour).padStart(2,"0")));
            column.title=String(hour).padStart(2,"0")+":00 — "+count+" زيارة";
            hourlyChart.append(column);
          });
          hourlyScroll.append(hourlyChart);
          pageVisitsPanel.append(hourlyScroll,el("p","admin-hourly-note","الأوقات بتوقيت القاهرة، ويُحسب التوزيع من الزيارات المسجلة خلال الأيام السبعة المعروضة فقط."));
        }else{
          pageVisitsPanel.append(el("p","admin-stats-note","لا توجد زيارات كافية لعرض توزيع النشاط حسب الساعة خلال آخر 7 أيام."));
        }
        if((visitRows||[]).length===5000){
          pageVisitsPanel.append(el("p","admin-hourly-warning","قد يكون توزيع الساعات غير مكتمل؛ تم بلوغ حد قراءة 5000 سجل."));
        }
        if(!ranked.length){
          pageVisitsPanel.append(el("p","admin-stats-note","لا توجد زيارات مسجلة بعد. سيبدأ جمع البيانات مع تصفح الصفحات العامة بعد النشر."));
        }else{
          const topTitle=el("h4","","الأقسام الأكثر زيارة");
          topTitle.style.cssText="margin:18px 0 10px;color:#142b49;font-size:14px";
          pageVisitsPanel.append(topTitle);
          const chart=el("div","admin-page-visits-list");
          const maxVisits=Math.max(1,...ranked.map(item=>item.visits));
          ranked.slice(0,10).forEach(item=>{
            const row=el("div","admin-page-visit-row");
            const info=el("div","admin-page-visit-info");
            info.append(el("b","",item.title),el("small","",item.visits.toLocaleString("ar-EG")+" زيارة • "+item.unique.toLocaleString("ar-EG")+" زائر"));
            const track=el("div","admin-page-visit-track");
            const bar=el("span","admin-page-visit-bar");
            bar.style.width=(item.visits/maxVisits*100)+"%";
            track.append(bar);
            row.append(info,track);
            row.title=item.title+": "+item.visits+" زيارة";
            chart.append(row);
          });
          pageVisitsPanel.append(chart);
          const least=Object.entries(pageNames).map(([key,title])=>({key,title,visits:grouped.get(key)?.visits||0}))
            .sort((a,b)=>a.visits-b.visits||a.title.localeCompare(b.title,"ar"))
            .slice(0,5);
          const leastTitle=el("h4","","الأقسام الأقل زيارة — آخر 7 أيام");
          leastTitle.style.cssText="margin:18px 0 10px;color:#142b49;font-size:14px";
          const leastList=el("div","admin-page-visits-list");
          least.forEach(item=>{
            const row=el("div","admin-page-visit-row");
            row.append(el("div","admin-page-visit-info",item.title),el("small","",""+item.visits.toLocaleString("ar-EG")+" زيارة"));
            leastList.append(row);
          });
          pageVisitsPanel.append(leastTitle,leastList);
        }
        pageVisitsPanel.append(el("p","admin-stats-note","يبدأ التسجيل من تاريخ نشر التحديث، ولا يعرض بيانات سابقة. لا يتم حفظ أسماء أو عناوين IP؛ يُستخدم معرّف عشوائي على الجهاز لاحتساب الزوار بصورة تقريبية. يُحتسب تكرار زيارة الصفحة مرة أخرى بعد مرور 30 دقيقة. "+(rows.length===5000?"تم بلوغ حد قراءة 5000 سجل؛ قد تكون الأعداد أقل من الإجمالي الفعلي.":"")));
      }
    }
    const failed=results.filter(x=>x.error);
    count.textContent=failed.length?("تعذر قراءة "+failed.length+" مؤشرات"):"مؤشرات مباشرة من قاعدة البيانات";
    const grid=el("div","admin-stats-room-grid");
    results.forEach(item=>{const card=el("article","admin-stat-card");card.append(el("span","admin-stat-icon",item.icon),el("b","",item.error?"—":Number(item.count).toLocaleString("ar-EG")),el("small","",item.label));if(item.error)card.title="تعذر تحميل هذا المؤشر بسبب صلاحيات الجدول أو الاتصال";grid.append(card);});
    const refresh=el("button","secondary-btn","↻ تحديث الإحصائيات");refresh.type="button";refresh.onclick=loadStatsModule;
    const note=el("p","admin-stats-note","الأرقام تُحسب مباشرة من قاعدة البيانات وقت فتح الغرفة. مؤشرات الحضور تخص تاريخ اليوم حسب توقيت القاهرة، وتشمل الحضور والغياب والتأخير والحضور بعذر. المستخدم النشط هو حساب طالب أو ولي أمر أو معلم معتمد سجّل الدخول خلال آخر 30 يومًا؛ ولا يشمل زيارات الموقع أو الزوار غير المسجلين.");
    list.replaceChildren(refresh,grid,...(newsPerformancePanel?[newsPerformancePanel]:[]),...(weeklyAttendancePanel?[weeklyAttendancePanel]:[]),...(adminActivityPanel?[adminActivityPanel]:[]),...(pageVisitsPanel?[pageVisitsPanel]:[]),note);
  }
  async function loadLeadershipManager() {
    const keys = [
      "director_general_name","director_general_image_url",
      "directorate_female_deputy_name","directorate_female_deputy_image_url",
      "directorate_male_deputy_name","directorate_male_deputy_image_url",
      "principal_name","manager_image_url",
      "military_commander_name","military_commander_image_url",
      "vice_principal_name","vice_principal_image_url"
    ];
    const {data,error}=await client.from("school_settings").select(keys.join(",")).eq("id",true).single();
    if(error){moduleMessage("تعذر تحميل بيانات القيادات: "+error.message,true);return;}
    const panel=el("section","leadership-manager-panel");
    panel.id="leadershipManagerPanel";
    panel.append(el("div","leadership-manager-heading","إدارة صور وأسماء القيادات المدرسية"));
    panel.append(el("p","branding-help","ارفع صور القيادات من هاتفك، واكتب الأسماء. ستظهر الصور والأسماء تلقائيًا في صفحة القيادات المدرسية."));
    const form=document.createElement("form");
    form.className="leadership-manager-grid";
    const leadershipStatus=el("div","status","");leadershipStatus.setAttribute("role","status");
    const positions=[
      {name:"director_general_name",image:"director_general_image_url",label:"مدير عام الإدارة",icon:"🏛️"},
      {name:"directorate_female_deputy_name",image:"directorate_female_deputy_image_url",label:"وكيلة الإدارة",icon:"👩‍💼"},
      {name:"directorate_male_deputy_name",image:"directorate_male_deputy_image_url",label:"وكيل الإدارة",icon:"👨‍💼"},
      {name:"principal_name",image:"manager_image_url",label:"مدير المدرسة",icon:"🏫"},
      {name:"military_commander_name",image:"military_commander_image_url",label:"القائد العسكري",icon:"🎖️"},
      {name:"vice_principal_name",image:"vice_principal_image_url",label:"وكيلة المدرسة",icon:"👩‍💼"}
    ];
    const payload={};
    positions.forEach(person=>{
      payload[person.name]=data[person.name]||"";
      payload[person.image]=data[person.image]||"";
      const card=el("article","leadership-manager-card");
      card.append(el("span","leadership-manager-role",person.icon+" "+person.label));
      const preview=el("img","leadership-manager-preview");
      preview.alt="صورة "+person.label;
      preview.hidden=!data[person.image];
      if(data[person.image])preview.src=data[person.image];
      const placeholder=el("div","leadership-manager-placeholder",person.icon+" أضف الصورة");
      placeholder.hidden=Boolean(data[person.image]);
      const nameLabel=el("label","leadership-manager-label","الاسم");
      const nameInput=document.createElement("input");
      nameInput.type="text";nameInput.maxLength=160;nameInput.required=false;
      nameInput.value=data[person.name]||"";nameInput.dataset.nameKey=person.name;
      nameLabel.append(nameInput);
      const photoLabel=el("label","leadership-manager-label","الصورة الشخصية");
      const file=document.createElement("input");
      file.type="file";file.accept="image/jpeg,image/png,image/webp";
      photoLabel.append(file);
      const state=el("small","leadership-manager-state",data[person.image]?"الصورة الحالية محفوظة":"لم تُرفع صورة بعد");
      file.addEventListener("change",async()=>{
        const selected=file.files?.[0];if(!selected)return;
        if(selected.size>5*1024*1024||!["image/jpeg","image/png","image/webp"].includes(selected.type)){
          file.value="";state.textContent="اختر JPG أو PNG أو WEBP حتى 5 ميجابايت.";return;
        }
        const ext=selected.type==="image/jpeg"?"jpg":selected.type.split("/")[1];
        const path="leaders/"+person.image+"/"+crypto.randomUUID()+"."+ext;
        file.disabled=true;state.textContent="جارٍ رفع الصورة…";
        const uploaded=await client.storage.from("school-branding").upload(path,selected,{cacheControl:"3600",contentType:selected.type,upsert:false});
        file.disabled=false;
        if(uploaded.error){state.textContent="فشل رفع الصورة: "+uploaded.error.message;return;}
        const publicUrl=client.storage.from("school-branding").getPublicUrl(path).data.publicUrl;
        payload[person.image]=publicUrl;preview.src=publicUrl;preview.hidden=false;placeholder.hidden=true;
        state.textContent="تم رفع الصورة — اضغط حفظ التغييرات.";
        file.value="";
      });
      card.append(preview,placeholder,nameLabel,photoLabel,state);
      form.append(card);
    });
    const footer=el("div","leadership-manager-actions");
    const save=el("button","primary-btn","حفظ أسماء وصور القيادات");
    save.type="submit";
    footer.append(save);
    form.append(footer,leadershipStatus);
    form.addEventListener("submit",async event=>{
      event.preventDefault();save.disabled=true;
      positions.forEach(person=>{payload[person.name]=form.querySelector('[data-name-key="'+person.name+'"]').value.trim();});
      const {error:updateError}=await client.from("school_settings").update(payload).eq("id",true);
      save.disabled=false;
      if(updateError){leadershipStatus.textContent="تعذر حفظ بيانات القيادات: "+updateError.message;leadershipStatus.style.color="#a33";return;}
      leadershipStatus.textContent="تم حفظ أسماء وصور القيادات. افتح صفحة القيادات المدرسية لمعاينة التحديث.";
      leadershipStatus.style.color="#28734f";
    });
    panel.append(form);
    modulePanel.insertBefore(panel,moduleForm);
  }

  async function attendanceRequest(payload) {
    const {data,error}=await client.functions.invoke("manage-school-attendance",{body:payload});
    if(error)throw new Error(data?.error||error.message||"تعذر الاتصال بخدمة الحضور.");
    if(data?.error)throw new Error(data.error);
    return data||{};
  }

  async function loadAttendanceManager() {
    moduleForm.classList.add("attendance-manager-form");
    moduleForm.hidden=false;
    moduleForm.replaceChildren();
    moduleList.replaceChildren(el("div","empty-state","اختر الفصل والتاريخ ثم اضغط تحميل الكشف."));
    const title=el("h3","form-subtitle","كشف الحضور اليومي");
    const intro=el("p","attendance-intro","التسجيل مفتوح استثنائيًا حتى الاثنين 28 ديسمبر 2026، الساعة 2:00 ظهرًا بتوقيت القاهرة. بعد ذلك تعود المواعيد المعتادة من 7:15 إلى 8:30 صباحًا.");
    const controls=el("div","attendance-controls");
    const gradeWrap=el("label","attendance-field","الصف الدراسي");
    const gradeSelect=document.createElement("select");gradeSelect.required=true;
    const classWrap=el("label","attendance-field","الفصل");
    const classSelect=document.createElement("select");classSelect.required=true;
    const dateWrap=el("label","attendance-field","تاريخ الكشف");
    const dateInput=document.createElement("input");dateInput.type="date";dateInput.required=true;
    dateInput.value=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    gradeWrap.append(gradeSelect);classWrap.append(classSelect);dateWrap.append(dateInput);
    controls.append(gradeWrap,classWrap,dateWrap);
    const loadButton=el("button","primary-btn","تحميل كشف الفصل");loadButton.type="button";
    const actions=el("div","form-actions");actions.append(loadButton);
    const status=el("div","status attendance-status");status.setAttribute("role","status");
    const rosterBox=el("div","attendance-roster");
    moduleForm.append(title,intro,controls,actions,status,rosterBox);
    let availableClasses=[];
    try{
      const result=await attendanceRequest({action:"classes"});
      availableClasses=Array.isArray(result.classes)?result.classes:[];
    }catch(error){status.textContent=error.message;return;}
    const grades=[...new Set(availableClasses.map(item=>item.grade))];
    gradeSelect.replaceChildren(new Option("اختر الصف الدراسي",""));
    grades.forEach(grade=>gradeSelect.add(new Option(grade,grade)));
    const updateClassOptions=()=>{
      const selectedGrade=gradeSelect.value;
      classSelect.replaceChildren(new Option("اختر الفصل",""));
      availableClasses.filter(item=>item.grade===selectedGrade).forEach(item=>classSelect.add(new Option(item.class_name,item.class_name)));
    };
    gradeSelect.addEventListener("change",()=>{updateClassOptions();rosterBox.replaceChildren();});
    if(grades.length){gradeSelect.value=grades[0];updateClassOptions();}
    else status.textContent="لا توجد فصول في كشف الطلاب المستقل أو لا توجد فصول مسموح بها لحسابك. اطلب من المسؤول الرئيسي مراجعة الصلاحيات.";
    const renderRoster=async()=>{
      const grade=gradeSelect.value,className=classSelect.value,date=dateInput.value;
      if(!grade||!className||!date){status.textContent="اختر الصف والفصل والتاريخ أولًا.";return;}
      loadButton.disabled=true;status.textContent="جارٍ تحميل كشف الطلاب وسجلات اليوم…";rosterBox.replaceChildren();
      try{
        const [rosterResult,recordsResult]=await Promise.all([
          attendanceRequest({action:"roster",grade,class_name:className}),
          attendanceRequest({action:"records",grade,class_name:className,attendance_date:date})
        ]);
        const students=Array.isArray(rosterResult.students)?rosterResult.students:[];
        const records=Array.isArray(recordsResult.records)?recordsResult.records:[];
        if(!students.length){status.textContent="لا توجد أسماء مسجلة في كشف هذا الفصل حتى الآن.";return;}
        const recordMap=new Map(records.map(item=>[item.student_id,item]));
        const reviewReason=records.find(item=>item.review_reason)?.review_reason||"";
        const approved=records.some(item=>item.approval_status==="approved");
        const pending=records.filter(item=>item.approval_status==="pending");
        const rejected=records.filter(item=>item.approval_status==="rejected");
        const locked=approved||pending.length>0;
        const summary=el("div","attendance-summary attendance-summary-color");
        const approvedCount=records.filter(item=>item.approval_status==="approved").length;
        const summaryItems=[["عدد الطلاب",students.length,"total"],["تم تسجيلهم",records.length,"recorded"],["بانتظار الاعتماد",pending.length,"pending"],["تم اعتمادهم",approvedCount,"approved"]];
        summaryItems.forEach(([label,value,tone])=>{const card=el("div","attendance-stat attendance-stat-"+tone);card.append(el("small","",label),el("strong","",String(value)));summary.append(card);});
        rosterBox.append(summary);
        const rosterTools=el("div","attendance-roster-tools");
        const searchStudents=document.createElement("input");searchStudents.type="search";searchStudents.className="attendance-student-search";
        searchStudents.placeholder="ابحث باسم الطالب داخل الفصل…";searchStudents.setAttribute("aria-label","البحث عن طالب في الكشف");
        rosterTools.append(searchStudents);rosterBox.append(rosterTools);
        const list=el("div","attendance-student-list"),statusOptions=[["present","حاضر"],["late","متأخر"],["absent","غائب"],["excused","غياب بعذر"]];
        const controlsByStudent=new Map();const completion=el("div","attendance-completion","ملخص تسجيل الفصل");completion.setAttribute("aria-live","polite");rosterBox.append(completion);
        students.forEach(student=>{
          const existing=recordMap.get(student.id),row=el("article","attendance-student-row"),identity=el("div","attendance-student-identity");
          identity.append(el("b","",student.display_name||"طالب بدون اسم"),el("small","","الترتيب في الكشف: "+(student.roster_order||"—")));
          const state=document.createElement("select");state.className="attendance-status-select";state.required=true;
          state.add(new Option("— اختر الحالة —",""));
          statusOptions.forEach(([value,label])=>state.add(new Option(label,value)));
          state.value=existing?.status||"";
          const paintState=()=>{state.dataset.state=state.value||"unset";row.dataset.attendanceState=state.value||"unset";updateCompletion();};paintState();state.addEventListener("change",paintState);
          const notes=document.createElement("input");notes.className="attendance-notes-input";notes.type="text";notes.maxLength=500;notes.placeholder="ملاحظة اختيارية";notes.value=existing?.notes||"";
          state.disabled=locked;notes.disabled=locked;row.append(identity,state,notes);list.append(row);controlsByStudent.set(student.id,{state,notes});row.dataset.studentName=(student.display_name||"").toLocaleLowerCase("ar");
        });
        rosterBox.append(list);
        if(!locked){
          const bulkBar=el("div","attendance-bulk-actions");
          const setAll=(value)=>{
            controlsByStudent.forEach(fields=>{
              fields.state.value=value;
              fields.state.dispatchEvent(new Event("change",{bubbles:true}));
            });
            status.textContent=value==="absent"?"تم تحديد جميع الطلاب غائبين. راجع الحالات قبل الحفظ.":"تم تحديد جميع الطلاب حاضرين. راجع الحالات قبل الحفظ.";
          };
          const allPresent=el("button","secondary-btn","تحديد الكل حاضر");
          allPresent.type="button";
          allPresent.addEventListener("click",()=>setAll("present"));
          const allAbsent=el("button","secondary-btn","تحديد الكل غائب");
          allAbsent.type="button";
          allAbsent.addEventListener("click",()=>setAll("absent"));
          bulkBar.append(allPresent,allAbsent);
          rosterTools.append(bulkBar);
        }
        function updateCompletion(){
          const values=[...controlsByStudent.values()].map(fields=>fields.state.value);
          const count=value=>values.filter(item=>item===value).length;
          const selected=values.filter(Boolean).length;
          completion.replaceChildren();
          const title=el("strong","","تم تحديد "+selected+" من "+students.length+" طالبًا");
          const details=el("div","attendance-completion-counts");
          [["حاضر",count("present")],["غائب",count("absent")],["متأخر",count("late")],["بعذر",count("excused")]].forEach(([label,value])=>details.append(el("span","",label+": "+value)));
          completion.append(title,details);
          completion.dataset.complete=selected===students.length?"yes":"no";
        }
        updateCompletion();
        const filters=el("div","attendance-filter-bar");
        const filterButtons=[["all","الكل"],["unset","غير محدد"],["absent","الغائبون"],["late","المتأخرون"]];
        let activeFilter="all";
        filterButtons.forEach(([key,label])=>{const button=el("button","attendance-filter-btn",label);button.type="button";button.dataset.active=key==="all"?"true":"false";button.addEventListener("click",()=>{activeFilter=key;filters.querySelectorAll("button").forEach(item=>item.dataset.active=item===button?"true":"false");applyRosterFilters();});filters.append(button);});
        function applyRosterFilters(){const query=searchStudents.value.trim().toLocaleLowerCase("ar");list.querySelectorAll(".attendance-student-row").forEach(row=>{const matchesName=!query||row.dataset.studentName.includes(query);const matchesStatus=activeFilter==="all"||(activeFilter==="unset"?!row.dataset.attendanceState||row.dataset.attendanceState==="unset":row.dataset.attendanceState===activeFilter);row.hidden=!(matchesName&&matchesStatus);});}
        rosterTools.append(filters);
        searchStudents.addEventListener("input",applyRosterFilters);
        const footer=el("div","attendance-submit-row");
        if(locked)footer.append(el("p","attendance-locked-note",approved?"هذا الكشف معتمد بالفعل ولا يمكن تعديله من شاشة التسجيل.":"تم إرسال الكشف إلى المدير وينتظر الاعتماد؛ تم قفل التعديل عليه."));
        else{
          const save=el("button","primary-btn","حفظ الكشف وإرساله للاعتماد");save.type="button";
          save.addEventListener("click",async()=>{
            const missing=students.filter(student=>!controlsByStudent.get(student.id).state.value);if(missing.length){status.textContent="لا يمكن إرسال الكشف: توجد "+missing.length+" حالات غير محددة. أكمل جميع الطلاب أولًا.";controlsByStudent.get(missing[0].id).state.focus();return;}const entries=students.map(student=>{const fields=controlsByStudent.get(student.id);return {student_id:student.id,status:fields.state.value,notes:fields.notes.value.trim()};});
            save.disabled=true;
            try{const result=await attendanceRequest({action:"save_batch",grade,class_name:className,attendance_date:date,entries});status.textContent=result.message||"تم إرسال الكشف للاعتماد.";await renderRoster();}
            catch(error){status.textContent=error.message;save.disabled=false;}
          });
          footer.append(save);
        }
        if(canApproveAttendance&&pending.length){
          const approve=el("button","secondary-btn","اعتماد الكشف وإظهاره لولي الأمر");approve.type="button";
          approve.addEventListener("click",async()=>{
            if(!confirm("هل راجعت الكشف وتريد اعتماده وإظهاره للطلاب وأولياء الأمور؟"))return;
            approve.disabled=true;
            try{const result=await attendanceRequest({action:"approve_batch",grade,class_name:className,attendance_date:date});status.textContent=result.message||"تم اعتماد الكشف.";await renderRoster();}
            catch(error){status.textContent=error.message;approve.disabled=false;}
          });
          footer.append(approve);
          const returnBtn=el("button","delete-btn","إعادة الكشف للتصحيح");returnBtn.type="button";
          returnBtn.addEventListener("click",async()=>{
            const reason=prompt("اكتب سبب إعادة الكشف لمسؤول الغياب:");
            if(reason===null||reason.trim().length<5)return alert("يجب كتابة سبب واضح لا يقل عن 5 أحرف.");
            returnBtn.disabled=true;
            try{const result=await attendanceRequest({action:"return_batch",grade,class_name:className,attendance_date:date,reason:reason.trim()});status.textContent=result.message||"تمت إعادة الكشف للتصحيح.";await renderRoster();}
            catch(error){status.textContent=error.message;returnBtn.disabled=false;}
          });
          footer.append(returnBtn);
        }
        if(rejected.length)footer.append(el("p","attendance-locked-note","أعاد المدير الكشف للتصحيح: "+(reviewReason||"راجع ملاحظات الإدارة")+". يمكنك تعديل الحالات ثم إعادة الإرسال."));
        rosterBox.append(footer);
        status.textContent=approved?"تم تحميل الكشف المعتمد.":pending.length?"تم تحميل كشف محفوظ بانتظار اعتماد الإدارة.":records.length?"تم تحميل السجلات الحالية. يمكنك تعديل الحالات ثم إعادة الحفظ.":"تم تحميل كشف الفصل. اختر حالة كل طالب بنفسك قبل إرسال الكشف.";
      }catch(error){status.textContent=error.message;}
      finally{loadButton.disabled=false;}
    };
    loadButton.addEventListener("click",renderRoster);
    classSelect.addEventListener("change",()=>rosterBox.replaceChildren());
    dateInput.addEventListener("change",()=>rosterBox.replaceChildren());
  }

  async function loadModule(view) {
    if (!client || !currentUser) return;
    if (view === "serviceRequests" && !isMainAdmin) {
      moduleMessage("طلبات الخدمات متاحة للمدير الأساسي فقط.",true);
      return;
    }
    const staffModulePermissions = {teachers:"teachers",messages:"messages",content:"content",timetable:"timetable",events:"events",library:"library",notifications:"notifications",attendance:"attendance"};
    if (isSchoolStaff && staffModulePermissions[view] && !staffPermissions().includes(staffModulePermissions[view])) {
      moduleMessage("هذا القسم غير متاح لصلاحيات حسابك.",true);
      return;
    }
    if (isSchoolStaff && !["content","timetable","events","library","notifications","teachers","messages","attendance"].includes(view) && !["stats","news","gallery"].includes(view)) return;
    modulePanel.hidden = false;
    $("welcomeCard").hidden = true;
    $("statsGrid").hidden = true;
    $("comingGrid").hidden = true;
    $("newsPanel").hidden = true;
    $("galleryPanel").hidden = true;
    $("moduleHeading").textContent = moduleDefs[view]?.title || ({users:"حسابات المستخدمين",messages:"الشكاوى والمقترحات",settings:"إعدادات المدرسة",sections:"التحكم في ظهور الأقسام",resultFiles:"استيراد كشف الدرجات",forum:"إدارة المنتدى الطلابي",stats:"غرفة الإحصائيات"}[view] || "إدارة القسم");
    $("moduleEyebrow").textContent = "إدارة البوابة المدرسية";
    moduleList.replaceChildren(el("div","empty-state","جارٍ تحميل البيانات…"));
    moduleForm.replaceChildren();
    moduleForm.classList.remove("attendance-manager-form");
    moduleForm.dataset.editId = "";
    moduleForm.dataset.oldStoragePath = "";
    moduleForm.hidden = true;
    moduleStatus.textContent = "";
    const oldLeadershipPanel=$("leadershipManagerPanel");
    if(oldLeadershipPanel)oldLeadershipPanel.remove();
    const unionShortcut = $("unionMediaAdminShortcut");
    if (unionShortcut) unionShortcut.hidden = view !== "union";
    if(view==="teachers") await loadLeadershipManager();
    if (view === "stats") return loadStatsModule();
    if (view === "forum") return loadForumModule();
    if (view === "sections") return loadSectionsModule();
    if (view === "resultFiles") return loadResultFilesModule();
    if (view === "studentIdentity") return loadStudentIdentityModule();
    if (view === "users") return loadUsersModule();
    if (view === "messages") return loadMessagesModule();
    if (view === "settings") return loadSettingsModule();
    if (view === "serviceRequests") return loadServiceRequestsModule();
    if (view === "attendance") return loadAttendanceManager();
    const def = moduleDefs[view];
    if (!def) return;
    let users = [];
    if (["results","attendance"].includes(view)) {
      const profiles = await client.from("user_profiles").select("id,display_name,seat_number").eq("role","student").eq("status","approved").order("display_name");
      if (profiles.error) return moduleMessage("تعذر تحميل قائمة الطلاب المعتمدين.",true);
      users = profiles.data || [];
    }
    moduleForm.append(el("h3","form-subtitle",view==="teachers"?"إضافة معلم إلى دليل هيئة التدريس":"إضافة " + def.title));
    def.fields.forEach(field => moduleForm.append(makeModuleField(field,users)));
    const actions = el("div","form-actions");
    const save = el("button","primary-btn","حفظ البيانات");
    save.type = "submit";
    const reset = el("button","secondary-btn","مسح الحقول");
    reset.type = "reset";
    actions.append(save,reset);
    moduleForm.append(actions,moduleStatus);
    moduleForm.hidden = false;
    moduleForm.onsubmit = async event => {
      event.preventDefault();
      save.disabled = true;
      const payload = {};
      for (const field of def.fields) {
        const input = moduleForm.elements.namedItem(field.name);
        if (!input || field.type === "file") continue;
        if (field.type === "checkbox") payload[field.name] = input.checked;
        else if (field.type === "number") payload[field.name] = input.value === "" ? null : Number(input.value);
        else if (field.name === "details") {
          try { payload[field.name] = JSON.parse(input.value || "{}"); }
          catch { save.disabled=false; return moduleMessage("صيغة تفاصيل الدرجات غير صحيحة. استخدم JSON صالحًا.",true); }
        } else if (field.name === "options") {
          payload.options = input.value.split("\\n").map(value=>value.trim()).filter(Boolean);
        } else if (input.value !== "") payload[field.name] = input.value;
      }
      if (view === "questions") {
        if (!Array.isArray(payload.options) || payload.options.length < 2 || payload.options.length > 8) { save.disabled=false; return moduleMessage("أدخل من اختيارين إلى 8 اختيارات، كل اختيار في سطر مستقل.",true); }
        if (!payload.options.includes(payload.answer)) { save.disabled=false; return moduleMessage("الإجابة الصحيحة يجب أن تطابق أحد الاختيارات حرفيًا.",true); }
      }
      if (payload.starts_at && def.table === "school_events") payload.starts_at = new Date(payload.starts_at).toISOString();
      if (payload.ends_at && def.table === "school_events") payload.ends_at = new Date(payload.ends_at).toISOString();
      if (payload.due_at && def.table === "school_homework") payload.due_at = new Date(payload.due_at).toISOString();
      let uploadedPath = "";
      const fileInput = moduleForm.elements.namedItem("resource_file");
      if (view === "library" && fileInput?.files?.[0]) {
        const file = fileInput.files[0];
        if (file.size > 30*1024*1024 || !["application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(file.type)) {
          save.disabled=false; return moduleMessage("الملف يجب أن يكون PDF أو Word وألا يتجاوز 30 ميجابايت.",true);
        }
        uploadedPath = "library/" + crypto.randomUUID() + "-" + file.name.replace(/[^\p{L}\p{N}._-]/gu,"_");
        const up = await client.storage.from("school-library").upload(uploadedPath,file,{contentType:file.type,upsert:false});
        if (up.error) { save.disabled=false; return moduleMessage("تعذر رفع الملف: "+up.error.message,true); }
        payload.storage_path = uploadedPath;
        if (!payload.resource_type || payload.resource_type === "link") payload.resource_type = file.type === "application/pdf" ? "pdf" : "document";
      }
      const editId = moduleForm.dataset.editId;
      const imageInput = moduleForm.elements.namedItem("image_file");
      if (imageInput?.files?.[0] && !["teachers","union","archive","honors"].includes(view)) { save.disabled=false; return moduleMessage("رفع الصور غير متاح في هذا القسم.",true); }
      if (["teachers","union","archive","honors"].includes(view) && imageInput?.files?.[0]) {
        const file=imageInput.files[0];
        if(!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size>5*1024*1024){save.disabled=false;return moduleMessage("اختر صورة JPG أو PNG أو WEBP لا تتجاوز 5 ميجابايت.",true);}
        const ext={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[file.type];
        const path=(view==="archive"?"archive/":view==="honors"?"honors/":"people/"+view+"/")+crypto.randomUUID()+"."+ext;
        moduleMessage("جارٍ رفع الصورة إلى مساحة المدرسة…");
        const up=await client.storage.from("school-branding").upload(path,file,{contentType:file.type,cacheControl:"3600",upsert:false});
        if(up.error){save.disabled=false;return moduleMessage("فشل رفع الصورة. "+up.error.message,true);}
        payload.image_url=client.storage.from("school-branding").getPublicUrl(path).data.publicUrl;
        moduleMessage("تم رفع الصورة، جارٍ حفظ بيانات السجل…");
      }
      if (view === "attendance" && !editId) payload.created_by = currentUser.id;
      if (editId && def.table === "school_content") payload.updated_at = new Date().toISOString();
      const oldStoragePath = moduleForm.dataset.oldStoragePath || "";
      const query = client.from(def.table);
      const {error} = editId ? await query.update(payload).eq("id",editId) : await query.insert(payload);
      save.disabled=false;
      if (error) {
        if (uploadedPath) await client.storage.from("school-library").remove([uploadedPath]);
        return moduleMessage("تعذر الحفظ: " + error.message,true);
      }
      moduleForm.reset();
      moduleForm.dataset.editId = "";
      moduleForm.dataset.oldStoragePath = "";
      if (oldStoragePath && uploadedPath) await client.storage.from("school-library").remove([oldStoragePath]);
      save.textContent = "حفظ البيانات";
      moduleMessage(editId ? "تم تحديث السجل بنجاح." : "تم الحفظ بنجاح.");
      if (view === "notifications" && payload.is_published && !editId) await sendPublicPush({title:payload.title || "إشعار جديد من مدرسة الحسينية",body:payload.body || "تم نشر إشعار جديد على موقع المدرسة.",url:"news.html"});
      await loadGenericModule(view);
    };
    await loadGenericModule(view);
  }
  async function loadGenericModule(view) {
    const def = moduleDefs[view];
    let attendanceStudents = new Map();
    if (view === "attendance") {
      const {data:profiles,error:profilesError} = await client.from("user_profiles").select("id,display_name,seat_number").eq("role","student").eq("status","approved");
      if (profilesError) { moduleList.replaceChildren(el("div","empty-state","تعذر تحميل أسماء الطلاب لعرض سجل الحضور.")); return; }
      attendanceStudents = new Map((profiles || []).map(profile => [profile.id,profile]));
    }
    const sortColumn = view === "attendance" ? "attendance_date" : (def.table === "school_content" ? "updated_at" : (["school_teachers"].includes(def.table) ? "sort_order" : "created_at"));
    const {data,error} = await client.from(def.table).select(def.columns).order(sortColumn,{ascending:def.table==="school_teachers"}).limit(100);
    if (error) { moduleList.replaceChildren(el("div","empty-state","تعذر تحميل البيانات: "+error.message)); return; }
    $("moduleCount").textContent = data.length + " سجل";
    moduleList.replaceChildren();
    if (!data.length) moduleList.append(el("div","empty-state","لا توجد بيانات مسجلة في هذا القسم حتى الآن."));
    data.forEach(item => {
      const card = el("article",view === "union" ? "module-card union-admin-card" : "module-card");
      if (view === "attendance") {
        const student = attendanceStudents.get(item.student_id);
        const statusLabels = {present:"حاضر",absent:"غائب",late:"متأخر",excused:"غياب بعذر"};
        card.append(el("h3","",student?.display_name || "طالب غير متاح"));
        card.append(el("p","", "رقم الجلوس: " + (student?.seat_number || "—")));
        card.append(el("small","module-meta","التاريخ: " + item.attendance_date + " • الحالة: " + (statusLabels[item.status] || item.status)));
        if (item.notes) card.append(el("p","", "ملاحظات: " + item.notes));
      } else if (view === "union") {
        if (item.image_url) {
          const photo = el("img","union-admin-photo");
          photo.src = item.image_url;
          photo.alt = "صورة " + (item.member_name || "عضو الاتحاد");
          photo.loading = "lazy";
          card.append(photo);
        } else {
          card.append(el("div","union-admin-avatar","🎓"));
        }
        card.append(el("h3","",item.member_name || "عضو الاتحاد"));
        if (item.role_title) card.append(el("p","union-admin-role",item.role_title));
        card.append(el("span","union-admin-committee",item.committee || "لجنة غير محددة"));
        if (item.description) card.append(el("p","union-admin-description",item.description));
        card.append(el("small","module-meta","العام الدراسي: " + (item.academic_year || "غير محدد")));
        card.append(el("small",item.is_published ? "union-status published" : "union-status draft",item.is_published ? "منشور للزوار" : "مسودة — غير ظاهر للزوار"));
      } else {
        const heading = el("h3","",item.title || item.display_name || item.member_name || item.student_name || item.subject || item.committee || item.slug || item.grade || "سجل");
        const body = el("p","",item.description || item.bio || item.body || item.teacher_name || item.class_name || item.role_title || item.academic_year || "");
        const meta = el("small","module-meta",item.is_published ? "منشور" : "مسودة");
        card.append(heading,body,meta);
      }
      if (["teachers","archive","honors"].includes(view) && item.image_url) {
        const photo=el("img","people-admin-photo");photo.src=item.image_url;photo.alt=item.display_name||item.member_name||item.student_name||item.title||"صورة العضو";photo.loading="lazy";card.prepend(photo);
      }
      if (view === "results") {
        const student = el("small","module-meta","رقم الجلوس: "+(item.seat_number || "—")+" • المجموع: "+(item.total ?? "—")+"/"+(item.max_total ?? "—"));
        card.append(student);
      }
      if (view === "timetable") card.append(el("small","module-meta","اليوم: "+["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"][item.weekday]+" • الحصة "+item.period_number));
      if (view === "events" && item.starts_at) card.append(el("small","module-meta",new Date(item.starts_at).toLocaleString("ar-EG")));
      if (view === "questions") card.append(el("small","module-meta","الصعوبة: "+({easy:"سهل",medium:"متوسط",hard:"صعب"}[item.difficulty]||"متوسط")+" • "+(item.options?.length||0)+" اختيارات"));
      if (view === "library") {
        const url = item.storage_path ? client.storage.from("school-library").getPublicUrl(item.storage_path).data.publicUrl : item.resource_url;
        if (url) {
          const link = el("a","module-open","فتح المورد");
          link.href = url; link.target="_blank"; link.rel="noopener noreferrer"; card.append(link);
        }
      }
      const edit = el("button","secondary-btn","تعديل");
      edit.type="button";
      edit.addEventListener("click",()=>{
        moduleForm.hidden=false;
        moduleForm.dataset.editId=item.id;
        moduleForm.dataset.oldStoragePath=item.storage_path||"";
        moduleForm.querySelector(".primary-btn").textContent="حفظ التعديلات";
        def.fields.forEach(field=>{
          const input=moduleForm.elements.namedItem(field.name);
          if(!input)return;
          if(field.type==="checkbox")input.checked=Boolean(item[field.name]);
          else if(field.type==="file")input.value="";
          else if(field.name==="details")input.value=JSON.stringify(item.details||{},null,2);
          else if(field.name==="options")input.value=Array.isArray(item.options)?item.options.join("\\n"):"";
          else if(field.type==="datetime-local"&&item[field.name])input.value=new Date(item[field.name]).toISOString().slice(0,16);
          else input.value=item[field.name]??"";
        });
        moduleForm.scrollIntoView({behavior:"smooth",block:"center"});
      });
      card.append(edit);
      const remove = el("button","delete-btn","حذف");
      remove.type="button";
      remove.addEventListener("click",async()=>{
        if(!confirm("هل تريد حذف هذا السجل؟"))return;
        const {error:delError}=await client.from(def.table).delete().eq("id",item.id);
        if(delError)return alert("تعذر الحذف: "+delError.message);
        if(view==="library" && item.storage_path) await client.storage.from("school-library").remove([item.storage_path]);
        await loadGenericModule(view);
      });
      card.append(remove);
      moduleList.append(card);
    });
  }

  async function loadStudentIdentityModule() {
    if (!isMainAdmin) {
      moduleList.replaceChildren(el("div","empty-state","ربط هويات الطلاب متاح للمدير الرئيسي فقط."));
      return;
    }
    moduleForm.hidden = true;
    moduleList.replaceChildren(el("div","empty-state","جارٍ تحميل طلبات ربط الهوية…"));
    const {data:requests,error}=await client.rpc("admin_list_student_identity_requests");
    if(error){
      moduleList.replaceChildren(el("div","empty-state","تعذر تحميل طلبات ربط الهوية: "+error.message));
      return;
    }
    const items=requests||[];
    $("moduleCount").textContent=items.length+" طلب معلق";
    moduleList.replaceChildren();
    if(!items.length){
      moduleList.append(el("div","empty-state","لا توجد طلبات ربط هوية معلقة حاليًا."));
      return;
    }
    for(const request of items){
      const card=el("article","module-card identity-request-card");
      card.append(el("h3","",request.requested_name||"طلب ربط هوية"));
      card.append(el("p","module-meta","الصف: "+request.grade+" • الفصل: "+request.class_name));
      card.append(el("small","module-meta","تاريخ الطلب: "+new Date(request.created_at).toLocaleString("ar-EG")));
      card.append(el("p","identity-review-warning","يجب مطابقة الاسم والفصل مع كشف المدرسة الأصلي يدويًا. لن يتم الربط تلقائيًا."));
      const searchRow=el("div","identity-search-row");
      const searchInput=el("input","identity-search-input");
      searchInput.type="search";
      searchInput.value=request.requested_name||"";
      searchInput.maxLength=200;
      searchInput.placeholder="ابحث في كشف الفصل";
      const searchButton=el("button","secondary-btn","بحث");
      searchButton.type="button";
      searchRow.append(searchInput,searchButton);
      card.append(searchRow);
      const select=el("select","identity-candidate-select");
      select.setAttribute("aria-label","اختر سجل الطالب المطابق");
      const placeholder=document.createElement("option");
      placeholder.value="";
      placeholder.textContent="اختر سجل الطالب بعد المراجعة";
      select.append(placeholder);
      card.append(select);
      const feedback=el("p","module-meta","اختر الاسم المطابق تمامًا من القائمة.");
      card.append(feedback);
      const actions=el("div","form-actions");
      const approve=el("button","primary-btn","اعتماد الربط");
      approve.type="button";
      const reject=el("button","secondary-btn","رفض الطلب");
      reject.type="button";
      actions.append(approve,reject);
      card.append(actions);
      moduleList.append(card);

      const searchCandidates=async()=>{
        searchButton.disabled=true;
        feedback.textContent="جارٍ البحث في كشف الفصل…";
        select.replaceChildren();
        const emptyOption=document.createElement("option");
        emptyOption.value="";
        emptyOption.textContent="اختر سجل الطالب بعد المراجعة";
        select.append(emptyOption);
        const {data:candidates,error:searchError}=await client.rpc("admin_search_student_roster",{
          p_query:searchInput.value.trim(),
          p_grade:request.grade,
          p_class_name:request.class_name
        });
        searchButton.disabled=false;
        if(searchError){feedback.textContent="تعذر البحث: "+searchError.message;return;}
        if(!candidates?.length){feedback.textContent="لم تظهر نتائج. جرّب البحث بجزء من الاسم وتحقق من الصف والفصل.";return;}
        candidates.forEach(candidate=>{
          const option=document.createElement("option");
          option.value=candidate.school_student_id;
          option.textContent=candidate.student_name+" • "+candidate.grade+" • "+candidate.class_name+" • "+(candidate.identity_status==="confirmed"?"هوية معتمدة":"غير مرتبط");
          select.append(option);
        });
        feedback.textContent="ظهرت "+candidates.length+" نتيجة. لا تعتمد إلا بعد المطابقة مع كشف المدرسة الأصلي.";
      };
      searchButton.addEventListener("click",searchCandidates);
      await searchCandidates();
      approve.addEventListener("click",async()=>{
        if(!select.value)return alert("اختر سجل الطالب الصحيح أولًا.");
        if(!confirm("هل تحققت من الاسم والصف والفصل بمراجعة كشف المدرسة الأصلي؟ سيتم ربط الحساب بالسجل المختار."))return;
        approve.disabled=true;
        const {data,error:reviewError}=await client.rpc("admin_review_student_identity_request",{
          p_request_id:request.request_id,
          p_school_student_id:select.value,
          p_approve:true,
          p_reason:null
        });
        approve.disabled=false;
        if(reviewError||data?.success!==true){alert("تعذر اعتماد الربط: "+(reviewError?.message||"خطأ غير معروف"));return;}
        await loadStudentIdentityModule();
      });
      reject.addEventListener("click",async()=>{
        const reason=prompt("اكتب سبب رفض طلب ربط الهوية (5 أحرف على الأقل):");
        if(!reason||reason.trim().length<5)return;
        reject.disabled=true;
        const {data,error:reviewError}=await client.rpc("admin_review_student_identity_request",{
          p_request_id:request.request_id,
          p_school_student_id:null,
          p_approve:false,
          p_reason:reason.trim()
        });
        reject.disabled=false;
        if(reviewError||data?.success!==true){alert("تعذر رفض الطلب: "+(reviewError?.message||"خطأ غير معروف"));return;}
        await loadStudentIdentityModule();
      });
    }
  }

  async function loadUsersModule() {
    if (!isMainAdmin) {
      moduleList.replaceChildren(el("div","empty-state","إدارة حسابات المستخدمين متاحة للمدير الرئيسي فقط."));
      return;
    }
    const {data:response,error}=await client.functions.invoke("manage-school-users",{body:{action:"list"}});
    if(error||response?.error){
      moduleList.replaceChildren(el("div","empty-state","تعذر تحميل الحسابات: "+(response?.error||error?.message||"خطأ غير معروف")));
      return;
    }
    const users=Array.isArray(response?.users)?response.users:[];
    const profiles=users.map(item=>item.profile).filter(Boolean);
    const counts={
      all:users.length,
      pending:profiles.filter(p=>p.status==="pending").length,
      approved:profiles.filter(p=>p.status==="approved").length,
      suspended:users.filter(u=>u.banned_until&&new Date(u.banned_until)>new Date()).length
    };
    $("moduleCount").textContent=users.length+" حساب";
    moduleList.replaceChildren();

    const toolbar=el("section","users-manager-toolbar");
    const summary=el("div","users-manager-summary");
    [
      ["إجمالي الحسابات",counts.all,""],
      ["قيد المراجعة",counts.pending,"is-warning"],
      ["معتمدة",counts.approved,"is-success"],
      ["موقوفة",counts.suspended,"is-danger"]
    ].forEach(([label,value,kind])=>{
      const stat=el("div","users-manager-stat "+kind);
      stat.append(el("strong","",Number(value).toLocaleString("ar-EG")),el("span","",label));
      summary.append(stat);
    });
    const filters=el("div","users-manager-filters");
    const search=document.createElement("input");
    search.type="search";search.maxLength=120;search.placeholder="ابحث بالاسم أو البريد أو الهاتف أو رقم الجلوس";
    search.setAttribute("aria-label","البحث في حسابات المستخدمين");
    const roleFilter=document.createElement("select");
    [["all","كل أنواع الحسابات"],["student","الطلاب"],["teacher","المعلمون"],["guardian","أولياء الأمور"]].forEach(([v,l])=>{
      const option=document.createElement("option");option.value=v;option.textContent=l;roleFilter.append(option);
    });
    const statusFilter=document.createElement("select");
    [["all","كل الحالات"],["pending","قيد المراجعة"],["approved","معتمد"],["rejected","مرفوض"],["suspended","موقوف"]].forEach(([v,l])=>{
      const option=document.createElement("option");option.value=v;option.textContent=l;statusFilter.append(option);
    });
    filters.append(search,roleFilter,statusFilter);
    const resultCount=el("small","module-meta","");
    const cards=el("div","users-manager-list");
    toolbar.append(summary,filters,resultCount,cards);
    moduleList.append(toolbar);

    const formatDate=value=>value?new Date(value).toLocaleString("ar-EG",{dateStyle:"medium",timeStyle:"short"}):"لم يسجل الدخول بعد";
    const roleNames={student:"طالب",guardian:"ولي أمر",teacher:"معلم"};
    const statusNames={pending:"قيد المراجعة",approved:"معتمد",rejected:"مرفوض"};
    const makeField=(label,value,type="text",max=160)=>{
      const wrap=el("label","users-manager-field");
      wrap.append(el("span","",label));
      const input=document.createElement("input");
      input.type=type;input.maxLength=max;input.value=value||"";
      wrap.append(input);
      return {wrap,input};
    };
    const invokeUserAction=async(action,userId,profile,extra={})=>{
      const {data,error:actionError}=await client.functions.invoke("manage-school-users",{body:{action,user_id:userId,...(profile?{profile}:{}),...extra}});
      if(actionError||data?.error){alert(data?.error||actionError?.message||"تعذر تنفيذ العملية.");return false;}
      alert(data?.message||"تم تنفيذ العملية بنجاح.");
      await loadUsersModule();
      return true;
    };

    const render=()=>{
      const query=search.value.trim().toLocaleLowerCase("ar");
      const role=roleFilter.value;
      const state=statusFilter.value;
      const filtered=users.filter(user=>{
        const p=user.profile||{};
        const suspended=!!(user.banned_until&&new Date(user.banned_until)>new Date());
        if(role!=="all"&&p.role!==role)return false;
        if(state==="suspended"&&!suspended)return false;
        if(state!=="all"&&state!=="suspended"&&p.status!==state)return false;
        const haystack=[p.display_name,p.username,user.email,p.phone,p.grade,p.class_name,p.seat_number,roleNames[p.role]]
          .filter(Boolean).join(" ").toLocaleLowerCase("ar");
        return !query||haystack.includes(query);
      });
      resultCount.textContent="عرض "+filtered.length.toLocaleString("ar-EG")+" من "+users.length.toLocaleString("ar-EG")+" حساب";
      cards.replaceChildren();
      if(!filtered.length){cards.append(el("div","empty-state","لا توجد حسابات تطابق البحث أو التصفية."));return;}
      filtered.forEach(user=>{
        const p=user.profile||{};
        const suspended=!!(user.banned_until&&new Date(user.banned_until)>new Date());
        const card=el("article","users-manager-card");
        const heading=el("div","users-manager-card-heading");
        const identity=el("div","users-manager-identity");
        identity.append(el("h3","",p.display_name||"ملف مستخدم غير مكتمل"));
        identity.append(el("p","",user.email||"لا يوجد بريد إلكتروني"));
        if(p.username)identity.append(el("small","module-meta","اسم المستخدم: "+p.username));
        const badges=el("div","users-manager-badges");
        badges.append(el("span","users-manager-badge",roleNames[p.role]||"حساب"));
        badges.append(el("span","users-manager-badge "+(suspended?"is-danger":p.status==="approved"?"is-success":"is-warning"),
          suspended?"موقوف":(statusNames[p.status]||"حالة غير محددة")));
        heading.append(identity,badges);
        const meta=el("div","users-manager-meta");
        meta.append(el("span","","الهاتف: "+(p.phone||"—")));
        meta.append(el("span","","رقم الجلوس: "+(p.seat_number||"—")));
        meta.append(el("span","","آخر دخول: "+formatDate(user.last_sign_in_at)));
        card.append(heading,meta);
        const actions=el("div","module-actions users-manager-actions");
        const detailsButton=el("button","secondary-btn","تفاصيل وتعديل");
        detailsButton.type="button";
        const details=el("section","users-manager-details");
        details.hidden=true;
        detailsButton.addEventListener("click",()=>{details.hidden=!details.hidden;detailsButton.textContent=details.hidden?"تفاصيل وتعديل":"إخفاء التفاصيل";});
        const detailGrid=el("div","users-manager-detail-grid");
        detailGrid.append(
          el("div","","البريد الإلكتروني: "+(user.email||"—")),
          el("div","","اسم المستخدم: "+(p.username||"غير محدد")),
          el("div","","تاريخ إنشاء الحساب: "+formatDate(user.created_at)),
          el("div","","تأكيد البريد: "+(user.email_confirmed_at?"تم التأكيد":"لم يتم التأكيد")),
          el("div","","آخر تسجيل دخول: "+formatDate(user.last_sign_in_at)),
          el("div","","الصف الدراسي: "+(p.grade||"—")),
          el("div","","الفصل: "+(p.class_name||"—"))
        );
        const editor=el("div","users-manager-editor");
        if(p.id){
          const name=makeField("الاسم بالكامل",p.display_name);
          const username=makeField("اسم المستخدم",p.username,"text",24);
          username.input.placeholder="مثال: abdelsalam";
          const phone=makeField("رقم الهاتف",p.phone,"tel",25);
          const grade=makeField("الصف الدراسي",p.grade);
          const className=makeField("الفصل",p.class_name, "text",80);
          const seat=makeField("رقم الجلوس",p.seat_number,"text",30);
          const roleSelect=document.createElement("select");
          [["student","طالب"],["teacher","معلم"],["guardian","ولي أمر"]].forEach(([v,l])=>{const o=document.createElement("option");o.value=v;o.textContent=l;roleSelect.append(o)});
          roleSelect.value=p.role;
          const statusSelect=document.createElement("select");
          [["pending","قيد المراجعة"],["approved","معتمد"],["rejected","مرفوض"]].forEach(([v,l])=>{const o=document.createElement("option");o.value=v;o.textContent=l;statusSelect.append(o)});
          statusSelect.value=p.status;
          const roleWrap=el("label","users-manager-field");
          roleWrap.append(el("span","","نوع الحساب"),roleSelect);
          const statusWrap=el("label","users-manager-field");
          statusWrap.append(el("span","","حالة الاعتماد"),statusSelect);
          const save=el("button","primary-btn compact","حفظ التعديلات");
          save.type="button";
          save.addEventListener("click",async()=>{
            const profile={display_name:name.input.value.trim(),username:username.input.value.trim().toLowerCase(),phone:phone.input.value.trim(),grade:grade.input.value.trim(),
              class_name:className.input.value.trim(),seat_number:seat.input.value.trim(),role:roleSelect.value,status:statusSelect.value};
            if(profile.display_name.length<4)return alert("اكتب الاسم بالكامل (4 أحرف على الأقل).");
            if(profile.username&&!/^[a-z0-9._-]{3,24}$/.test(profile.username))return alert("اسم المستخدم يجب أن يكون من 3 إلى 24 حرفًا إنجليزيًا أو رقمًا.");
            save.disabled=true;
            await invokeUserAction("update",user.id,profile);
            save.disabled=false;
          });
          const passwordPanel=el("section","users-manager-password-panel");
          passwordPanel.append(el("h4","","تغيير كلمة المرور"));
          passwordPanel.append(el("p","module-meta","عيّن كلمة مرور جديدة لهذا المستخدم. لن يتم عرض كلمة المرور الحالية."));
          const newPassword=makeField("كلمة المرور الجديدة","","password",128);
          newPassword.input.minLength=10;
          newPassword.input.autocomplete="new-password";
          const confirmNewPassword=makeField("تأكيد كلمة المرور الجديدة","","password",128);
          confirmNewPassword.input.minLength=10;
          confirmNewPassword.input.autocomplete="new-password";
          const changePassword=el("button","secondary-btn compact","تغيير كلمة المرور");
          changePassword.type="button";
          changePassword.addEventListener("click",async()=>{
            const password=newPassword.input.value;
            const confirmation=confirmNewPassword.input.value;
            if(password.length<10)return alert("كلمة المرور يجب ألا تقل عن 10 أحرف.");
            if(password!==confirmation)return alert("كلمتا المرور غير متطابقتين.");
            if(!confirm("هل تريد تغيير كلمة مرور هذا الحساب الآن؟"))return;
            changePassword.disabled=true;
            const changed=await invokeUserAction("change_password",user.id,null,{password});
            if(changed){newPassword.input.value="";confirmNewPassword.input.value="";}
            changePassword.disabled=false;
          });
          passwordPanel.append(newPassword.wrap,confirmNewPassword.wrap,changePassword);
          editor.append(name.wrap,username.wrap,phone.wrap,grade.wrap,className.wrap,seat.wrap,roleWrap,statusWrap,save,passwordPanel);
        }else{
          editor.append(el("p","module-meta","لا يوجد ملف شخصي مرتبط بهذا الحساب."));
        }
        details.append(detailGrid,editor);
        actions.append(detailsButton);
        if(!user.is_admin&&!p.is_site_admin){
          const suspend=el("button",suspended?"primary-btn compact":"secondary-btn",suspended?"إعادة تفعيل الحساب":"إيقاف الحساب");
          suspend.type="button";
          suspend.addEventListener("click",async()=>{
            const action=suspended?"restore":"suspend";
            if(!confirm(suspended?"إعادة تفعيل هذا الحساب والسماح له بتسجيل الدخول؟":"إيقاف هذا الحساب ومنعه من تسجيل الدخول؟"))return;
            suspend.disabled=true;await invokeUserAction(action,user.id);suspend.disabled=false;
          });
          const remove=el("button","delete-btn","حذف نهائي");
          remove.type="button";
          remove.addEventListener("click",async()=>{
            if(!confirm("سيتم حذف حساب الدخول وملف المستخدم نهائيًا. قد تتأثر البيانات المرتبطة بالحساب. هل تريد المتابعة؟"))return;
            if(prompt("للتأكيد اكتب كلمة حذف")!=="حذف")return;
            remove.disabled=true;await invokeUserAction("delete",user.id);remove.disabled=false;
          });
          actions.append(suspend,remove);
        }
        if(user.is_admin||p.is_site_admin){
          actions.append(el("small","module-meta","هذا حساب إداري؛ إدارته تتم من قسم المسؤولين."));
        }
        card.append(actions,details);
        cards.append(card);
      });
    };
    search.addEventListener("input",render);
    roleFilter.addEventListener("change",render);
    statusFilter.addEventListener("change",render);
    render();

    const {data:links,error:linkError}=await client.from("guardian_student_links")
      .select("id,guardian_id,student_id,status,relationship,created_at")
      .order("created_at",{ascending:false}).limit(100);
    const linkSection=el("section","admin-monitor-section");
    linkSection.append(el("h3","form-subtitle","طلبات ربط أولياء الأمور بالطلاب"));
    if(linkError){
      linkSection.append(el("div","empty-state","تعذر تحميل طلبات ربط أولياء الأمور."));
      moduleList.append(linkSection);
      return;
    }
    const linkRows=Array.isArray(links)?links:[];
    const ids=[...new Set(linkRows.flatMap(link=>[link.guardian_id,link.student_id]))];
    const {data:people,error:peopleError}=ids.length
      ?await client.from("user_profiles").select("id,display_name,seat_number,role").in("id",ids)
      :{data:[],error:null};
    if(peopleError){
      linkSection.append(el("div","empty-state","تعذر تحميل أسماء أصحاب طلبات الربط."));
      moduleList.append(linkSection);
      return;
    }
    const peopleMap=new Map((people||[]).map(person=>[person.id,person]));
    const linkCounts={all:linkRows.length,pending:0,approved:0,rejected:0};
    linkRows.forEach(link=>{if(Object.prototype.hasOwnProperty.call(linkCounts,link.status))linkCounts[link.status]++;});
    const linkSummary=el("div","admin-monitor-summary");
    [["إجمالي الطلبات",linkCounts.all,""],["بانتظار المراجعة",linkCounts.pending,"is-warning"],["معتمدة",linkCounts.approved,"is-success"],["مرفوضة",linkCounts.rejected,""]]
      .forEach(([label,value,kind])=>linkSummary.append(el("span","admin-monitor-pill "+kind,label+": "+value)));
    const linkFilters=el("div","admin-monitor-filters");
    const linkStatusLabel=el("label","","حالة الطلب");
    const linkStatus=document.createElement("select");
    linkStatus.id="guardianLinkStatusFilter";
    linkStatus.setAttribute("aria-label","تصفية طلبات ربط ولي الأمر");
    [["all","كل الحالات"],["pending","بانتظار المراجعة"],["approved","معتمد"],["rejected","مرفوض"]].forEach(([value,label])=>{
      const option=document.createElement("option");option.value=value;option.textContent=label;linkStatus.append(option);
    });
    linkStatusLabel.htmlFor=linkStatus.id;
    const linkSearchLabel=el("label","","بحث");
    const linkSearch=document.createElement("input");
    linkSearch.type="search";linkSearch.maxLength=100;linkSearch.placeholder="اسم ولي الأمر أو الطالب أو رقم الجلوس";
    linkSearch.setAttribute("aria-label","البحث في طلبات ربط أولياء الأمور");
    linkFilters.append(linkStatusLabel,linkStatus,linkSearchLabel,linkSearch);
    const linkResults=el("small","module-meta","");
    const linkCards=el("div","module-list");
    linkSection.append(linkSummary,linkFilters,linkResults,linkCards);
    moduleList.append(linkSection);
    const renderGuardianLinks=()=>{
      const query=linkSearch.value.trim().toLocaleLowerCase("ar");
      const selected=linkStatus.value;
      const filtered=linkRows.filter(link=>{
        if(selected!=="all"&&link.status!==selected)return false;
        const guardian=peopleMap.get(link.guardian_id)||{};
        const student=peopleMap.get(link.student_id)||{};
        const haystack=[guardian.display_name,guardian.seat_number,student.display_name,student.seat_number,link.relationship]
          .filter(Boolean).join(" ").toLocaleLowerCase("ar");
        return !query||haystack.includes(query);
      });
      linkResults.textContent="عرض "+filtered.length+" من "+linkRows.length+" طلب ربط";
      linkCards.replaceChildren();
      if(!filtered.length){linkCards.append(el("div","empty-state","لا توجد طلبات ربط تطابق البحث أو التصفية."));return;}
      filtered.forEach(link=>{
        const guardian=peopleMap.get(link.guardian_id)||{};
        const student=peopleMap.get(link.student_id)||{};
        const card=el("article","module-card");
        card.append(el("h3","","ولي الأمر: "+(guardian.display_name||"—")+(guardian.seat_number?" • رقم: "+guardian.seat_number:"")));
        card.append(el("p","","الطالب: "+(student.display_name||"—")+(student.seat_number?" • رقم الجلوس: "+student.seat_number:"")));
        card.append(el("small","module-meta","صلة القرابة: "+(link.relationship||"غير محددة")+" • "+new Date(link.created_at).toLocaleString("ar-EG")));
        card.append(el("small","module-meta",({pending:"بانتظار مراجعة الإدارة",approved:"تم اعتماد الربط",rejected:"تم رفض الطلب"}[link.status]||link.status)));
        if(link.status==="pending"){
          const actions=el("div","module-actions");
          for(const [next,label] of [["approved","اعتماد الربط"],["rejected","رفض الطلب"]]){
            const action=el("button",next==="approved"?"primary-btn compact":"secondary-btn",label);
            action.type="button";
            action.onclick=async()=>{
              action.disabled=true;
              const {error:updateError}=await client.from("guardian_student_links").update({status:next}).eq("id",link.id);
              action.disabled=false;
              if(updateError)return alert("تعذر تحديث طلب الربط: "+updateError.message);
              await loadUsersModule();
            };
            actions.append(action);
          }
          card.append(actions);
        }
        linkCards.append(card);
      });
    };
    linkStatus.addEventListener("change",renderGuardianLinks);
    linkSearch.addEventListener("input",renderGuardianLinks);
    renderGuardianLinks();
  }
  async function loadMessagesModule() {
    const {data,error}=await client.rpc("get_school_complaints_for_staff");
    if(error){moduleList.replaceChildren(el("div","empty-state","تعذر تحميل الرسائل وبيانات مقدميها: "+error.message));return;}
    const complaints=Array.isArray(data)?data:[];
    const counts={all:complaints.length,new:0,in_progress:0,resolved:0,closed:0};
    complaints.forEach(item=>{if(Object.prototype.hasOwnProperty.call(counts,item.status))counts[item.status]++;});
    $("moduleCount").textContent=complaints.length+" رسالة";

    const toolbar=el("section","admin-monitor-section");
    const summary=el("div","admin-monitor-summary");
    [
      ["الكل",counts.all,""],
      ["جديدة",counts.new,"is-warning"],
      ["قيد المتابعة",counts.in_progress,""],
      ["تم الحل",counts.resolved,"is-success"],
      ["مغلقة",counts.closed,""]
    ].forEach(([label,value,kind])=>{
      const pill=el("span","admin-monitor-pill "+kind,label+": "+value);
      summary.append(pill);
    });
    const filters=el("div","admin-monitor-filters");
    const statusLabel=el("label","","حالة الرسالة");
    const statusFilter=document.createElement("select");
    statusFilter.setAttribute("aria-label","تصفية الشكاوى حسب الحالة");
    [["all","كل الحالات"],["new","جديدة"],["in_progress","قيد المتابعة"],["resolved","تم الحل"],["closed","مغلقة"]].forEach(([value,label])=>{
      const option=document.createElement("option");option.value=value;option.textContent=label;statusFilter.append(option);
    });
    statusLabel.htmlFor="complaintStatusFilter";
    statusFilter.id="complaintStatusFilter";
    const searchLabel=el("label","","بحث");
    const search=document.createElement("input");
    search.type="search";search.maxLength=100;search.placeholder="العنوان أو الاسم أو رقم الجلوس أو نص الرسالة";
    search.setAttribute("aria-label","البحث في الشكاوى والمقترحات");
    filters.append(statusLabel,statusFilter,searchLabel,search);
    const resultsInfo=el("small","module-meta","");
    const cardsHost=el("div","module-list");
    toolbar.append(summary,filters,resultsInfo,cardsHost);
    moduleList.replaceChildren(toolbar);

    const render=()=>{
      const query=search.value.trim().toLocaleLowerCase("ar");
      const selected=statusFilter.value;
      const filtered=complaints.filter(item=>{
        if(selected!=="all"&&item.status!==selected)return false;
        const haystack=[item.subject,item.message,item.submitter_name,item.submitter_seat_number,item.related_student_name,item.related_student_seat_number,item.category].filter(Boolean).join(" ").toLocaleLowerCase("ar");
        return !query||haystack.includes(query);
      });
      resultsInfo.textContent="عرض "+filtered.length+" من "+complaints.length+" رسالة";
      cardsHost.replaceChildren();
      if(!filtered.length){cardsHost.append(el("div","empty-state","لا توجد رسائل تطابق البحث أو التصفية."));return;}
      filtered.forEach(item=>{
        const card=el("article","module-card");
        const requesterLabel="مقدم الرسالة: "+(item.submitter_name||"بيانات الاسم غير متاحة")+
          (item.submitter_seat_number?" • رقم الجلوس: "+item.submitter_seat_number:"")+
          (item.submitter_role==="guardian"?" • ولي أمر":item.submitter_role==="student"?" • طالب":"");
        card.append(el("h3","",item.subject),el("small","module-meta",requesterLabel));
        if(item.related_student_name){
          card.append(el("small","module-meta","الطالب المرتبط: "+item.related_student_name+
            (item.related_student_seat_number?" • رقم الجلوس: "+item.related_student_seat_number:"")));
        }
        card.append(el("small","module-meta",item.category+" • "+new Date(item.created_at).toLocaleString("ar-EG")),
          el("p","",item.message));
        if(item.admin_reply)card.append(el("blockquote","", "آخر رد: "+item.admin_reply));
        const reply=document.createElement("textarea");
        reply.rows=3;reply.maxLength=5000;reply.placeholder="اكتب رد الإدارة هنا…";reply.value=item.admin_reply||"";
        reply.setAttribute("aria-label","رد الإدارة على "+item.subject);
        const status=document.createElement("select");
        status.setAttribute("aria-label","حالة الرسالة");
        [["new","جديدة"],["in_progress","قيد المتابعة"],["resolved","تم الحل"],["closed","مغلقة"]].forEach(([v,l])=>{
          const option=document.createElement("option");option.value=v;option.textContent=l;status.append(option);
        });
        status.value=item.status;
        const save=el("button","primary-btn compact","حفظ الرد والحالة");save.type="button";
        save.onclick=async()=>{
          save.disabled=true;save.textContent="جارٍ الحفظ…";
          const {error:updateError}=await client.from("school_complaints").update({
            admin_reply:reply.value.trim(),status:status.value,replied_by:currentUser.id,replied_at:new Date().toISOString()
          }).eq("id",item.id);
          save.disabled=false;save.textContent="حفظ الرد والحالة";
          if(updateError)return alert("تعذر حفظ الرد: "+updateError.message);
          await loadMessagesModule();
        };
        card.append(reply,status,save);cardsHost.append(card);
      });
    };
    statusFilter.addEventListener("change",render);
    search.addEventListener("input",render);
    render();
  }
  async function loadServiceRequestsModule() {
    const {data,error}=await client.from("school_service_requests").select("id,user_id,request_type,subject,details,status,admin_reply,created_at").order("created_at",{ascending:false}).limit(100);
    if(error){moduleList.replaceChildren(el("div","empty-state","تعذر تحميل الطلبات: "+error.message));return;}
    const requesterIds=[...new Set((data||[]).map(item=>item.user_id).filter(Boolean))];
    const {data:profiles, error:profilesError}=requesterIds.length
      ? await client.from("user_profiles").select("id,display_name,seat_number,role").in("id",requesterIds)
      : {data:[],error:null};
    const profileMap=new Map((profiles||[]).map(profile=>[profile.id,profile]));
    $("moduleCount").textContent=data.length+" طلب";
    moduleList.replaceChildren();
    if(!data.length)moduleList.append(el("div","empty-state","لا توجد طلبات خدمات حتى الآن."));
    if(profilesError)moduleList.append(el("small","module-meta","تعذر تحميل أسماء مقدمي الطلبات؛ تظهر الطلبات دون بيانات الاسم."));
    data.forEach(item=>{
      const card=el("article","module-card");
      const requester=profileMap.get(item.user_id);
      const requesterLabel=requester
        ? "مقدم الطلب: "+(requester.display_name||"مستخدم")+(requester.seat_number?" • رقم الجلوس "+requester.seat_number:"")
        : "مقدم الطلب: بيانات الحساب غير متاحة";
      card.append(el("h3","",item.subject),el("small","module-meta",requesterLabel),el("small","module-meta",item.request_type+" • "+new Date(item.created_at).toLocaleString("ar-EG")),el("p","",item.details||""));
      const status=document.createElement("select");
      [["pending","قيد المراجعة"],["in_progress","قيد التنفيذ"],["completed","مكتمل"],["rejected","مرفوض"]].forEach(([v,l])=>{const o=document.createElement("option");o.value=v;o.textContent=l;status.append(o)});
      status.value=item.status;
      const reply=document.createElement("textarea");reply.rows=3;reply.placeholder="رد الإدارة";reply.value=item.admin_reply||"";
      const save=el("button","primary-btn compact","حفظ الحالة والرد");save.type="button";
      save.onclick=async()=>{save.disabled=true;const {error:updateError}=await client.from("school_service_requests").update({status:status.value,admin_reply:reply.value.trim(),updated_at:new Date().toISOString()}).eq("id",item.id);save.disabled=false;if(updateError)return alert("تعذر الحفظ: "+updateError.message);await loadServiceRequestsModule();};
      card.append(status,reply,save);moduleList.append(card);
    });
  }

  async function loadSettingsModule() {
    const {data,error}=await client.from("school_settings").select("*").eq("id",true).single();
    if(error){moduleList.replaceChildren(el("div","empty-state","تعذر تحميل الإعدادات: "+error.message));return;}
    $("moduleCount").textContent="بيانات المدرسة";
    moduleList.replaceChildren();
    moduleForm.replaceChildren(el("h3","form-subtitle","بيانات المدرسة وطرق التواصل"));
    const fields=[
      ["director_general_name","السيد مدير عام الإدارة"],
      ["directorate_female_deputy_name","وكيلة الإدارة"],
      ["directorate_male_deputy_name","وكيل الإدارة"],
      ["principal_name","السيد مدير المدرسة"],
      ["military_commander_name","القائد العسكري"],
      ["vice_principal_name","وكيلة المدرسة"],
      ["school_name","اسم المدرسة"],
      ["address","العنوان"],["official_email","البريد الرسمي"],["whatsapp","رقم واتساب المدرسة"],
      ["facebook_url","رابط فيسبوك"],["study_hours","مواعيد الدراسة"],["description","نبذة عن المدرسة"]
    ];
    const mediaBox=el("div","branding-manager");
    mediaBox.append(el("h3","form-subtitle","إدارة شعار وصور الموقع"));
    mediaBox.append(el("p","branding-help","ارفع شعار المدرسة وصورة الواجهة الرئيسية مباشرة من هاتفك. صور القيادات تظهر في صفحة القيادات المدرسية فقط."));
    const mediaFields=[
      {key:"director_general_image_url",label:"📷 صورة مدير عام الإدارة",hint:"صورة دائرية تظهر في قسم القيادات المدرسية."},
      {key:"directorate_female_deputy_image_url",label:"📷 صورة وكيلة الإدارة",hint:"صورة دائرية تظهر في قسم القيادات المدرسية."},
      {key:"directorate_male_deputy_image_url",label:"📷 صورة وكيل الإدارة",hint:"صورة دائرية تظهر في قسم القيادات المدرسية."},
      {key:"manager_image_url",label:"📷 صورة مدير المدرسة",hint:"ارفع صورة مدير المدرسة لتظهر في قسم القيادات المدرسية."},
      {key:"military_commander_image_url",label:"📷 صورة القائد العسكري",hint:"ارفع صورة القائد العسكري لتظهر في قسم القيادات المدرسية."},
      {key:"vice_principal_image_url",label:"📷 صورة وكيلة المدرسة",hint:"ارفع صورة وكيلة المدرسة لتظهر في قسم القيادات المدرسية."},
      {key:"logo_url",label:"شعار المدرسة",hint:"يفضل صورة مربعة وواضحة"},
      {key:"hero_image_url",label:"صورة الواجهة الرئيسية",hint:"يفضل صورة أفقية عالية الجودة"}
    ];
    mediaFields.forEach(({key,label,hint})=>{
      const wrap=el("div","branding-field");
      const title=el("label","",label);
      const preview=el("img","branding-preview");preview.alt=label;preview.hidden=!data[key];if(data[key])preview.src=data[key];
      const hintEl=el("small","branding-help",hint);
      const input=document.createElement("input");input.type="file";input.accept="image/jpeg,image/png,image/webp";input.dataset.brandingKey=key;
      const state=el("small","branding-state",data[key]?"الصورة الحالية محفوظة":"لم يتم رفع صورة بعد");
      input.addEventListener("change",async()=>{
        const file=input.files?.[0];if(!file)return;
        if(file.size>5*1024*1024){input.value="";return moduleMessage("حجم الصورة يجب ألا يتجاوز 5 ميجابايت.",true);}
        const allowed=["image/jpeg","image/png","image/webp"];
        if(!allowed.includes(file.type)){input.value="";return moduleMessage("اختر صورة JPG أو PNG أو WEBP.",true);}
        const ext=file.type==="image/jpeg"?"jpg":file.type.split("/")[1];
        const path=key+"/"+Date.now()+"-"+Math.random().toString(36).slice(2,8)+"."+ext;
        state.textContent="جارٍ رفع الصورة…";input.disabled=true;
        const {error:uploadError}=await client.storage.from("school-branding").upload(path,file,{cacheControl:"3600",contentType:file.type,upsert:false});
        input.disabled=false;
        if(uploadError){state.textContent="فشل الرفع";return moduleMessage("تعذر رفع الصورة: "+uploadError.message,true);}
        const {data:publicData}=client.storage.from("school-branding").getPublicUrl(path);
        data[key]=publicData.publicUrl;
        preview.src=publicData.publicUrl;preview.hidden=false;state.textContent="تم رفع الصورة — اضغط حفظ لتطبيقها على الموقع.";
        input.value="";
      });
      wrap.append(title,preview,hintEl,input,state);mediaBox.append(wrap);
    });
    moduleForm.append(mediaBox);
    fields.forEach(([name,label])=>{
      const field={name,label,type:name==="description"?"textarea":"text",value:data[name]||""};
      moduleForm.append(makeModuleField(field));
    });
    const actions=el("div","form-actions");
    const save=el("button","primary-btn","حفظ إعدادات المدرسة");save.type="submit";
    actions.append(save);moduleForm.append(actions,moduleStatus);moduleForm.hidden=false;
    moduleForm.onsubmit=async event=>{
      event.preventDefault();save.disabled=true;
      const mediaKeys=["logo_url","hero_image_url","manager_image_url","military_commander_image_url","director_general_image_url","directorate_female_deputy_image_url","directorate_male_deputy_image_url","vice_principal_image_url"];
      const payload=Object.fromEntries(mediaKeys.map(key=>[key,data[key]||""]));
      fields.forEach(([name])=>{payload[name]=moduleForm.elements.namedItem(name).value.trim()});
      const {error:updateError}=await client.from("school_settings").update(payload).eq("id",true);
      save.disabled=false;
      if(updateError)return moduleMessage("تعذر حفظ الإعدادات: "+updateError.message,true);
      moduleMessage("تم تحديث بيانات المدرسة والصور بنجاح.");
    };
  }



  function renderStaffMonitoring(accounts){
    const box=$("staffMonitoringList");
    if(!box)return;
    box.replaceChildren();
    if(!accounts.length){box.append(el("p","admin-monitor-note","لا توجد حسابات مسؤولين لعرضها."));return;}
    const formatDate=value=>value?new Intl.DateTimeFormat("ar-EG",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Cairo"}).format(new Date(value)):"لم يسجل دخولًا بعد";
    const sectionLabels={school_news:"الأخبار والإعلانات",school_gallery:"معرض الصور",school_content:"محتوى الموقع",school_timetable:"الجداول الدراسية",school_events:"الامتحانات والفعاليات",school_library:"المكتبة التعليمية",school_teachers:"هيئة التدريس والقيادات",school_student_union:"اتحاد الطلاب",school_union_posts:"أخبار اتحاد الطلاب",school_union_media:"وسائط اتحاد الطلاب",school_honors:"لوحة الشرف",school_homework:"الواجبات المدرسية",school_question_bank:"بنك الأسئلة",school_notifications:"مركز الإشعارات",school_military_archive:"أرشيف الأنشطة العسكرية",school_site_sections:"أقسام الموقع",school_attendance:"الحضور والغياب",school_result_batches:"كشوف النتائج",school_complaints:"الشكاوى والمقترحات",school_service_requests:"طلبات الخدمات"};
    accounts.forEach(item=>{
      const card=el("article","staff-monitor-card");
      const heading=el("div","staff-monitor-heading");
      const identity=el("div","staff-monitor-identity");
      identity.append(el("b","",item.display_name||"مسؤول بدون اسم"));
      identity.append(el("small","",item.is_main_admin?"المسؤول الرئيسي":(item.username?"اسم المستخدم: "+item.username:"مسؤول مساعد")));
      const badge=el("span","staff-monitor-status "+(item.is_active?"is-active":"is-disabled"),item.is_active?"الحساب نشط":"الحساب موقوف");
      heading.append(identity,badge);
      const metrics=el("div","staff-monitor-metrics");
      const login=el("div","staff-monitor-metric");
      login.append(el("small","","آخر تسجيل دخول ناجح"),el("strong","",formatDate(item.last_sign_in_at)));
      const activity=el("div","staff-monitor-metric");
      activity.append(el("small","","آخر نشاط إداري"),el("strong","",item.last_activity?formatDate(item.last_activity.created_at):"لا يوجد نشاط مسجل"));
      const counts=el("div","staff-monitor-counts");
      counts.append(
        el("span","","آخر 7 أيام: "+(item.activity_count_7d||0)+" عملية"),
        el("span","","آخر 30 يومًا: "+(item.activity_count_30d||0)+" عملية")
      );
      metrics.append(login,activity,counts);
      const details=document.createElement("details");
      details.className="staff-monitor-details";
      const summary=document.createElement("summary");
      summary.textContent="عرض آخر الأعمال المسجلة";
      details.append(summary);
      const list=el("div","staff-monitor-history");
      const recent=Array.isArray(item.recent_activities)?item.recent_activities:[];
      if(!recent.length)list.append(el("p","admin-monitor-note","لا توجد أعمال مسجلة لهذا المسؤول حتى الآن."));
      recent.forEach(entry=>{
        const line=el("div","staff-monitor-history-row");
        line.append(
          el("b","",entry.action||"عملية إدارية"),
          el("span","",sectionLabels[entry.section]||entry.section||"قسم غير محدد"),
          el("small","",formatDate(entry.created_at))
        );
        list.append(line);
      });
      details.append(list);
      card.append(heading,metrics,details);
      box.append(card);
    });
  }

  async function loadStaffAccounts() {
    const box=$("staffAccountsList");
    if(!isMainAdmin){if(box)box.textContent="إدارة الحسابات متاحة للمسؤول الرئيسي فقط.";return;}
    box.textContent="جارٍ تحميل الحسابات…";
    const {data:result,error}=await client.functions.invoke("manage-school-staff",{body:{action:"list"}});
    if(error||!Array.isArray(result?.accounts)){box.textContent="تعذر تحميل الحسابات: "+(result?.error||error?.message||"استجابة غير صحيحة");return;}
    const allAccounts=result.accounts;
    const activeAccounts=allAccounts.filter(item=>item.is_active);
    const setCount=(id,value)=>{const node=$(id);if(node)node.textContent=String(value);};
    setCount("staffTotalCount",allAccounts.length);
    setCount("staffActiveCount",activeAccounts.length);
    setCount("staffDisabledCount",allAccounts.length-activeAccounts.length);
    renderStaffMonitoring(allAccounts);
    const warningBox=$("staffMonitoringWarning");
    if(warningBox)warningBox.textContent=result.activity_warning||"";
    const data=allAccounts.filter(item=>!item.is_main_admin);
    box.replaceChildren();
    if(!data.length){box.textContent="لا توجد حسابات مساعدة حتى الآن.";return;}
    const permissionLabels={news:"الأخبار والإعلانات",gallery:"معرض الصور",teachers:"القيادات وهيئة التدريس",union:"اتحاد الطلاب",stats:"الإحصائيات",content:"محتوى الموقع",timetable:"الجداول الدراسية",events:"الامتحانات والفعاليات",library:"المكتبة التعليمية",notifications:"مركز الإشعارات",messages:"الشكاوى والمقترحات",attendance:"الحضور والغياب"};
    let attendanceClassOptions=[];
    try{const classResponse=await client.functions.invoke("manage-school-attendance",{body:{action:"classes"}});attendanceClassOptions=classResponse.data?.classes||[];}catch{}

    data.forEach(item=>{
      const row=el("article","news-item staff-account-card");
      row.dataset.search=((item.display_name||"")+" "+(item.username||"")).toLocaleLowerCase("ar");
      const info=el("div");
      info.append(el("b","",item.display_name+" • "+item.username),el("small","",item.is_active?"حساب نشط":"حساب موقوف"));
      const permissionsBox=document.createElement("fieldset");
      permissionsBox.className="staff-permission-grid";
      const legend=document.createElement("legend");legend.textContent="الصلاحيات الفردية";permissionsBox.append(legend);
      Object.entries(permissionLabels).forEach(([key,label])=>{
        const wrapper=document.createElement("label");
        const input=document.createElement("input");input.type="checkbox";input.value=key;input.checked=!!item.permissions?.[key];
        const caption=document.createElement("span");caption.textContent=label;
        wrapper.append(input,caption);permissionsBox.append(wrapper);
      });
      const classScope=document.createElement("div");classScope.className="staff-attendance-scope";
      classScope.append(el("b","","الفصول المسموح بها عند تفعيل صلاحية الحضور"));
      const classList=document.createElement("div");classList.className="staff-class-checkbox-list";
      const allowedClasses=Array.isArray(item.permissions?.attendance_classes)?item.permissions.attendance_classes:[];
      if(!attendanceClassOptions.length)classList.append(el("small","","تعذر تحميل قائمة الفصول أو لا توجد فصول معتمدة."));
      attendanceClassOptions.forEach(entry=>{
        const label=document.createElement("label");label.className="staff-class-option";
        const checkbox=document.createElement("input");checkbox.type="checkbox";checkbox.value=entry.key;checkbox.checked=allowedClasses.includes(entry.key);
        const caption=el("span","",entry.grade+" — "+entry.class_name);
        label.append(checkbox,caption);classList.append(label);
      });
      classScope.append(classList,el("small","","حدد الفصول بعلامة ✓. يجب اختيار فصل واحد على الأقل عند تفعيل صلاحية الحضور."));permissionsBox.append(classScope);

      const actions=el("div","staff-account-actions");
      const save=el("button","secondary-btn","حفظ الصلاحيات");save.type="button";
      save.addEventListener("click",async()=>{
        const selected=[...permissionsBox.querySelectorAll('input[type="checkbox"]:checked')].map(input=>input.value);
        if(!selected.length){alert("يجب اختيار صلاحية واحدة على الأقل. لإيقاف الحساب استخدم زر إيقاف الحساب.");return;}
        if(!confirm("حفظ الصلاحيات المحددة لهذا المسؤول؟"))return;
        save.disabled=true;
        const attendance_classes=[...classList.querySelectorAll('input[type="checkbox"]:checked')].map(input=>input.value);
        const {data:answer,error:saveError}=await client.functions.invoke("manage-school-staff",{body:{action:"permissions",username:item.username,permissions:selected,attendance_classes:selected.includes("attendance")?attendance_classes:[]}});
        save.disabled=false;
        if(saveError){alert(answer?.error||saveError.message);return;}
        alert(answer?.message||"تم حفظ الصلاحيات.");
        await loadStaffAccounts();
      });
      const action=el("button","secondary-btn",item.is_active?"إيقاف الحساب":"تفعيل الحساب");action.type="button";
      action.addEventListener("click",async()=>{
        if(!confirm(item.is_active?"إيقاف هذا الحساب فورًا؟":"إعادة تفعيل هذا الحساب؟"))return;
        action.disabled=true;
        const {data:answer,error:invokeError}=await client.functions.invoke("manage-school-staff",{body:{action:item.is_active?"disable":"enable",username:item.username,display_name:item.display_name}});
        action.disabled=false;
        if(invokeError){alert(answer?.error||invokeError.message);return;}
        alert(answer?.message||"تم تحديث حالة الحساب.");
        await loadStaffAccounts();
      });
      actions.append(save,action);
      row.append(info,permissionsBox,actions);box.append(row);
    });
  }
  $("staffAccountsSearch")?.addEventListener("input",()=>{
    const query=$("staffAccountsSearch").value.trim().toLocaleLowerCase("ar");
    document.querySelectorAll("#staffAccountsList .staff-account-card").forEach(card=>{
      card.hidden=!!query&&!card.dataset.search.includes(query);
    });
  });
  $("refreshStaffMonitoring")?.addEventListener("click",loadStaffAccounts);
  $("staffCreateForm")?.addEventListener("submit",async event=>{
    event.preventDefault();if(!isMainAdmin)return;
    const form=event.currentTarget;
    const button=form.querySelector('button[type="submit"]');
    const status=$("staffCreateStatus"),credential=$("staffCreatedCredentials");
    credential.hidden=true;credential.replaceChildren();
    button.disabled=true;button.textContent="جارٍ إنشاء الحساب…";
    status.textContent="جارٍ إنشاء الحساب والتحقق من الصلاحيات…";status.style.color="";
    try{
      const payload={action:"create",username:$("staffUsername").value.trim(),display_name:$("staffDisplayName").value.trim(),permission_profile:$("staffPermissionProfile").value};
      const {data,error}=await client.functions.invoke("manage-school-staff",{body:payload});
      if(error||!data?.temporary_password)throw new Error(data?.error||error?.message||"لم يتم إنشاء الحساب.");
      status.textContent=data.message||"تم إنشاء الحساب بنجاح.";
      const message=document.createElement("p");
      message.textContent="اسم المستخدم: "+data.username+" | كلمة المرور المؤقتة: "+data.temporary_password;
      const copy=document.createElement("button");copy.type="button";copy.className="secondary-btn";copy.textContent="نسخ بيانات الدخول";
      copy.addEventListener("click",async()=>{
        try{await navigator.clipboard.writeText("اسم المستخدم: "+data.username+"\nكلمة المرور المؤقتة: "+data.temporary_password);copy.textContent="تم النسخ";}
        catch{copy.textContent="تعذر النسخ؛ انسخ البيانات يدويًا";}
      });
      credential.append(message,copy,el("small","","احفظ بيانات الدخول الآن وسلّمها لصاحب الحساب بأمان. لن تظهر كلمة المرور مرة أخرى."));
      credential.hidden=false;
      form.reset();
      await loadStaffAccounts();
    }catch(error){
      status.textContent=error.message||"حدث خطأ غير متوقع أثناء إنشاء الحساب.";
      status.style.color="#a33";
    }finally{
      button.disabled=false;button.textContent="إنشاء حساب المسؤول";
    }
  });
  async function loadActivityLog(){
    const box=$("activityLogList"),summary=$("staffActivitySummary");
    box.textContent="جارٍ تحميل سجل النشاط…";
    const {data,error}=await client.from("school_admin_activity")
      .select("id,actor_name,action,section,target_table,description,details,created_at")
      .order("created_at",{ascending:false}).limit(500);
    if(error){box.textContent="تعذر تحميل السجل: "+error.message;if(summary)summary.textContent="تعذر إعداد تقرير نشاط المسؤولين.";return;}
    const rows=data||[];
    const since=Date.now()-7*24*60*60*1000;
    const recent=rows.filter(item=>new Date(item.created_at).getTime()>=since);
    const byActor=new Map();
    recent.forEach(item=>{
      const name=item.actor_name||"مسؤول غير محدد";
      const value=byActor.get(name)||{total:0,add:0,edit:0,remove:0};
      value.total++;
      if(item.action==="إضافة")value.add++;
      else if(item.action==="تعديل")value.edit++;
      else if(item.action==="حذف")value.remove++;
      byActor.set(name,value);
    });
    if(summary){
      summary.replaceChildren();
      if(!byActor.size)summary.append(el("p","admin-monitor-note","لا توجد عمليات مسجلة خلال آخر 7 أيام."));
      [...byActor.entries()].sort((a,b)=>b[1].total-a[1].total).forEach(([name,v])=>{
        const card=el("article","admin-monitor-card");
        card.append(el("b","",name),el("strong","","إجمالي العمليات: "+v.total),
          el("small","","إضافة: "+v.add+" • تعديل: "+v.edit+" • حذف: "+v.remove));
        summary.append(card);
      });
    }
    const sensitiveBox=$("sensitiveActivityList");
    if(sensitiveBox){
      sensitiveBox.replaceChildren();
      const sensitiveTables=new Set(["school_attendance","school_result_batches","school_complaints","school_service_requests"]);
      const sensitiveRows=rows.filter(item=>sensitiveTables.has(item.target_table));
      if(!sensitiveRows.length)sensitiveBox.append(el("p","admin-monitor-note","لا توجد تغييرات حساسة مسجلة ضمن آخر 500 عملية."));
      sensitiveRows.slice(0,100).forEach(item=>{
        const row=el("article","news-item");
        const labels={school_attendance:"الحضور والغياب",school_result_batches:"كشوف النتائج",school_complaints:"الشكاوى والمقترحات",school_service_requests:"طلبات الخدمات"};
        const changed=item.details?.changed_columns||[];
        row.append(el("b","",item.actor_name+" • "+item.action+" — "+(labels[item.target_table]||"قسم حساس")));
        if(changed.length)row.append(el("small","", "الحقول المتأثرة: "+changed.join("، ")));
        row.append(el("small","",new Date(item.created_at).toLocaleString("ar-EG")));
        sensitiveBox.append(row);
      });
    }
    box.replaceChildren();
    if(!rows.length){box.textContent="لا توجد عمليات مسجلة بعد.";return;}
    rows.forEach(item=>{
      const row=el("article","news-item");
      const date=new Date(item.created_at).toLocaleString("ar-EG");
      row.append(el("b","",item.actor_name+" • "+item.action),el("p","",item.description));
      const changed=item.details?.changed_columns;
      if(Array.isArray(changed)&&changed.length){
        const labels={title:"العنوان",body:"التفاصيل",is_published:"حالة النشر",description:"الوصف",image_url:"الصورة",subject:"المادة",display_name:"الاسم",starts_at:"موعد البداية",ends_at:"موعد النهاية",resource_url:"رابط المورد"};
        const readable=changed.map(key=>labels[key]||key).join("، ");
        row.append(el("small","", "الحقول المتأثرة: "+readable));
      }
      row.append(el("small","",item.section+" — "+date));
      box.append(row);
    });
  }
  let loginAttemptRows=[];
  function renderLoginAttempts(){
    const box=$("loginAttemptsList");
    if(!box)return;
    const filter=$("loginAttemptFilter")?.value||"all";
    const query=($("loginAttemptSearch")?.value||"").trim().toLowerCase();
    const rows=loginAttemptRows.filter(item=>{
      if(filter==="failed"&&item.succeeded)return false;
      if(filter==="success"&&!item.succeeded)return false;
      const ref=String(item.identifier_hash||"").slice(-8).toLowerCase();
      return !query||ref.includes(query);
    });
    box.replaceChildren();
    if(!rows.length){box.textContent="لا توجد محاولات تطابق عوامل التصفية.";return;}
    const counts=new Map();
    loginAttemptRows.filter(item=>!item.succeeded).forEach(item=>{
      const key=item.identifier_hash||"unknown";
      counts.set(key,(counts.get(key)||0)+1);
    });
    rows.forEach(item=>{
      const row=el("article","news-item");
      const ref=String(item.identifier_hash||"").slice(-8).toUpperCase()||"غير متاح";
      const count=counts.get(item.identifier_hash)||0;
      const status=item.succeeded?"دخول ناجح":"محاولة مرفوضة";
      row.append(el("b",item.succeeded?"admin-login-success":"admin-login-failed",status+" • "+(item.identifier_type==="email"?"بريد إلكتروني":"اسم مستخدم")));
      row.append(el("small","admin-login-ref","معرّف مستعار: ••••"+ref+(count>1?" • "+count+" إخفاقات مسجلة":"")));
      if(!item.succeeded)row.append(el("small","",item.failure_code==="not_admin"?"الحساب غير مصرح له":"بيانات دخول غير صحيحة"));
      row.append(el("small","",new Date(item.attempted_at).toLocaleString("ar-EG")));
      box.append(row);
    });
  }
  async function loadLoginAttempts(){
    const summary=$("loginAttemptsSummary"),box=$("loginAttemptsList");
    if(!summary||!box)return;
    summary.textContent="جارٍ تحميل مؤشرات تسجيل الدخول…";
    box.textContent="جارٍ تحميل السجل…";
    const since=new Date(Date.now()-24*60*60*1000).toISOString();
    const [listResult,totalResult,successResult,failedResult]=await Promise.all([
      client.from("school_admin_login_attempts").select("identifier_hash,identifier_type,succeeded,failure_code,attempted_at").order("attempted_at",{ascending:false}).limit(100),
      client.from("school_admin_login_attempts").select("id",{count:"exact",head:true}).gte("attempted_at",since),
      client.from("school_admin_login_attempts").select("id",{count:"exact",head:true}).eq("succeeded",true).gte("attempted_at",since),
      client.from("school_admin_login_attempts").select("id",{count:"exact",head:true}).eq("succeeded",false).gte("attempted_at",since)
    ]);
    const error=listResult.error||totalResult.error||successResult.error||failedResult.error;
    if(error){summary.textContent="تعذر تحميل مؤشرات الدخول: "+error.message;box.replaceChildren();return;}
    loginAttemptRows=listResult.data||[];
    summary.replaceChildren(
      el("span","admin-monitor-pill","محاولات آخر 24 ساعة: "+(totalResult.count||0)),
      el("span","admin-monitor-pill is-success","دخول ناجح: "+(successResult.count||0)),
      el("span","admin-monitor-pill is-warning","محاولات فاشلة: "+(failedResult.count||0))
    );
    renderLoginAttempts();
  }
  $("loginAttemptFilter")?.addEventListener("change",renderLoginAttempts);
  $("loginAttemptSearch")?.addEventListener("input",renderLoginAttempts);
  async function refreshMonitoringRoom(){await Promise.all([loadActivityLog(),loadLoginAttempts()]);}
  $("refreshActivityLog")?.addEventListener("click",refreshMonitoringRoom);

  $("logoutBtn").addEventListener("click", async () => {
    if (client) await client.auth.signOut();
    currentUser = null;
    $("dashboardView").hidden = true;
    $("loginView").hidden = false;
    $("logoutBtn").hidden = true;
    $("userLabel").textContent = "غير مسجل الدخول";
  });

  document.querySelectorAll("[data-open-view]").forEach(button => button.addEventListener("click",()=>openAdminView(button.dataset.openView)));



  document.querySelectorAll(".side-link[data-view]").forEach(button => {
    button.addEventListener("click", () => {
      closeSidebar();
      document.querySelectorAll(".side-link").forEach(item => item.classList.remove("active"));
      button.classList.add("active");
      const view = button.dataset.view;
      const labels = {staffAccounts:"مراقبة وإدارة المسؤولين",activityLog:"غرفة المراقبة",overview:"لوحة الإدارة",notifications:"مركز الإشعارات",archive:"أرشيف الأنشطة العسكرية",attendance:"الحضور والغياب",honors:"لوحة شرف المتفوقين",homework:"الواجبات المدرسية",questions:"بنك الأسئلة",serviceRequests:"طلبات الخدمات",news:"الأخبار والإعلانات",gallery:"معرض الصور",content:"محتوى الموقع",timetable:"الجداول الدراسية",events:"الامتحانات والفعاليات",library:"المكتبة التعليمية",results:"نتائج الطلاب",resultFiles:"استيراد كشف الدرجات",forum:"إدارة المنتدى الطلابي",sections:"التحكم في ظهور الأقسام",teachers:"القيادات المدرسية",union:"اتحاد الطلاب",users:"المستخدمون",studentIdentity:"ربط هويات الطلاب",messages:"الشكاوى والمقترحات",developer:"قسم المطور",settings:"الإعدادات"};
      $("pageTitle").textContent = labels[view] || "لوحة الإدارة";
      modulePanel.hidden = true;
      $("staffAccountsPanel").hidden = view !== "staffAccounts";
      $("activityLogPanel").hidden = view !== "activityLog";
      $("welcomeCard").hidden = view !== "overview";
      $("statsGrid").hidden = view !== "overview";
      $("comingGrid").hidden = view !== "overview";
      $("adminOverviewPanel").hidden = view !== "overview";
      $("newsPanel").hidden = view !== "news";
      $("galleryPanel").hidden = view !== "gallery";
      if (view === "overview") { loadAdminOverview(); $("welcomeCard").scrollIntoView({behavior:"smooth",block:"start"}); }
      else if (view === "news") { $("newsPanel").scrollIntoView({behavior:"smooth",block:"start"}); loadNews(); }
      else if (view === "gallery") { $("galleryPanel").scrollIntoView({behavior:"smooth",block:"start"}); loadGallery(); }
      else if (view === "staffAccounts" && isMainAdmin) { $("staffAccountsPanel").scrollIntoView({behavior:"smooth",block:"start"}); loadStaffAccounts(); }
      else if (view === "activityLog" && isMainAdmin) { $("activityLogPanel").scrollIntoView({behavior:"smooth",block:"start"}); refreshMonitoringRoom(); }
      else if (view === "stats" && isSchoolStaff) { loadStaffOverview(); $("welcomeCard").scrollIntoView({behavior:"smooth",block:"start"}); }
      else { loadModule(view); modulePanel.scrollIntoView({behavior:"smooth",block:"start"}); }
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