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
