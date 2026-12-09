const year = document.getElementById('year');
if (year) year.textContent = new Date().getFullYear();

const menuBtn = document.getElementById('menuBtn');
const nav = document.getElementById('nav');
if (menuBtn && nav) {
  menuBtn.addEventListener('click', () => {
    const isOpen = nav.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', String(isOpen));
    menuBtn.textContent = isOpen ? '×' : '☰';
  });
  nav.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      nav.classList.remove('open');
      menuBtn.setAttribute('aria-expanded', 'false');
      menuBtn.textContent = '☰';
    });
  });
}

const themeBtn = document.getElementById('themeBtn');
const savedTheme = localStorage.getItem('school-theme');
if (savedTheme === 'dark') document.body.classList.add('dark');
if (themeBtn) {
  const updateThemeButton = () => {
    const dark = document.body.classList.contains('dark');
    themeBtn.textContent = dark ? '☀' : '☾';
    themeBtn.title = dark ? 'تفعيل الوضع النهاري' : 'تفعيل الوضع الليلي';
    themeBtn.setAttribute('aria-label', themeBtn.title);
  };
  updateThemeButton();
  themeBtn.addEventListener('click', () => {
    document.body.classList.toggle('dark');
    localStorage.setItem('school-theme', document.body.classList.contains('dark') ? 'dark' : 'light');
    updateThemeButton();
  });
}

const backToTop = document.getElementById('backToTop');
if (backToTop) {
  const toggleBackToTop = () => {
    backToTop.classList.toggle('visible', window.scrollY > 420);
  };
  toggleBackToTop();
  window.addEventListener('scroll', toggleBackToTop, { passive: true });
  backToTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

const revealItems = document.querySelectorAll(
  '.section-heading, .about-copy, .stats article, .service-card, .activity-card, .gallery-tile, .notice-box, .contact-links a, .teacher-card, .student-grid article, .faq-list details, .calendar-empty'
);
if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.body.classList.add('reveal-ready');
  revealItems.forEach((item, index) => {
    item.classList.add('reveal');
    item.style.transitionDelay = (index % 4) * 65 + 'ms';
  });
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  revealItems.forEach(item => revealObserver.observe(item));
}

if (menuBtn && nav) {
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('open')) {
      nav.classList.remove('open');
      menuBtn.setAttribute('aria-expanded', 'false');
      menuBtn.textContent = '☰';
      menuBtn.focus();
    }
  });
  document.addEventListener('click', event => {
    if (nav.classList.contains('open') && !nav.contains(event.target) && !menuBtn.contains(event.target)) {
      nav.classList.remove('open');
      menuBtn.setAttribute('aria-expanded', 'false');
      menuBtn.textContent = '☰';
    }
  });
}


// Load only approved public announcements from the school database.
(async function loadPublishedSchoolNews() {
  const container = document.getElementById('newsList');
  if (!container || !window.supabase?.createClient ||
      !window.SCHOOL_SUPABASE_URL || !window.SCHOOL_SUPABASE_ANON_KEY) return;

  const client = window.supabase.createClient(
    window.SCHOOL_SUPABASE_URL,
    window.SCHOOL_SUPABASE_ANON_KEY
  );

  const showMessage = (title, message) => {
    const box = document.createElement('div');
    box.className = 'notice-box';
    const icon = document.createElement('span');
    icon.textContent = '📣';
    const content = document.createElement('div');
    const heading = document.createElement('h3');
    heading.textContent = title;
    const paragraph = document.createElement('p');
    paragraph.textContent = message;
    content.append(heading, paragraph);
    box.append(icon, content);
    container.replaceChildren(box);
  };

  const { data, error } = await client
    .from('school_news')
    .select('id,title,body,created_at')
    .eq('is_published', true)
    .order('created_at', { ascending: false })
    .limit(20);

  if (error) {
    console.error('School news could not be loaded:', error);
    showMessage('تعذر تحميل الأخبار حاليًا', 'يرجى المحاولة مرة أخرى لاحقًا.');
    return;
  }

  if (!data?.length) {
    showMessage('لا توجد إعلانات منشورة حاليًا', 'ستظهر هنا إعلانات المدرسة فور نشرها واعتمادها من الإدارة.');
    return;
  }

  const fragment = document.createDocumentFragment();
  data.forEach(item => {
    const article = document.createElement('article');
    article.className = 'public-news-card';
    const heading = document.createElement('h3');
    heading.textContent = item.title;
    const body = document.createElement('p');
    body.textContent = item.body;
    const date = document.createElement('time');
    date.className = 'public-news-date';
    date.dateTime = item.created_at;
    date.textContent = new Date(item.created_at).toLocaleDateString('ar-EG', {
      year: 'numeric', month: 'long', day: 'numeric'
    });
    article.append(heading, body, date);
    fragment.append(article);
  });
  container.replaceChildren(fragment);
})();


