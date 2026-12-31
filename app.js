// Deployment refresh: public visibility and result-download controls are live.
const year = document.getElementById('year');
if (year) year.textContent = new Date().getFullYear();

const menuBtn = document.getElementById('menuBtn');
const nav = document.getElementById('nav');
let drawerBackdrop = document.querySelector('.section-drawer-backdrop');

function closeSchoolDrawer() {
  if (!nav || !menuBtn) return;
  nav.classList.remove('open');
  if (drawerBackdrop) drawerBackdrop.classList.remove('visible');
  menuBtn.setAttribute('aria-expanded', 'false');
  menuBtn.setAttribute('aria-label', 'فتح قائمة الأقسام');
  menuBtn.textContent = '☰';
  document.body.classList.remove('drawer-open');
}

function openSchoolDrawer() {
  if (!nav || !menuBtn) return;
  nav.classList.add('open');
  if (drawerBackdrop) drawerBackdrop.classList.add('visible');
  menuBtn.setAttribute('aria-expanded', 'true');
  menuBtn.setAttribute('aria-label', 'إغلاق قائمة الأقسام');
  menuBtn.textContent = '×';
  document.body.classList.add('drawer-open');
}

if (menuBtn && nav) {
  if (!drawerBackdrop) {
    drawerBackdrop = document.createElement('button');
    drawerBackdrop.type = 'button';
    drawerBackdrop.className = 'section-drawer-backdrop';
    drawerBackdrop.setAttribute('aria-label', 'إغلاق قائمة الأقسام');
    drawerBackdrop.setAttribute('tabindex', '-1');
    document.body.appendChild(drawerBackdrop);
  }

  let drawerHeading = nav.querySelector('.section-drawer-heading');
  if (!drawerHeading) {
    drawerHeading = document.createElement('div');
    drawerHeading.className = 'section-drawer-heading';
    const drawerTitle = document.createElement('strong');
    drawerTitle.textContent = 'أقسام المدرسة';
    const drawerClose = document.createElement('button');
    drawerClose.type = 'button';
    drawerClose.className = 'section-drawer-close';
    drawerClose.setAttribute('aria-label', 'إغلاق قائمة الأقسام');
    drawerClose.textContent = '×';
    drawerHeading.append(drawerTitle, drawerClose);
    nav.prepend(drawerHeading);
    drawerClose.addEventListener('click', closeSchoolDrawer);
  }

  menuBtn.type = 'button';
  menuBtn.setAttribute('aria-controls', 'nav');
  menuBtn.setAttribute('aria-expanded', 'false');
  menuBtn.setAttribute('aria-label', 'فتح قائمة الأقسام');
  menuBtn.addEventListener('click', () => {
    if (nav.classList.contains('open')) closeSchoolDrawer();
    else openSchoolDrawer();
  });
  drawerBackdrop.addEventListener('click', closeSchoolDrawer);
  nav.querySelectorAll('a').forEach(link => link.addEventListener('click', closeSchoolDrawer));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('open')) {
      closeSchoolDrawer();
      menuBtn.focus();
    }
  });
}

const currentPage = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
if (nav) {
  nav.querySelectorAll('a[href]').forEach(link => {
    const target = (link.getAttribute('href') || '').split('#')[0].toLowerCase();
    if (target === currentPage || (currentPage === '' && target === 'index.html')) {
      link.classList.add('is-current');
      link.setAttribute('aria-current', 'page');
    }
  });
}

const themeBtn = document.getElementById('themeBtn');
const drawerHeadingForTheme = nav && nav.querySelector('.section-drawer-heading');
if (themeBtn && drawerHeadingForTheme) {
  themeBtn.classList.add('drawer-theme-btn');
  themeBtn.setAttribute('aria-label', 'تغيير المظهر');
  drawerHeadingForTheme.insertBefore(themeBtn, drawerHeadingForTheme.querySelector('.section-drawer-close'));
}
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



