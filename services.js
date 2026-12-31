// Native links and static content keep each service usable without the home animation engine.
(() => {
  const root = document.documentElement;
  const nav = document.querySelector('header.nav');
  const example = document.querySelector('.service-case');
  const footer = document.querySelector('.service-footer');

  // Use the homepage palette as each section crosses the bottom of the fixed header.
  function syncHeader() {
    const edge = nav.offsetHeight + 1;
    const { top, bottom } = example.getBoundingClientRect();
    const inFooter = footer.getBoundingClientRect().top <= edge;
    root.classList.toggle('work-active', top <= edge && bottom > edge);
    nav.classList.toggle('over-footer', inFooter);
  }
  const headerLayout = new ResizeObserver(syncHeader);
  [nav, example.previousElementSibling, example, document.body].forEach(el => headerLayout.observe(el));
  window.addEventListener('scroll', syncHeader, { passive: true });
  window.addEventListener('pageshow', syncHeader);
  syncHeader();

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

  // Case studies share this header and pass the original visit to the service form.
  if (document.body.hasAttribute('data-study')) {
    inquiryAttribution();
    return;
  }
  const openInquiry = mountContact(document.getElementById('contact'));
  document.querySelectorAll('a[href="#contact"]').forEach(link => {
    link.addEventListener('click', event => {
      if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) openInquiry(link, null);
    });
  });

  // Industry pages mount their own interactive examples after this shared setup.
  if (document.body.hasAttribute('data-industry') || document.body.hasAttribute('data-resource')) return;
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

// Scroll through a working example. The active step follows the reading position,
// with explicit step buttons for keyboard users and compact landscape screens.
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const story = document.querySelector('.walkthrough');
  if (!story) return;
  const display = story.querySelector('.case-view');
  const steps = [...story.querySelectorAll('.frame-copy')];
  const controls = [...story.querySelectorAll('[data-shot-index]')];
  const counter = story.querySelector('.frame-counter');
  const stock = story.querySelector('.stock-desk');
  const nav = document.querySelector('header.nav');
  const scope = document.querySelector('.scope');
  const art = scope.querySelector('.scope-art');
  const kind = document.body.dataset.serviceType;
  const mobile = matchMedia('(max-width:800px)');
  let units = 24;
  let current = -1;
  let target = 0;
  let pinned = false;
  let queued = false;

  function paintStock() {
    if (!stock) return;
    const enough = units <= 18;
    stock.classList.toggle('fulfilled', enough);
    stock.querySelector('[data-count]').textContent = units;
    stock.querySelectorAll('[data-qty]').forEach(button =>
      button.setAttribute('aria-pressed', String(Number(button.dataset.qty) === units)));
    stock.querySelectorAll('.inventory i').forEach((tile, i) => {
      tile.style.setProperty('--tile', i);
      tile.classList.toggle('requested', i < units);
    });
    const state = [
      'Matched to DL–04 · ' + units + ' desk lamps',
      enough ? 'In stock · 6 units left after fulfilment' : 'Shortfall · 6 more units needed',
      enough ? 'Sales · Review the quote draft' : 'Purchasing · Check 6 more units'
    ];
    stock.querySelector('[data-route]').textContent = state[current === 0 && stock.classList.contains('preview-stock') ? 1 : current];
  }

  function activate(index) {
    if (current === index) return;
    current = index;
    stock?.classList.remove('preview-stock');
    story.dataset.frame = String(index);
    steps.forEach((step, i) => step.classList.toggle('active', i === index));
    controls.forEach((control, i) => {
      if (i === index) control.setAttribute('aria-current', 'step');
      else control.removeAttribute('aria-current');
    });
    counter.textContent = '0' + (index + 1) + ' / 03';
    paintStock();
  }
  function midpoint(node) {
    const bounds = node.getBoundingClientRect();
    return bounds.top + bounds.height / 2;
  }
  function measure() {
    const height = display.offsetHeight;
    const header = nav.offsetHeight;
    const top = Math.max(header + 16, (innerHeight + header - height) * .5);
    display.style.setProperty('--pin-top', top + 'px');
    pinned = getComputedStyle(display).position === 'sticky';
    // Give the final caption room to centre before the sticky panel releases.
    const extra = pinned && !mobile.matches ? Math.max(0, (height - steps.at(-1).offsetHeight) / 2) : 0;
    story.style.setProperty('--frame-tail', extra + 'px');
    target = mobile.matches ? (innerHeight + header + 10 + height) * .5 : top + height * .5;
    requestPaint();
  }
  controls.forEach((button, i) => button.addEventListener('click', () => {
    if (pinned) {
      window.scrollBy({ top:midpoint(steps[i]) - target, behavior:reduced.matches ? 'instant' : 'smooth' });
    } else activate(i);
  }));
  stock?.querySelectorAll('[data-qty]').forEach(button => button.addEventListener('click', () => {
    units = Number(button.dataset.qty);
    stock.classList.toggle('preview-stock', current === 0);
    paintStock();
  }));
  story.querySelector('.story-nav').hidden = false;
  activate(0);

  // Draw a stack of site layouts, a pair of linked flows, or a source orbit.
  const lines = [];
  const svg = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (let i = 0; i < 32; i++) {
    const line = svg('path');
    const n = i / 31;
    if (kind === 'website') {
      line.setAttribute('d','M-143 -57 Q-143 -65 -135 -65 H135 Q143 -65 143 -57 V57 Q143 65 135 65 H-135 Q-143 65 -143 57Z');
    } else if (kind === 'automation') {
      line.setAttribute('d','M-190 -59 C-60 -59 -70 59 0 59 S65 -59 190 -59');
    } else {
      line.setAttribute('d','M-134 0 a134 46 0 1 0 268 0 a134 46 0 1 0 -268 0Z');
    }
    line.setAttribute('opacity', (.15 + .67 * (1 - Math.abs(2 * n - 1))).toFixed(2));
    line.setAttribute('vector-effect','non-scaling-stroke');
    art.append(line);
    lines.push(line);
  }
  let last = -1;
  function draw(progress) {
    const p = reduced.matches ? .45 : Math.round(progress * 180) / 180;
    if (p === last) return;
    last = p;
    lines.forEach((line, i) => {
      const n = i/31 - .5;
      let transform;
      if (kind === 'website') {
        transform = 'translate(210 ' + (120 + n * 86) + ') scale(1 .65) rotate(' + (n*44*(1.5-p)-18+p*29) + ')';
      } else if (kind === 'automation') {
        transform = 'translate(210 ' + (120 + n*95) + ') skewX(' + (n*62 + (p-.5)*50) + ') scale(.88 ' + (.62+Math.sin(n*4+p*4)*.38) + ')';
      } else {
        transform = 'translate(210 120) scale(1 .8) rotate(' + (i*5.6+p*125) + ')';
      }
      line.setAttribute('transform',transform);
    });
  }
  function paint() {
    queued = false;
    const box = story.getBoundingClientRect();
    if (pinned && box.bottom > 0 && box.top < innerHeight) {
      const distances = steps.map(step => Math.abs(midpoint(step) - target));
      activate(distances.indexOf(Math.min(...distances)));
    }
    const bounds = art.getBoundingClientRect();
    if (bounds.bottom >= -80 && bounds.top <= innerHeight + 80) {
      draw(Math.max(0, Math.min(1, (innerHeight - bounds.top) / (innerHeight + bounds.height))));
    }
  }
  function requestPaint() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(paint);
  }
  draw(.45);
  measure();
  const resize = new ResizeObserver(measure);
  [display,nav,story].forEach(node => resize.observe(node));
  window.addEventListener('resize', measure, {passive:true});
  window.addEventListener('scroll', requestPaint, {passive:true});
  reduced.addEventListener('change', measure);

  // No content is hidden until JavaScript runs. Only animate on first entry.
  if (reduced.matches || !('IntersectionObserver' in window) || !Element.prototype.animate) return;
  const reveals = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target;
      reveals.unobserve(el);
      if (reduced.matches || el.contains(document.activeElement)) continue;
      const heading = el.matches('h2');
      const frames = heading
        ? [{clipPath:'inset(0 0 95% 0)',transform:'translateY(24px)'},{clipPath:'inset(-8% -4%)',transform:'none'}]
        : [{opacity:0,transform:'translateY(20px)'},{opacity:1,transform:'none'}];
      el.animate(frames, {duration:heading ? 760 : 560, easing:'cubic-bezier(.19,.78,.22,1)'});
    }
  }, {threshold:.08});
  document.querySelectorAll('.case-heading h2,.service-story,.scope h2,.deliverables li,.scope-invite,.questions h2,.questions details,.inquiry-intro h2,.inquiry-editor,.inquiry-direct,.service-footer nav a').forEach(el=>reveals.observe(el));
})();
