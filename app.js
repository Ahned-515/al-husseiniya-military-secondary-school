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

  const ticker=document.getElementById("announcementTickerText");
  if(ticker) ticker.textContent=data[0].title+" — "+data[0].body;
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


// Public visitors receive signed URLs only for published school photos.
(async function loadPublishedSchoolGallery() {
  const grid=document.getElementById("publicGalleryGrid");
  if(!grid||!window.SCHOOL_SUPABASE_URL||!window.SCHOOL_SUPABASE_ANON_KEY)return;
  try{
    const response=await fetch(window.SCHOOL_SUPABASE_URL+"/functions/v1/get-school-gallery",{headers:{apikey:window.SCHOOL_SUPABASE_ANON_KEY}});
    const payload=await response.json();
    grid.replaceChildren();
    if(!response.ok||!payload.items?.length){
      const empty=document.createElement("div");empty.className="gallery-loading";
      empty.textContent=response.ok?"لا توجد صور منشورة حاليًا. ستظهر الصور المعتمدة هنا.":"تعذر تحميل صور المدرسة حاليًا.";
      grid.append(empty);return;
    }
    payload.items.forEach(item=>{
      const card=document.createElement("article");card.className="gallery-tile";
      const image=document.createElement("img");image.className="gallery-photo";
      image.src=item.image_url;image.alt=item.title;image.loading="lazy";
      const caption=document.createElement("div");caption.className="gallery-caption";
      const title=document.createElement("b");title.textContent=item.title;
      const description=document.createElement("small");description.textContent=item.caption||new Date(item.created_at).toLocaleDateString("ar-EG");
      caption.append(title,description);card.append(image,caption);grid.append(card);
    });
  }catch(error){
    const empty=document.createElement("div");empty.className="gallery-loading";empty.textContent="تعذر تحميل صور المدرسة حاليًا.";grid.replaceChildren(empty);
    console.error("School gallery could not be loaded:",error);
  }
})();