// Load only approved public announcements from the school database.
(async function loadPublishedSchoolNews() {
  const container = document.getElementById('newsList') || document.getElementById('homeNewsList');
  if (!container) return;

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

  if (!window.supabase?.createClient ||
      !window.SCHOOL_SUPABASE_URL || !window.SCHOOL_SUPABASE_ANON_KEY) {
    showMessage(
      'الأخبار غير متاحة مؤقتًا',
      'تعذر تهيئة خدمة الأخبار الآن. يرجى إعادة تحميل الصفحة بعد قليل.'
    );
    return;
  }

  let client;
  try {
    client = window.supabase.createClient(
      window.SCHOOL_SUPABASE_URL,
      window.SCHOOL_SUPABASE_ANON_KEY
    );
  } catch (initializationError) {
    console.error('School news service could not be initialized:', initializationError);
    showMessage(
      'الأخبار غير متاحة مؤقتًا',
      'حدثت مشكلة أثناء تشغيل خدمة الأخبار. يرجى المحاولة مرة أخرى لاحقًا.'
    );
    return;
  }

  const { data, error } = await client
    .from('school_news')
    .select('id,title,body,created_at')
    .eq('is_published', true)
    .order('created_at', { ascending: false })
    .limit(container.id === 'homeNewsList' ? 3 : 20);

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
      const mediaUrl=item.media_url||item.image_url||"";
      let media;
      if(item.media_type==="video"){
        media=document.createElement("video");media.className="gallery-photo gallery-video";
        media.src=mediaUrl;media.controls=true;media.preload="metadata";media.playsInline=true;
        media.setAttribute("aria-label",item.title||"فيديو من أنشطة المدرسة");
      }else{
        const fullImageUrl=item.image_url||mediaUrl;
        media=document.createElement("img");media.className="gallery-photo zoomable-school-photo";
        media.dataset.fullImage=fullImageUrl;media.src=mediaUrl;media.alt=item.title||"صورة من المدرسة";media.loading="lazy";media.decoding="async";
        media.addEventListener("error",()=>{
          if(media.src!==fullImageUrl && !media.dataset.originalFallback){
            media.dataset.originalFallback="true";
            media.src=fullImageUrl;
          }
        },{once:true});
      }
      const caption=document.createElement("div");caption.className="gallery-caption";
      const title=document.createElement("b");title.textContent=item.title||"وسائط المدرسة";
      const description=document.createElement("small");description.textContent=item.caption||new Date(item.created_at).toLocaleDateString("ar-EG");
      caption.append(title,description);card.append(media,caption);grid.append(card);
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
  const settingsPromise = db.from("school_public_settings").select("school_name,official_email,facebook_url,address,study_hours,principal_name,vice_principal_name,military_commander_name,description,logo_url,hero_image_url,manager_image_url,military_commander_image_url,director_general_name,director_general_image_url,directorate_female_deputy_name,directorate_female_deputy_image_url,directorate_male_deputy_name,directorate_male_deputy_image_url,vice_principal_image_url").eq("id",true).maybeSingle();
  settingsPromise.then(({data})=>{
    const url=data?.hero_image_url;
    const photo=document.getElementById("officialSchoolHeroImage");
    const placeholder=document.getElementById("officialSchoolHeroPlaceholder");
    if(!url||!photo)return;
    photo.loading="eager";
    photo.fetchPriority="high";
    photo.decoding="async";
    photo.addEventListener("load",()=>{
      photo.hidden=false;
      if(placeholder)placeholder.hidden=true;
    },{once:true});
    photo.addEventListener("error",()=>{
      photo.hidden=true;
      if(placeholder)placeholder.hidden=false;
    },{once:true});
    photo.src=url;
    if(photo.complete&&photo.naturalWidth){
      photo.hidden=false;
      if(placeholder)placeholder.hidden=true;
    }
  }).catch(error=>console.warn("Homepage hero image settings unavailable:",error));
  const node = (tag, cls, value) => { const el=document.createElement(tag); if(cls)el.className=cls; if(value!==undefined)el.textContent=value; return el; };
  const showEmpty = (target,message) => { if(target){target.replaceChildren(node("div","public-data-empty",message));} };
  const safeDate = value => value ? new Date(value).toLocaleString("ar-EG",{dateStyle:"medium",timeStyle:"short"}) : "لم يحدد الموعد";

  const sectionRows = await db.from("school_site_sections").select("section_key,page_path,is_visible");
  if(!sectionRows.error && sectionRows.data){
    const currentPage=(window.location.pathname.split("/").pop()||"index.html").toLowerCase();
    const homeSelectors={
      home_intro:".home-intro",home_services:".home-services-section",school_life:".school-life-section",
      school_leadership:".school-leadership-section",education_links:".education-links-section",
      student_gateway:".student-gateway-section",home_news:".home-news-section"
    };
    sectionRows.data.forEach(section=>{
      if(section.is_visible)return;
      if(section.page_path==="index.html" && currentPage==="index.html"){
        const target=document.querySelector(homeSelectors[section.section_key]||"");
        if(target)target.hidden=true;
      }else if(section.page_path===currentPage && currentPage!=="index.html"){
        document.querySelectorAll("main .section").forEach(target=>target.hidden=true);
      }
      document.querySelectorAll("#nav a").forEach(link=>{
        const href=(link.getAttribute("href")||"").split("#")[0];
        if(section.page_path!=="index.html" && href===section.page_path)link.hidden=true;
      });
    });
  }

  const publicResultForm=document.getElementById("publicResultForm");
  if(publicResultForm){
    const nameInput=document.getElementById("resultStudentName");
    const seatInput=document.getElementById("resultSeatNumber");
    const statusBox=document.getElementById("publicResultStatus");
    const output=document.getElementById("publicResultOutput");
    publicResultForm.addEventListener("submit",async event=>{
      event.preventDefault();
      const studentName=nameInput.value.trim();
      const seatNumber=seatInput.value.trim();
      const button=publicResultForm.querySelector('button[type="submit"]');
      output.hidden=true;output.replaceChildren();
      button.disabled=true;statusBox.textContent="جارٍ البحث عن نتيجتك…";
      const {data,error}=await db.functions.invoke("lookup-school-result",{body:{name:studentName,seat_number:seatNumber}});
      button.disabled=false;
      if(error){
        let message="";
        try{const payload=await error.context?.json();message=payload?.error||payload?.message||"";}catch{}
        statusBox.textContent=message||(error.context?.status===429?"وصلت للحد المؤقت لمحاولات البحث. حاول بعد 10 دقائق.":"تعذر الاستعلام حاليًا. حاول مرة أخرى بعد قليل.");
        return;
      }
      const result=data?.result;
      if(!result){statusBox.textContent=data?.error||"لم يتم العثور على نتيجة مطابقة.";return;}
      statusBox.textContent="تم العثور على نتيجتك بنجاح.";
      const heading=node("div","result-student-heading");
      heading.append(node("span","result-success-badge","✓ نتيجة معتمدة"),node("h3","",result.student_name),node("p","",result.exam_title+" • "+result.academic_year),node("small","","رقم الجلوس: "+result.seat_number));
      const grades=node("div","result-grades-grid");
      const gradeEntries=Object.entries(result.grades||{}).filter(([key,value])=>String(key).trim()&&value!==null&&value!==undefined&&String(value).trim()!=="");
      gradeEntries.forEach(([key,value])=>{
        const item=node("div","result-grade-item");
        item.append(node("span","",key),node("b","",String(value)));
        grades.append(item);
      });
      if(!gradeEntries.length)grades.append(node("p","public-data-empty","لم تُسجل تفاصيل درجات في كشف النتائج."));
      output.append(heading,grades);output.hidden=false;
    });
  }


  const settingsTarget = await settingsPromise;
  if(settingsTarget.data){
    const s=settingsTarget.data;
    const emailLink=document.getElementById("schoolEmailLink");
    const emailText=document.getElementById("schoolEmailText");
    const waLink=document.getElementById("schoolWhatsappLink");
    const waText=document.getElementById("schoolWhatsappText");
    const fbLink=document.getElementById("schoolFacebookLink");
    if(emailLink&&s.official_email){emailLink.href="mailto:"+s.official_email;if(emailText)emailText.textContent=s.official_email;}
    if(waLink){waLink.hidden=true;}
    if(fbLink&&s.facebook_url)fbLink.href=s.facebook_url;
    if(s.school_name){document.title=s.school_name;const brandText=document.querySelector(".brand > span:last-child");if(brandText?.firstChild)brandText.firstChild.nodeValue=s.school_name;}
    if(s.logo_url){
      document.querySelectorAll(".brand-mark").forEach(mark=>{const logo=document.createElement("img");logo.src=s.logo_url;logo.alt="شعار المدرسة";logo.className="school-brand-image";mark.replaceWith(logo);});
      const favicon=document.getElementById("schoolFavicon");if(favicon)favicon.href=s.logo_url;
    }
    if(s.hero_image_url&&!document.getElementById("officialSchoolHeroImage")){
      const hero=document.querySelector(".hero");
      if(hero){
        hero.style.backgroundImage="url('"+s.hero_image_url.replace(/'/g,"%27")+"')";
        hero.style.backgroundSize="cover";
        hero.style.backgroundPosition="center";
      }
    }
    if(s.description){const about=document.querySelector("#about .about-copy p");if(about)about.textContent=s.description;}
    const principal=document.getElementById("schoolPrincipalName");if(principal&&s.principal_name)principal.textContent=s.principal_name;
    const leadership=[
      {key:"directorGeneral",name:s.director_general_name,image:s.director_general_image_url},
      {key:"directorateFemaleDeputy",name:s.directorate_female_deputy_name,image:s.directorate_female_deputy_image_url},
      {key:"directorateMaleDeputy",name:s.directorate_male_deputy_name,image:s.directorate_male_deputy_image_url},
      {key:"schoolPrincipal",name:s.principal_name,image:s.manager_image_url},
      {key:"militaryCommander",name:s.military_commander_name,image:s.military_commander_image_url},
      {key:"schoolVicePrincipal",name:s.vice_principal_name,image:s.vice_principal_image_url}
    ];
    leadership.forEach(person=>{
      const name=document.getElementById(person.key+"Name");
      if(name&&person.name)name.textContent=person.name;
      const photo=document.getElementById(person.key+"Photo");
      const placeholder=document.getElementById(person.key+"PhotoPlaceholder");
      if(photo&&person.image){photo.decoding="async";photo.src=person.image;photo.hidden=false;if(placeholder)placeholder.hidden=true;}
    });
    const managerName=document.getElementById("managerDisplayName");if(managerName&&s.principal_name)managerName.textContent=s.principal_name;
    const commanderName=document.getElementById("commanderDisplayName");if(commanderName&&s.military_commander_name)commanderName.textContent=s.military_commander_name;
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
    if(error||!data?.length)showEmpty(teachersTarget,error?"تعذر تحميل دليل هيئة التدريس.":"سيظهر دليل هيئة التدريس بعد نشر البيانات المعتمدة.");
    else{
      const search=document.getElementById("teacherSearch");
      const categoryButtons=[...document.querySelectorAll("[data-teacher-category]")];
      const count=document.getElementById("teacherResultsCount");
      const categoryRules={
        arabic:["عربي","اللغة العربية","لغة عربية"],
        math:["رياضيات","الرياضيات","حساب"],
        physics:["فيزياء","الفيزياء"],
        chemistry:["كيمياء","الكيمياء"],
        biology:["أحياء","احياء","علوم الحياة","بيولوجي"],
        english:["إنجليزي","انجليزي","الإنجليزية","الانجليزية","english"],
        french:["فرنساوي","فرنسي","الفرنسية","فرنسا"],
        history:["تاريخ","التاريخ","دراسات تاريخية"],
        programming:["برمجة","البرمجة","حاسب","كمبيوتر","computer","programming"],
        "student-affairs":["شؤون الطلاب","شئون الطلاب","شؤون الطلبة","شئون الطلبة"],
        specialists:["أخصائي","اخصائي","أخصائية","اخصائية","أخصائيون","الأخصائيون"]
      };
      const categoryNames={
        arabic:"اللغة العربية",math:"الرياضيات",physics:"الفيزياء",chemistry:"الكيمياء",biology:"الأحياء",
        english:"اللغة الإنجليزية",french:"اللغة الفرنسية",history:"التاريخ",programming:"البرمجة",
        "student-affairs":"شؤون الطلاب",specialists:"الأخصائيون"
      };
      const classify=item=>{
        const subject=(item.subject||"").trim().toLocaleLowerCase("ar");
        for(const [key,terms] of Object.entries(categoryRules)){
          if(terms.some(term=>subject.includes(term.toLocaleLowerCase("ar"))))return key;
        }
        return "other";
      };
      let activeCategory="all";
      const cards=data.map(item=>{
        const card=node("article","teacher-card");
        card.dataset.teacherName=(item.display_name||"").toLocaleLowerCase("ar");
        card.dataset.teacherCategory=classify(item);
        if(item.image_url){const photo=node("img","teacher-photo zoomable-school-photo");photo.src=item.image_url;photo.dataset.fullImage=item.image_url;photo.alt=item.display_name;photo.loading="lazy";photo.decoding="async";card.append(photo);}
        else card.append(node("span","","👨‍🏫"));
        const info=node("div","");info.append(node("b","",item.display_name),node("small","",categoryNames[card.dataset.teacherCategory]||item.subject||"غير محدد"));
        if(item.bio)info.append(node("small","",item.bio));card.append(info);return card;
      });
      teachersTarget.replaceChildren(...cards);
      const applyTeacherFilters=()=>{
        const term=(search?.value||"").trim().toLocaleLowerCase("ar");
        let visible=0;
        cards.forEach(card=>{
          const show=card.dataset.teacherName.includes(term)&&(activeCategory==="all"||card.dataset.teacherCategory===activeCategory);
          card.hidden=!show;if(show)visible++;
        });
        if(count)count.textContent="عرض "+visible+" من "+cards.length+" عضو";
        let empty=teachersTarget.querySelector(".teacher-filter-empty");
        if(!visible){
          if(!empty){empty=node("div","teacher-filter-empty","لا توجد أسماء في هذا القسم حاليًا أو لا توجد نتائج مطابقة للبحث.");teachersTarget.append(empty);}
        }else if(empty)empty.remove();
      };
      categoryButtons.forEach(button=>button.addEventListener("click",()=>{
        activeCategory=button.dataset.teacherCategory;
        categoryButtons.forEach(item=>{const active=item===button;item.classList.toggle("active",active);item.setAttribute("aria-pressed",String(active));});
        applyTeacherFilters();
      }));
      search?.addEventListener("input",applyTeacherFilters);
      applyTeacherFilters();
    }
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

  const honorsTarget=document.getElementById("publicHonors");
  if(honorsTarget){
    const {data,error}=await db.from("school_honors").select("student_name,grade,achievement,academic_year,image_url").eq("is_published",true).order("sort_order",{ascending:true}).order("created_at",{ascending:false}).limit(100);
    if(error||!data?.length)showEmpty(honorsTarget,error?"تعذر تحميل لوحة الشرف حاليًا.":"سيتم عرض أسماء وصور المتفوقين بعد اعتمادها من إدارة المدرسة.");
    else honorsTarget.replaceChildren(...data.map(item=>{
      const card=node("article","public-data-card honor-card");
      if(item.image_url){
        const photo=node("img","honor-photo zoomable-school-photo");
        photo.src=item.image_url;photo.dataset.fullImage=item.image_url;photo.alt="صورة الطالب "+item.student_name;photo.loading="lazy";photo.decoding="async";card.append(photo);
      }else{
        const avatar=node("div","honor-photo honor-placeholder","🏅");avatar.setAttribute("aria-hidden","true");card.append(avatar);
      }
      card.append(node("small","public-data-type",item.academic_year||"لوحة الشرف"));
      card.append(node("h3","",item.student_name));
      if(item.grade)card.append(node("p","",item.grade));
      if(item.achievement)card.append(node("p","",item.achievement));
      return card;
    }));
  }

  const unionTarget=document.getElementById("publicUnion");
  if(unionTarget){
    const {data,error}=await db.from("school_student_union").select("member_name,committee,role_title,description,image_url,academic_year").eq("is_published",true).order("created_at",{ascending:false}).limit(100);
    if(error||!data?.length)showEmpty(unionTarget,error?"تعذر تحميل بيانات اتحاد الطلاب.":"سيتم نشر بيانات اتحاد الطلاب بعد اعتمادها.");
    else{
      const groups=new Map();
      data.forEach(item=>{
        const key=(item.committee||"لجان الاتحاد").trim();
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push(item);
      });
      const sections=[];
      groups.forEach((members,committee)=>{
        const group=node("section","union-committee-group");
        group.append(node("h3","union-committee-title",committee));
        const cards=node("div","union-committee-members");
        members.forEach(item=>{
          const card=node("article","public-data-card union-person-card");
          if(item.image_url){
            const photo=node("img","union-member-photo zoomable-school-photo");
            photo.src=item.image_url;photo.dataset.fullImage=item.image_url;photo.alt=item.member_name||committee;photo.loading="lazy";photo.decoding="async";card.append(photo);
          }else{
            const avatar=node("div","union-member-placeholder","🎓");avatar.setAttribute("aria-hidden","true");card.append(avatar);
          }
          card.append(node("small","public-data-type",item.academic_year||"اتحاد الطلاب"));
          if(item.member_name)card.append(node("h4","",item.member_name));
          if(item.role_title)card.append(node("p","union-role",item.role_title));
          if(item.description)card.append(node("p","",item.description));
          cards.append(card);
        });
        group.append(cards);sections.push(group);
      });
      unionTarget.replaceChildren(...sections);
    }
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
    {keys:["نتيجة","النتائج","درجات","رقم الجلوس"],text:"للاستعلام عن النتيجة، افتح قسم النتائج واكتب الاسم بالكامل ورقم الجلوس كما هما في سجلات المدرسة.",href:"results.html",label:"الانتقال إلى النتائج"},
    {keys:["كتاب","كتب","مكتبة","الكتب الدراسية"],text:"يمكنك فتح المكتبة التعليمية من الموقع، كما يوجد رابط الكتب الرسمية لطلاب البكالوريا ضمن الخدمات التعليمية.",href:"library.html",label:"فتح المكتبة التعليمية"},
    {keys:["حساب","تسجيل","دخول","ولي أمر","طالب"],text:"من بوابة الطالب يمكنك إنشاء حساب طالب أو ولي أمر أو معلم. الحسابات الجديدة تنتظر اعتماد إدارة المدرسة.",href:"portal.html",label:"فتح بوابة المدرسة"},
    {keys:["شكوى","اقتراح","رسالة"],text:"أرسل الشكاوى والمقترحات من داخل بوابة المدرسة بعد تسجيل الدخول واعتماد الحساب.",href:"portal.html",label:"فتح بوابة المدرسة"},
    {keys:["جدول","امتحان","موعد","تقويم"],text:"تظهر الجداول والمواعيد بعد اعتمادها ونشرها من إدارة المدرسة.",href:"timetable.html",label:"عرض الجداول"},
    {keys:["تواصل","واتساب","بريد","هاتف"],text:"يمكنك التواصل عبر البريد الإلكتروني أو واتساب المدرسة من قسم تواصل معنا.",href:"contact.html",label:"قنوات التواصل"},
    {keys:["مدير","المدير","وكيلة","العنوان"],text:"تجد بيانات الإدارة وعنوان المدرسة ومواعيد الدراسة في قسم عن المدرسة، ويمكن مراجعة بيانات التواصل الرسمية.",href:"about.html",label:"عن المدرسة"}
  ];
  function addMessage(text,kind="user",link){
    const row=document.createElement("div");row.className=kind==="user"?"assistant-user":"assistant-bot";row.textContent=text;
    messages.append(row);
    if(link){const a=document.createElement("a");a.href=link.href;a.textContent=link.label;a.className="assistant-link";messages.append(a);}
    messages.scrollTop=messages.scrollHeight;
  }
  async function answer(question){
    const q=question.toLocaleLowerCase("ar");
    const found=answers.find(item=>item.keys.some(key=>q.includes(key)));
    const pending=document.createElement("p");
    pending.className="assistant-bot";
    pending.textContent="جارٍ إعداد الإجابة...";
    messages.append(pending);
    messages.scrollTop=messages.scrollHeight;
    try{
      const response=await fetch("https://husseiniya-school-assistant.ahmed-hamada-telep.workers.dev/api/chat",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({message:question})
      });
      if(!response.ok)throw new Error("Assistant request failed");
      const data=await response.json();
      if(!data||typeof data.answer!=="string"||!data.answer.trim())throw new Error("Empty assistant response");
      pending.textContent=data.answer.trim();
    }catch(error){
      pending.textContent=found?found.text:"لم أتمكن من الوصول إلى المساعد الذكي الآن. يمكنك التواصل مع المدرسة للحصول على رد رسمي.";
      const href=found?found.href:"contact.html";
      const label=found?found.label:"تواصل مع المدرسة";
      const link=document.createElement("a");
      link.href=href;
      link.textContent=label;
      link.className="assistant-link";
      messages.append(link);
    }
    messages.scrollTop=messages.scrollHeight;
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
    // Keep the current page stable when a new service worker takes control.
    // Updates are checked quietly in the background; no forced page reload.
    window.addEventListener("load",async()=>{
      try{
        const registration = await navigator.serviceWorker.register("./sw.js?v=20261231-stable-background-update-v1",{updateViaCache:"none"});
        registration.update().catch(()=>{});
        window.setInterval(()=>registration.update().catch(()=>{}),30*60*1000);
        let lastVisibleUpdate=Date.now();
        document.addEventListener("visibilitychange",()=>{
          if(document.visibilityState==="visible" && Date.now()-lastVisibleUpdate>=30*60*1000){
            lastVisibleUpdate=Date.now();
            registration.update().catch(()=>{});
          }
        });
      }catch(error){
        console.warn("Offline support unavailable:",error);
      }
    });
  }
})();

