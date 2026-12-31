// Shared by public pages. Never send form fields, full referrers or query strings.
(() => {
  const id = 'G-K896BHT7TL';
  if (!/^G-[A-Z0-9]+$/.test(id) || location.origin !== 'https://kinetiqsystems.vercel.app' ||
      navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;

  const pages = {
    '/':'home', '/website-development/':'website', '/business-automation/':'automation',
    '/ai-agent-development/':'ai-agent', '/case-studies/dreamshowz/':'dreamshowz',
    '/case-studies/research-agent/':'research-agent',
    '/event-management-website-design/':'event-websites',
    '/distributor-quotation-automation/':'distributor-quotes',
    '/ai-research-agent-for-creators/':'creator-research',
    '/website-cost-calculator-india/':'web-cost-tool',
    '/automation-roi-calculator/':'roi-tool',
    '/event-website-design-cost-india/':'event-cost-guide',
    '/website-form-to-google-sheets/':'sheets-guide',
    '/rfq-to-quote-automation/':'rfq-guide',
    '/youtube-research-agent-vs-chatbot/':'creator-guide'
  };
  const path = location.pathname.replace(/index\.html$/, '').replace(/\/?$/, '/');
  if (!Object.hasOwn(pages, path)) return;
  const page = pages[path];
  const visit = inquiryAttribution();
  const sources = ['google','bing','duckduckgo','gemini','chatgpt','perplexity','claude','copilot',
    'instagram','linkedin','telegram','facebook','x','whatsapp','youtube','referral','direct-or-unknown'];
  const source = sources.includes(visit.source) ? visit.source : 'other';
  const medium = ['social','organic','ai','cpc','email','referral','unknown'].includes(visit.medium)
    ? visit.medium : 'other';
  const data = window.dataLayer = window.dataLayer || [];
  function tag() { data.push(arguments); }
  tag('consent', 'default', {
    analytics_storage:'denied', ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied'
  });
  // Set URL overrides before the tag can initialise its automatic page view.
  tag('set', {
    page_location:location.origin + path, page_referrer:'', content_group:page,
    lead_source:source, lead_medium:medium,
    allow_google_signals:false, allow_ad_personalization_signals:false,
    ...(source !== 'direct-or-unknown' ? { campaign_source:source, campaign_medium:medium } : {})
  });
  tag('js', new Date());
  tag('config', id);
  function track(name, params = {}) {
    try {
      tag('event', name, { send_to:id, content_group:page, lead_source:source,
        lead_medium:medium, ...params });
    } catch { /* Analytics failures must never block submitting an enquiry. */ }
  }
  window.kinetiqTrack = track;
  if (document.body.dataset.resource) {
    track(document.body.dataset.resource === 'guide' ? 'guide_view' : 'calculator_view');
  }
  if (document.body.dataset.serviceType) track('service_view', { service:document.body.dataset.serviceType });
  if (document.body.dataset.study) {
    const service = page === 'dreamshowz' ? 'website' : 'ai-agent';
    track('case_study_view', { service });
    document.querySelectorAll('a[href$="/#contact"]').forEach(link => {
      link.addEventListener('click', () => track('contact_click', {
        service, contact_point:link.closest('.nav') ? 'navigation' :
          link.closest('.study-end') ? 'case_end' : 'case_intro'
      }));
    });
  }
  const script = document.createElement('script');
  script.async = true;
  script.referrerPolicy = 'no-referrer';
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
  document.head.append(script);
})();