// Load only published, approved school gallery images.
(async function loadPublishedSchoolGallery() {
  const grid = document.getElementById("publicGalleryGrid");
  if (!grid || !window.supabase?.createClient ||
      !window.SCHOOL_SUPABASE_URL || !window.SCHOOL_SUPABASE_ANON_KEY) return;
  const client = window.supabase.createClient(
    window.SCHOOL_SUPABASE_URL,
    window.SCHOOL_SUPABASE_ANON_KEY
  );
  const { data, error } = await client.from("school_gallery")
    .select("id,title,caption,storage_path,created_at")
    .eq("is_published", true)
    .order("created_at", { ascending: false })
    .limit(30);
  grid.replaceChildren();
  if (error || !data?.length) {
    const empty = document.createElement("div");
    empty.className = "gallery-loading";
    empty.textContent = error
      ? "تعذر تحميل صور المدرسة حاليًا."
      : "لا توجد صور منشورة حاليًا. ستظهر الصور المعتمدة هنا.";
    grid.append(empty);
    if (error) console.error("School gallery could not be loaded:", error);
    return;
  }
  data.forEach(item => {
    const card = document.createElement("article");
    card.className = "gallery-tile";
    const image = document.createElement("img");
    image.className = "gallery-photo";
    image.src = client.storage.from("school-gallery").getPublicUrl(item.storage_path).data.publicUrl;
    image.alt = item.title;
    image.loading = "lazy";
    const caption = document.createElement("div");
    caption.className = "gallery-caption";
    const title = document.createElement("b");
    title.textContent = item.title;
    const description = document.createElement("small");
    description.textContent = item.caption || new Date(item.created_at).toLocaleDateString("ar-EG");
    caption.append(title, description);
    card.append(image, caption);
    grid.append(card);
  });
})();


// Exact-name and seat-number lookup through a rate-limited server endpoint.
(function setupPublicResultLookup() {
  const form = document.getElementById("publicResultForm");
  if (!form) return;
  const status = document.getElementById("publicResultStatus");
  const output = document.getElementById("publicResultOutput");
  const setStatus = (message, error = false) => {
    status.textContent = message;
    status.dataset.error = error ? "true" : "false";
  };
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    const name = document.getElementById("resultStudentName").value.trim().replace(/\s+/g," ");
    const seat = document.getElementById("resultSeatNumber").value.trim();
    if (name.length < 4 || seat.length < 2) return setStatus("أدخل الاسم الكامل ورقم الجلوس.", true);
    button.disabled = true;
    output.hidden = true;
    output.replaceChildren();
    setStatus("جارٍ البحث عن النتيجة…");
    try {
      const response = await fetch(window.SCHOOL_SUPABASE_URL + "/functions/v1/lookup-school-result", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": window.SCHOOL_SUPABASE_ANON_KEY
        },
        body: JSON.stringify({ name, seat_number: seat })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "تعذر العثور على نتيجة مطابقة.");
      const result = payload.result;
      const card = document.createElement("article");
      card.className = "result-card";
      const heading = document.createElement("h3");
      heading.textContent = "نتيجة الطالب";
      const meta = document.createElement("p");
      meta.textContent = (result.grade || "الصف غير محدد") + " • العام الدراسي " + (result.academic_year || "—");
      const total = document.createElement("strong");
      total.textContent = "المجموع: " + (result.total ?? "—") + " من " + (result.max_total ?? "—");
      card.append(heading, meta, total);
      if (result.details && typeof result.details === "object") {
        const list = document.createElement("dl");
        list.className = "result-subjects";
        Object.entries(result.details).forEach(([subject, mark]) => {
          const term = document.createElement("dt"); term.textContent = subject;
          const value = document.createElement("dd"); value.textContent = String(mark);
          list.append(term,value);
        });
        card.append(list);
      }
      output.append(card);
      output.hidden = false;
      setStatus("تم العثور على نتيجة مطابقة.");
    } catch (error) {
      setStatus(error.message || "حدث خطأ أثناء البحث. حاول مرة أخرى.", true);
    } finally {
      button.disabled = false;
    }
  });
})();


