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