// Public school portal data: calendar, timetable, library, teachers, union and contacts.
(async function loadPublicSchoolModules() {
  if (!window.supabase?.createClient || !window.SCHOOL_SUPABASE_URL || !window.SCHOOL_SUPABASE_ANON_KEY) return;
  const db = window.supabase.createClient(window.SCHOOL_SUPABASE_URL,window.SCHOOL_SUPABASE_ANON_KEY);
  const node = (tag, cls, value) => { const el=document.createElement(tag); if(cls)el.className=cls; if(value!==undefined)el.textContent=value; return el; };
  const showEmpty = (target,message) => { if(target){target.replaceChildren(node("div","public-data-empty",message));} };
  const safeDate = value => value ? new Date(value).toLocaleString("ar-EG",{dateStyle:"medium",timeStyle:"short"}) : "لم يحدد الموعد";

  const settingsTarget = await db.from("school_settings").select("school_name,official_email,whatsapp,facebook_url,address,study_hours,principal_name,vice_principal_name,description,logo_url,hero_image_url").eq("id",true).maybeSingle();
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
    if(s.school_name){document.title=s.school_name;const brandText=document.querySelector(".brand > span:last-child");if(brandText?.firstChild)brandText.firstChild.nodeValue=s.school_name;}
    if(s.logo_url){
      document.querySelectorAll(".brand-mark").forEach(mark=>{const logo=document.createElement("img");logo.src=s.logo_url;logo.alt="شعار المدرسة";logo.className="school-brand-image";mark.replaceWith(logo);});
      const favicon=document.getElementById("schoolFavicon");if(favicon)favicon.href=s.logo_url;
    }
    if(s.hero_image_url){
      const hero=document.querySelector(".hero");
      if(hero)hero.style.backgroundImage="url('"+s.hero_image_url.replace(/'/g,"%27")+"')";
      if(hero)hero.style.backgroundSize="cover";
      if(hero)hero.style.backgroundPosition="center";
    }
    if(s.description){const about=document.querySelector("#about .about-copy p");if(about)about.textContent=s.description;}
    const principal=document.getElementById("schoolPrincipalName");if(principal&&s.principal_name)principal.textContent=s.principal_name;
    const vice=document.getElementById("schoolVicePrincipalName");if(vice&&s.vice_principal_name)vice.textContent=s.vice_principal_name;
    const hours=document.getElementById("schoolStudyHours");if(hours&&s.study_hours)hours.textContent=s.study_hours;
    const address=document.getElementById("schoolAddressText");if(address&&s.address)address.textContent=s.address;
  }

  const eventsTarget=document.getElementById("publicEvents");
  const calendarFilters=document.getElementById("calendarFilters");
  if(eventsTarget){
    const {data,error}=await db.from("school_events").select("id,event_type,title,description,starts_at,ends_at,location,external_url").eq("is_published",true).order("starts_at",{ascending:true}).limit(100);
    if(error||!data?.length){
      showEmpty(eventsTarget,error?"تعذر تحميل المواعيد حاليًا.":"لا توجد مواعيد أو فعاليات منشورة حاليًا.");
      if(calendarFilters)calendarFilters.hidden=true;
    }else{
      const labels={exam:"امتحان",activity:"نشاط",meeting:"اجتماع",holiday:"إجازة",other:"موعد"};
      const renderEvents=(filter="all")=>{
        const filtered=filter==="all"?data:data.filter(item=>item.event_type===filter);
        if(!filtered.length){showEmpty(eventsTarget,"لا توجد مواعيد من هذا النوع حاليًا.");return;}
        eventsTarget.className="calendar-events-grid";
        eventsTarget.replaceChildren(...filtered.map(item=>{
          const card=node("article","calendar-event-card event-"+(item.event_type||"other"));
          const type=node("span","calendar-event-type",labels[item.event_type]||"موعد");
          const title=node("h3","",item.title);
          const desc=node("p","",item.description||"لا توجد تفاصيل إضافية.");
          const date=node("time","calendar-event-date",safeDate(item.starts_at));
          if(item.starts_at)date.dateTime=item.starts_at;
          card.append(type,title,desc,date);
          if(item.ends_at)card.append(node("small","calendar-event-meta","حتى: "+safeDate(item.ends_at)));
          if(item.location)card.append(node("small","calendar-event-meta","📍 "+item.location));
          if(item.external_url){const link=node("a","module-open","التفاصيل أو الرابط");link.href=item.external_url;link.target="_blank";link.rel="noopener noreferrer";card.append(link);}
          return card;
        }));
      };
      renderEvents();
      calendarFilters?.querySelectorAll("[data-event-filter]").forEach(button=>{
        button.addEventListener("click",()=>{
          calendarFilters.querySelectorAll("[data-event-filter]").forEach(item=>{
            const active=item===button;
            item.classList.toggle("is-active",active);
            item.setAttribute("aria-pressed",String(active));
          });
          renderEvents(button.dataset.eventFilter||"all");
        });
      });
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
    const {data,error}=await db.from("school_teachers").select("display_name,subject,bio,image_url").eq("is_published",true).order("sort_order").limit(100);
    if(error||!data?.length)showEmpty(teachersTarget,error?"تعذر تحميل دليل المعلمين.":"سيظهر دليل المعلمين بعد نشر البيانات المعتمدة.");
    else teachersTarget.replaceChildren(...data.map(item=>{
      const card=node("article","teacher-card");if(item.image_url){const photo=node("img","teacher-photo");photo.src=item.image_url;photo.alt=item.display_name;photo.loading="lazy";card.append(photo);}else card.append(node("span","","👨‍🏫"));
      const info=node("div","");info.append(node("b","",item.display_name),node("small","",item.subject||""));
      if(item.bio)info.append(node("small","",item.bio));card.append(info);return card;
    }));
  }

  const managedTarget=document.getElementById("publicManagedContent");
  if(managedTarget){
    const {data,error}=await db.from("school_content").select("slug,title,body,sort_order").eq("is_published",true).order("sort_order").limit(50);
    if(!error&&data?.length){
      document.getElementById("managedContentSection").hidden=false;
      managedTarget.replaceChildren(...data.map(item=>{
        const card=node("article","public-data-card");
        card.append(node("h3","",item.title),node("p","",item.body));
        return card;
      }));
    }
  }

  const unionTarget=document.getElementById("publicUnion");
  if(unionTarget){
    const {data,error}=await db.from("school_student_union").select("member_name,committee,role_title,description,image_url,academic_year").eq("is_published",true).order("created_at",{ascending:false}).limit(50);
    if(error||!data?.length)showEmpty(unionTarget,error?"تعذر تحميل بيانات اتحاد الطلاب.":"سيتم نشر بيانات اتحاد الطلاب بعد اعتمادها.");
    else unionTarget.replaceChildren(...data.map(item=>{
      const card=node("article","public-data-card");
      if(item.image_url){const photo=node("img","union-member-photo");photo.src=item.image_url;photo.alt=item.member_name||item.committee;photo.loading="lazy";card.append(photo);}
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


// Installable web app support.
(function setupSchoolInstall(){
  const button=document.getElementById("installBtn");
  if(!button)return;
  let installPrompt=null;
  const standalone=window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true;
  if(standalone){button.hidden=true;return;}
  window.addEventListener("beforeinstallprompt",event=>{
    event.preventDefault();installPrompt=event;button.hidden=false;
  });
  button.addEventListener("click",async()=>{
    if(installPrompt){
      installPrompt.prompt();
      const choice=await installPrompt.userChoice;
      installPrompt=null;
      if(choice?.outcome==="accepted")button.hidden=true;
    }else{
      alert("لتثبيت الموقع: افتح قائمة المتصفح ⋮ ثم اختر «إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق» إذا ظهر الخيار.");
    }
  });
  window.addEventListener("appinstalled",()=>{button.hidden=true;});
  if("serviceWorker" in navigator){
    window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(error=>console.warn("Offline support unavailable:",error)));
  }
})();

// Arabic/English interface toggle for navigation and main page headings.
(function setupSchoolLanguage(){
  const button=document.getElementById("languageBtn");
  if(!button)return;
  const navEnglish={
    "#about":"About","#services":"Services","#teachers":"Teachers","#calendar":"Calendar",
    "#notifications":"Notifications","#militaryArchive":"Military Archive","#student-corner":"Student Corner","#faq":"FAQ","#activities":"Activities","#gallery":"Gallery",
    "#news":"News","#timetable":"Timetable","#library":"Library","#results":"Results",
    "portal.html":"Student Portal","#contact":"Contact"
  };
  const textMap={
    "مدرسة الحسينية الثانوية العسكرية":"Husseiniya Military Secondary School",
    "انضباط • وطن • علم":"Discipline • Nation • Knowledge",
    "معًا نصنع جيلًا":"Together We Build a Generation",
    "يؤمن بالعلم والانضباط":"Driven by Knowledge and Discipline",
    "أهلًا بكم في الموقع الإلكتروني لمدرسة الحسينية الثانوية العسكرية؛ نافذتكم لمتابعة الخدمات التعليمية وأخبار المدرسة وروابط المنصات الرسمية.":"Welcome to the official school portal for educational services, school news and official learning platforms.",
    "استكشف الخدمات":"Explore Services","تعرّف على المدرسة":"About the School",
    "مدرستنا… بيئة للتعلم والتميز":"Our School — A Place to Learn and Excel",
    "الخدمات والمنصات الإلكترونية":"Educational Services & Platforms",
    "هيئة التدريس":"Teaching Staff","التقويم المدرسي":"School Calendar",
    "ركن الطالب":"Student Corner","الأسئلة الشائعة":"Frequently Asked Questions",
    "مساحات للمعرفة والمشاركة":"Learning and Participation",
    "معرض الصور والفعاليات":"Photo Gallery and Events",
    "الأخبار والإعلانات":"News and Announcements",
    "الجداول الدراسية":"Class Timetable","المكتبة التعليمية":"Learning Library",
    "الاستعلام عن النتائج":"Check Student Results",
    "تواصل مع المدرسة":"Contact the School",
    "من نحن":"About Us","بوابتك التعليمية":"Learning Portal",
    "مواعيد المدرسة":"School Dates","ذاكرة المدرسة":"School Memories",
    "ابقَ على اطلاع":"Stay Updated","خدمات إلكترونية":"Online Service",
    "مصادر التعلم":"Learning Resources","تنظيم الحصص":"Class Schedule"
  };
  function setLanguage(lang){
    const english=lang==="en";
    document.documentElement.lang=english?"en":"ar";
    document.documentElement.dir=english?"ltr":"rtl";
    document.body.classList.toggle("english-mode",english);
    button.textContent=english?"عربي":"EN";
    button.title=english?"التبديل إلى العربية":"Switch to English";
    document.querySelectorAll("#nav a").forEach(link=>{
      const key=link.getAttribute("href");
      if(!link.dataset.arLabel)link.dataset.arLabel=link.textContent.trim();
      link.textContent=english?(navEnglish[key]||link.dataset.arLabel):link.dataset.arLabel;
    });
    Object.entries(textMap).forEach(([arabic,englishText])=>{
      document.querySelectorAll("h1,h2,h3,p,a,b,span,small,button,strong").forEach(el=>{
        if(el.closest("#nav"))return;
        if(el.children.length===0){
          if(!el.dataset.arText)el.dataset.arText=el.textContent;
          if(english&&el.dataset.arText===arabic)el.textContent=englishText;
          else if(!english&&el.dataset.arText)el.textContent=el.dataset.arText;
        }
      });
    });
    const resultName=document.getElementById("resultStudentName");
    const resultSeat=document.getElementById("resultSeatNumber");
    if(resultName)resultName.placeholder=english?"Full student name":"الاسم كما في كشف المدرسة";
    if(resultSeat)resultSeat.placeholder=english?"Seat number":"رقم الجلوس";
    try{localStorage.setItem("school-language",lang)}catch{}
  }
  button.addEventListener("click",()=>setLanguage(document.documentElement.lang==="ar"?"en":"ar"));
  let saved="ar";try{saved=localStorage.getItem("school-language")||"ar"}catch{}
  if(saved==="en")setLanguage("en");
})();


// Public student resources: approved honors, homework and reviewed practice questions.
(async function loadStudentResources(){
 if(!window.supabase?.createClient||!window.SCHOOL_SUPABASE_URL||!window.SCHOOL_SUPABASE_ANON_KEY)return;
 const db=window.supabase.createClient(window.SCHOOL_SUPABASE_URL,window.SCHOOL_SUPABASE_ANON_KEY);
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 async function fetchPublished(table,columns,order="created_at"){
  const {data,error}=await db.from(table).select(columns).eq("is_published",true).order(order,{ascending:false}).limit(60);
  return {data,error};
 }
 function empty(target,message){target.replaceChildren(el("div","public-data-empty",message));}
 const honors=document.getElementById("publicHonors");
 if(honors){
  const {data,error}=await fetchPublished("school_honors","student_name,grade,achievement,academic_year,sort_order","sort_order");
  if(error||!data?.length) empty(honors,error?"تعذر تحميل لوحة الشرف حاليًا.":"سيتم عرض أسماء المتفوقين بعد اعتمادها من إدارة المدرسة.");
  else honors.replaceChildren(...data.map(x=>{
   const c=el("article","public-data-card honor-card");
   c.append(el("span","honor-medal","🏆"),el("small","public-data-type","لوحة شرف المتفوقين"),el("h3","",x.student_name),el("p","",x.achievement||"إنجاز متميز يستحق التقدير"),el("small","public-data-meta",[x.grade,x.academic_year].filter(Boolean).join(" • ")));
   return c;
  }));
 }
 const homework=document.getElementById("publicHomework");
 if(homework){
  const {data,error}=await fetchPublished("school_homework","title,description,subject,grade,class_name,due_at,resource_url,created_at");
  if(error||!data?.length) empty(homework,error?"تعذر تحميل الواجبات حاليًا.":"لا توجد واجبات منشورة حاليًا.");
  else homework.replaceChildren(...data.map(x=>{
   const c=el("article","public-data-card homework-card");
   c.append(el("small","public-data-type","📚 "+(x.subject||"واجب مدرسي")),el("h3","",x.title),el("p","",x.description||"تفاصيل الواجب ستُعلن من خلال المعلم."));
   const meta=[x.grade,x.class_name].filter(Boolean);
   if(x.due_at){
    const due=new Date(x.due_at), valid=!Number.isNaN(due.getTime());
    if(valid){meta.push("موعد التسليم: "+due.toLocaleString("ar-EG",{dateStyle:"medium",timeStyle:"short"}));c.append(el("span",due.getTime()<Date.now()?"homework-due overdue":"homework-due",due.getTime()<Date.now()?"انتهى موعد التسليم":"موعد التسليم: "+due.toLocaleDateString("ar-EG")));}
   }
   if(meta.length)c.append(el("small","public-data-meta",meta.join(" • ")));
   if(x.resource_url){try{const u=new URL(x.resource_url);if(["https:","http:"].includes(u.protocol)){const a=el("a","public-resource-link","📎 فتح المرفق أو الشرح");a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";c.append(a);}}catch{}}
   return c;
  }));
 }
 const questions=document.getElementById("publicQuestions");
 if(questions){
  const {data,error}=await fetchPublished("school_published_questions","question,subject,grade,topic,difficulty,options,created_at");
  if(error||!data?.length) empty(questions,error?"تعذر تحميل بنك الأسئلة حاليًا.":"سيتم نشر الأسئلة بعد مراجعتها واعتمادها.");
  else questions.replaceChildren(...data.map((x,index)=>{
   const c=el("article","public-data-card question-card");
   const level={easy:"سهل",medium:"متوسط",hard:"صعب"}[x.difficulty]||"تدريب";
   c.append(el("small","public-data-type","📝 "+(x.subject||"مادة دراسية")),el("span","question-level level-"+(x.difficulty||"medium"),level),el("h3","",("سؤال "+(index+1)+": ")+(x.question||"")));
   const meta=[x.grade,x.topic].filter(Boolean);if(meta.length)c.append(el("small","public-data-meta",meta.join(" • ")));
   const choices=el("div","question-options");
   (Array.isArray(x.options)?x.options:[]).forEach((v,i)=>{const option=el("div","question-option");option.append(el("b","",String.fromCharCode(65+i)),el("span","",String(v)));choices.append(option);});
   if(choices.childElementCount)c.append(choices);
   c.append(el("small","question-note","اختر إجابتك وراجعها مع معلمك."));
   return c;
  }));
 }
})();;