// Arabic/English interface toggle for navigation and main page headings.
(function setupSchoolLanguage(){
  const button=document.getElementById("languageBtn");
  if(!button)return;
  const navEnglish={
    "#about":"About","#services":"Services","#teachers":"School Leadership","#calendar":"Calendar",
    "#notifications":"Notifications","#militaryArchive":"Military Archive","#student-corner":"Student Corner","#faq":"FAQ","#activities":"Activities","#gallery":"Gallery",
    "#news":"News","#timetable":"Timetable","#library":"Library","#results":"Results",
    "portal.html":"Student Portal","forum.html":"Student Forum","#contact":"Contact"
  };
  const textMap={
    "مدرسة الحسينية الثانوية العسكرية":"Husseiniya Military Secondary School",
    "المنتدى الطلابي":"Student Forum",
    "انضباط • وطن • علم":"Discipline • Nation • Knowledge",
    "معًا نصنع جيلًا":"Together We Build a Generation",
    "يؤمن بالعلم والانضباط":"Driven by Knowledge and Discipline",
    "أهلًا بكم في الموقع الإلكتروني لمدرسة الحسينية الثانوية العسكرية؛ نافذتكم لمتابعة الخدمات التعليمية وأخبار المدرسة وروابط المنصات الرسمية.":"Welcome to the official school portal for educational services, school news and official learning platforms.",
    "استكشف الخدمات":"Explore Services","تعرّف على المدرسة":"About the School",
    "مدرستنا… بيئة للتعلم والتميز":"Our School — A Place to Learn and Excel",
    "الخدمات والمنصات الإلكترونية":"Educational Services & Platforms",
    "القيادات المدرسية":"School Leadership","باقي المعلمين":"Teaching Staff","التقويم المدرسي":"School Calendar",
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


;

// Accessible photo viewer for published school, staff and student-union photos.
(function setupSchoolPhotoViewer(){
 const selectors=".zoomable-school-photo,.union-member-photo,.teacher-photo,.gallery-photo,.archive-photo";
 let viewer=document.getElementById("schoolPhotoViewer");
 if(!viewer){
  viewer=document.createElement("div");viewer.id="schoolPhotoViewer";viewer.className="school-photo-viewer";viewer.hidden=true;
  viewer.innerHTML='<button class="school-photo-close" type="button" aria-label="إغلاق الصورة">×</button><img alt="صورة مكبرة"><p class="school-photo-caption"></p>';
  document.body.append(viewer);
 }
 const large=viewer.querySelector("img"),caption=viewer.querySelector(".school-photo-caption"),close=viewer.querySelector("button");
 function hide(){viewer.hidden=true;document.body.classList.remove("photo-viewer-open");large.src="";caption.textContent="";}
 function show(img){large.src=img.dataset.fullImage||img.currentSrc||img.src;large.alt=img.alt||"صورة من المدرسة";caption.textContent=img.alt||"اضغط خارج الصورة للإغلاق";viewer.hidden=false;document.body.classList.add("photo-viewer-open");close.focus();}
 document.addEventListener("click",event=>{const img=event.target.closest(selectors);if(img&&img.src){show(img);}});
 close.addEventListener("click",hide);
 viewer.addEventListener("click",event=>{if(event.target===viewer)hide();});
 document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!viewer.hidden)hide();});
})();