// Public school portal data: calendar, timetable, library, teachers, union and contacts.
(async function loadPublicSchoolModules() {
  if (!window.supabase?.createClient || !window.SCHOOL_SUPABASE_URL || !window.SCHOOL_SUPABASE_ANON_KEY) return;
  const db = window.supabase.createClient(window.SCHOOL_SUPABASE_URL,window.SCHOOL_SUPABASE_ANON_KEY);
  const node = (tag, cls, value) => { const el=document.createElement(tag); if(cls)el.className=cls; if(value!==undefined)el.textContent=value; return el; };
  const showEmpty = (target,message) => { if(target){target.replaceChildren(node("div","public-data-empty",message));} };
  const safeDate = value => value ? new Date(value).toLocaleString("ar-EG",{dateStyle:"medium",timeStyle:"short"}) : "لم يحدد الموعد";

  const settingsTarget = await db.from("school_settings").select("school_name,official_email,whatsapp,facebook_url,address,study_hours,principal_name,vice_principal_name,description").eq("id",true).maybeSingle();
  if(settingsTarget.data){
    const s=settingsTarget.data;
    const emailLink=document.getElementById("schoolEmailLink");
    const emailText=document.getElementById("schoolEmailText");
    const waLink=document.getElementById("schoolWhatsappLink");
    const waText=document.getElementById("schoolWhatsappText");
    const fbLink=document.getElementById("schoolFacebookLink");
    if(emailLink&&s.official_email){emailLink.href="mailto:"+s.official_email;if(emailText)emailText.textContent=s.official_email;}
    if(waLink&&s.whatsapp){const digits=s.whatsapp.replace(/\D/g,"");waLink.href="https://wa.me/20"+digits.replace(/^0/,"");if(waText)waText.textContent=s.whatsapp;}
    if(fbLink&&s.facebook_url)fbLink.href=s.facebook_url;
    if(s.description){const about=document.querySelector("#about .about-copy p");if(about)about.textContent=s.description;}
    const principal=document.getElementById("schoolPrincipalName");if(principal&&s.principal_name)principal.textContent=s.principal_name;
    const vice=document.getElementById("schoolVicePrincipalName");if(vice&&s.vice_principal_name)vice.textContent=s.vice_principal_name;
    const hours=document.getElementById("schoolStudyHours");if(hours&&s.study_hours)hours.textContent=s.study_hours;
  }

  const eventsTarget=document.getElementById("publicEvents");
  if(eventsTarget){
    const {data,error}=await db.from("school_events").select("id,event_type,title,description,starts_at,ends_at,location,external_url").eq("is_published",true).order("starts_at",{ascending:true}).limit(30);
    if(error||!data?.length){showEmpty(eventsTarget,error?"تعذر تحميل المواعيد حاليًا.":"لا توجد مواعيد أو فعاليات منشورة حاليًا.");}
    else{
      eventsTarget.className="public-data-grid";
      eventsTarget.replaceChildren(...data.map(item=>{
        const card=node("article","public-data-card");
        const type=node("small","public-data-type",({exam:"امتحان",activity:"نشاط",meeting:"اجتماع",holiday:"إجازة",other:"موعد"}[item.event_type]||"موعد"));
        const title=node("h3","",item.title);
        const desc=node("p","",item.description||"");
        const date=node("small","public-data-meta",safeDate(item.starts_at));
        card.append(type,title,desc,date);
        if(item.location)card.append(node("small","public-data-meta","المكان: "+item.location));
        if(item.external_url){const link=node("a","module-open","تفاصيل إضافية");link.href=item.external_url;link.target="_blank";link.rel="noopener noreferrer";card.append(link);}
        return card;
      }));
    }
  }

  const timetableTarget=document.getElementById("publicTimetable");
  if(timetableTarget){
    const {data,error}=await db.from("school_timetable").select("stage,grade,class_name,weekday,period_number,subject,teacher_name,starts_at,ends_at").eq("is_published",true).order("weekday").order("period_number").limit(200);
    if(error||!data?.length)showEmpty(timetableTarget,error?"تعذر تحميل الجداول حاليًا.":"لا توجد جداول منشورة حاليًا.");
    else{
      const days=["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
      timetableTarget.replaceChildren(...data.map(item=>{
        const card=node("article","public-data-card");
        card.append(node("small","public-data-type",days[item.weekday]||"اليوم"),node("h3","",item.subject));
        card.append(node("p","",((item.grade||"")+(item.class_name?" • الفصل "+item.class_name:"")).trim()));
        card.append(node("small","public-data-meta","الحصة "+item.period_number+(item.starts_at?" • "+String(item.starts_at).slice(0,5):"")+(item.ends_at?" – "+String(item.ends_at).slice(0,5):"")));
        if(item.teacher_name)card.append(node("small","public-data-meta","المعلم: "+item.teacher_name));
        return card;
      }));
    }
  }

  const libraryTarget=document.getElementById("publicLibrary");
  if(libraryTarget){
    const {data,error}=await db.from("school_library").select("title,description,subject,stage,grade,track,resource_type,resource_url,storage_path").eq("is_published",true).order("created_at",{ascending:false}).limit(100);
    if(error||!data?.length)showEmpty(libraryTarget,error?"تعذر تحميل المكتبة حاليًا.":"لا توجد موارد تعليمية منشورة حاليًا.");
    else{
      libraryTarget.replaceChildren(...data.map(item=>{
        const card=node("article","public-data-card");
        card.append(node("small","public-data-type",item.subject||"مورد تعليمي"),node("h3","",item.title));
        card.append(node("p","",item.description||[item.stage,item.grade,item.track].filter(Boolean).join(" • ")));
        const url=item.storage_path?db.storage.from("school-library").getPublicUrl(item.storage_path).data.publicUrl:item.resource_url;
        if(url){const link=node("a","public-resource-link",item.resource_type==="video"?"مشاهدة المورد":"فتح المورد");link.href=url;link.target="_blank";link.rel="noopener noreferrer";card.append(link);}
        return card;
      }));
    }
  }

  const teachersTarget=document.getElementById("publicTeachers");
  if(teachersTarget){
    const {data,error}=await db.from("school_teachers").select("display_name,subject,bio").eq("is_published",true).order("sort_order").limit(100);
    if(error||!data?.length)showEmpty(teachersTarget,error?"تعذر تحميل دليل المعلمين.":"سيظهر دليل المعلمين بعد نشر البيانات المعتمدة.");
    else teachersTarget.replaceChildren(...data.map(item=>{
      const card=node("article","teacher-card");card.append(node("span","","👨‍🏫"));
      const info=node("div","");info.append(node("b","",item.display_name),node("small","",item.subject||""));
      if(item.bio)info.append(node("small","",item.bio));card.append(info);return card;
    }));
  }

  const unionTarget=document.getElementById("publicUnion");
  if(unionTarget){
    const {data,error}=await db.from("school_student_union").select("member_name,committee,role_title,description,academic_year").eq("is_published",true).order("created_at",{ascending:false}).limit(50);
    if(error||!data?.length)showEmpty(unionTarget,error?"تعذر تحميل بيانات اتحاد الطلاب.":"سيتم نشر بيانات اتحاد الطلاب بعد اعتمادها.");
    else unionTarget.replaceChildren(...data.map(item=>{
      const card=node("article","public-data-card");
      card.append(node("small","public-data-type",item.academic_year||"اتحاد الطلاب"),node("h3","",item.committee));
      if(item.member_name)card.append(node("p","",item.member_name+(item.role_title?" • "+item.role_title:"")));
      if(item.description)card.append(node("p","",item.description));
      return card;
    }));
  }
})();


// Lightweight school guidance assistant. It uses verified on-site information only.
(function setupSchoolAssistant(){
  const toggle=document.getElementById("assistantToggle");
  const panel=document.getElementById("assistantPanel");
  if(!toggle||!panel)return;
  const messages=document.getElementById("assistantMessages");
  const input=document.getElementById("assistantInput");
  const answers=[
    {keys:["نتيجة","النتائج","درجات","رقم الجلوس"],text:"للاستعلام عن النتيجة، افتح قسم النتائج واكتب الاسم بالكامل ورقم الجلوس كما هما في سجلات المدرسة.",href:"#results",label:"الانتقال إلى النتائج"},
    {keys:["كتاب","كتب","مكتبة","الكتب الدراسية"],text:"يمكنك فتح المكتبة التعليمية من الموقع، كما يوجد رابط الكتب الرسمية لطلاب البكالوريا ضمن الخدمات التعليمية.",href:"#library",label:"فتح المكتبة التعليمية"},
    {keys:["حساب","تسجيل","دخول","ولي أمر","طالب"],text:"من بوابة الطالب يمكنك إنشاء حساب طالب أو ولي أمر أو معلم. الحسابات الجديدة تنتظر اعتماد إدارة المدرسة.",href:"portal.html",label:"فتح بوابة المدرسة"},
    {keys:["شكوى","اقتراح","رسالة"],text:"أرسل الشكاوى والمقترحات من داخل بوابة المدرسة بعد تسجيل الدخول واعتماد الحساب.",href:"portal.html",label:"فتح بوابة المدرسة"},
    {keys:["جدول","امتحان","موعد","تقويم"],text:"تظهر الجداول والمواعيد بعد اعتمادها ونشرها من إدارة المدرسة.",href:"#timetable",label:"عرض الجداول"},
    {keys:["تواصل","واتساب","بريد","هاتف"],text:"يمكنك التواصل عبر البريد الإلكتروني أو واتساب المدرسة من قسم تواصل معنا.",href:"#contact",label:"قنوات التواصل"},
    {keys:["مدير","المدير","وكيلة","العنوان"],text:"تجد بيانات الإدارة وعنوان المدرسة ومواعيد الدراسة في قسم عن المدرسة، ويمكن مراجعة بيانات التواصل الرسمية.",href:"#about",label:"عن المدرسة"}
  ];
  function addMessage(text,kind="user",link){
    const row=document.createElement("div");row.className=kind==="user"?"assistant-user":"assistant-bot";row.textContent=text;
    messages.append(row);
    if(link){const a=document.createElement("a");a.href=link.href;a.textContent=link.label;a.className="assistant-link";messages.append(a);}
    messages.scrollTop=messages.scrollHeight;
  }
  function answer(question){
    const q=question.toLocaleLowerCase("ar");
    const found=answers.find(item=>item.keys.some(key=>q.includes(key)));
    if(found)addMessage(found.text,"bot",{href:found.href,label:found.label});
    else addMessage("لم أجد إجابة مؤكدة لهذا السؤال في معلومات المدرسة المنشورة. يمكنك التواصل مع المدرسة من قسم التواصل للحصول على رد رسمي.","bot",{href:"#contact",label:"تواصل مع المدرسة"});
  }
  toggle.addEventListener("click",()=>{panel.hidden=!panel.hidden;toggle.setAttribute("aria-expanded",String(!panel.hidden));if(!panel.hidden)input.focus();});
  document.getElementById("assistantClose")?.addEventListener("click",()=>{panel.hidden=true;toggle.setAttribute("aria-expanded","false");});
  document.querySelectorAll("[data-question]").forEach(button=>button.addEventListener("click",()=>{addMessage(button.dataset.question);answer(button.dataset.question);}));
  document.getElementById("assistantForm")?.addEventListener("submit",event=>{event.preventDefault();const question=input.value.trim();if(!question)return;addMessage(question);answer(question);input.value="";});
})();
