// Native links and static content keep each service usable without the home animation engine.
(() => {
  const root = document.documentElement;
  const theme = document.getElementById('theme');
  function applyTheme(value) {
    root.dataset.theme = value;
    theme.setAttribute('aria-checked', String(value === 'dark'));
    document.querySelector('meta[name="theme-color"]').content =
      getComputedStyle(root).getPropertyValue('--home-bg').trim();
  }
  applyTheme(root.dataset.theme);
  theme.addEventListener('click', () => {
    applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
    try { localStorage.setItem('kinetiq-home-theme', root.dataset.theme); } catch {}
  });

  const menu = document.querySelector('.nav-menu-toggle');
  const closeMenu = () => menu.setAttribute('aria-expanded', 'false');
  menu.addEventListener('click', () => {
    menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true'));
  });
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) closeMenu();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      closeMenu();
      menu.focus();
    }
  });
  document.addEventListener('focusin', event => {
    if (!event.target.closest('.nav-shortcuts')) closeMenu();
  });

  const openInquiry = mountContact(document.getElementById('contact'));
  document.querySelectorAll('a[href="#contact"]').forEach(link => {
    link.addEventListener('click', event => {
      if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) openInquiry(link, null);
    });
  });

  // The examples run entirely on the page. No enquiry or external action is triggered.
  const selector = document.querySelector('.selector');
  const views = selector.querySelectorAll('button');
  const sheets = document.querySelectorAll('.site-demo img, [data-sheet]');
  const routes = [
    ['Website redesign', 'Design team to review the site'],
    ['Custom AI agent', 'AI team to check the sample task'],
    ['Project type unclear', 'Owner to clarify the request']
  ];
  views.forEach(view => view.addEventListener('click', () => {
    const index = Number(view.dataset.view);
    views.forEach(button => button.setAttribute('aria-pressed', String(button === view)));
    sheets.forEach((sheet, i) => { sheet.hidden = i !== index; });
    if (document.body.dataset.serviceType === 'automation') {
      document.getElementById('brief-type').textContent = routes[index][0];
      document.getElementById('route-target').textContent = routes[index][1];
    }
  }));
  selector.hidden = false;

  // A light static contour study per service, echoing the home page's tunnel.
  const contours = document.querySelector('.contours');
  const angles = { website: -32, automation: 34, 'ai-agent': -56 };
  const tilt = angles[document.body.dataset.serviceType];
  for (let i = 0; i < 39; i++) {
    const ellipse = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
    ellipse.setAttribute('cx', '400');
    ellipse.setAttribute('cy', '380');
    ellipse.setAttribute('rx', String(243 + 5.8 * i));
    ellipse.setAttribute('ry', String(92 + 3.7 * i));
    ellipse.setAttribute('transform', 'rotate(' + (tilt + 0.9 * (i - 19)) + ' 400 380)');
    ellipse.setAttribute('opacity', String(0.12 + 0.42 * Math.sin(Math.PI * i / 39)));
    contours.append(ellipse);
  }
})();