// Live Egyptian local clock for the school announcement bar.
(function setupSchoolLiveClock(){
  const clock=document.getElementById("schoolLiveClock");
  if(!clock)return;
  const update=()=>{
    const now=new Date();
    clock.dateTime=now.toISOString();
    clock.textContent=new Intl.DateTimeFormat("ar-EG",{timeZone:"Africa/Cairo",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true}).format(now);
  };
  update();
  window.setInterval(update,1000);
})();


/* Tap a leadership portrait to view it in a full-screen lightbox */
(function(){
  if(window.__leadershipPhotoViewerReady) return;
  window.__leadershipPhotoViewerReady=true;
  let viewer;
  function closeViewer(){
    if(!viewer) return;
    viewer.remove();
    viewer=null;
    document.body.classList.remove('leadership-viewer-open');
  }
  function openViewer(photo){
    if(!photo || !photo.src) return;
    closeViewer();
    viewer=document.createElement('div');
    viewer.className='leadership-photo-viewer';
    viewer.setAttribute('role','dialog');
    viewer.setAttribute('aria-modal','true');
    viewer.setAttribute('aria-label','عرض صورة القيادة');
    const enlarged=document.createElement('img');
    enlarged.src=photo.currentSrc || photo.src;
    enlarged.alt=photo.alt || 'صورة القيادة';
    const close=document.createElement('button');
    close.type='button';
    close.className='leadership-photo-viewer-close';
    close.setAttribute('aria-label','إغلاق الصورة');
    close.textContent='×';
    viewer.append(close,enlarged);
    viewer.addEventListener('click',e=>{if(e.target===viewer || e.target===close) closeViewer();});
    document.body.appendChild(viewer);
    document.body.classList.add('leadership-viewer-open');
    close.focus();
  }
  document.addEventListener('click',e=>{
    const photo=e.target.closest && e.target.closest('.leadership-card img.leadership-photo');
    if(photo && !photo.hidden && photo.src) openViewer(photo);
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && viewer) closeViewer();
  });
})();


/* Load public Web Push opt-in on public pages that share app.js. */
(function(){
  if(document.querySelector('script[src*="public-notification-optin.js"]')) return;
  const script=document.createElement("script");
  script.src="public-notification-optin.js?v=20261231-web-push-v1";
  script.defer=true;
  document.body.appendChild(script);
})();
