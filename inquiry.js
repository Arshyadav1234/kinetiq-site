const contactConfig = {
  whatsappNumber: '',
  email: ''
};

// Keep only campaign labels across internal navigation within this tab.
// Never store a referring URL, search query, click ID or visitor identifier.
function inquiryAttribution() {
  const query = new URLSearchParams(location.search);
  const tag = key => {
    const value = query.get(key)?.trim().toLowerCase() || '';
    return /^[a-z][a-z0-9_.-]{0,47}$/.test(value) && !/\d{7}/.test(value) ? value : '';
  };
  const sourceTag = tag('utm_source');
  let host = '';
  let internal = false;
  try {
    if (document.referrer) {
      const referrer = new URL(document.referrer);
      internal = referrer.origin === location.origin;
      if (!internal) host = referrer.hostname;
    }
  } catch { /* A missing or invalid referrer is a normal visit. */ }

  const key = 'kinetiq-visit';
  if (internal && !sourceTag && !query.has('gclid') && !query.has('utm_campaign') && !query.has('utm_medium')) {
    try {
      const visit = JSON.parse(sessionStorage.getItem(key));
      if (visit?.expires > Date.now()) {
        const { source, medium, campaign } = visit;
        return { source, medium, campaign };
      }
    } catch { /* The form also works with storage disabled. */ }
  }

  const channels = [
    ['gemini', 'ai', 'gemini.google.com'],
    ['chatgpt', 'ai', 'chatgpt.com', 'chat.openai.com'],
    ['perplexity', 'ai', 'perplexity.ai'],
    ['claude', 'ai', 'claude.ai'],
    ['copilot', 'ai', 'copilot.microsoft.com'],
    ['google', 'organic', 'google.com', 'google.co.in', 'google.co.uk'],
    ['bing', 'organic', 'bing.com'],
    ['duckduckgo', 'organic', 'duckduckgo.com'],
    ['instagram', 'social', 'instagram.com'],
    ['linkedin', 'social', 'linkedin.com', 'lnkd.in'],
    ['telegram', 'social', 't.me', 'telegram.org'],
    ['facebook', 'social', 'facebook.com'],
    ['x', 'social', 'x.com', 'twitter.com', 't.co'],
    ['whatsapp', 'social', 'whatsapp.com', 'wa.me'],
    ['youtube', 'social', 'youtube.com', 'youtu.be']
  ];
  const paidGoogle = Boolean(query.get('gclid')) && (!sourceTag || sourceTag === 'google');
  const origin = sourceTag || (paidGoogle ? 'google' : host);
  const channel = channels.find(([name, , ...domains]) =>
    (sourceTag || paidGoogle) && name === origin ||
    domains.some(domain => origin === domain || origin.endsWith('.' + domain))
  );
  const labels = {
    source:channel?.[0] || sourceTag || (host ? 'referral' : 'direct-or-unknown'),
    medium:tag('utm_medium') || (paidGoogle ? 'cpc' : channel?.[1]) ||
      (sourceTag ? 'tagged' : host ? 'referral' : 'unknown'),
    campaign:tag('utm_campaign')
  };
  try {
    sessionStorage.setItem(key, JSON.stringify({ ...labels, expires:Date.now() + 30 * 60 * 1000 }));
  } catch { /* Keep the current page's labels in memory. */ }
  return labels;
}

function mountContact(section) {
  const form = section.querySelector('#inquiry-form');
  const chips = [...section.querySelectorAll('[data-service]')];
  const message = section.querySelector('textarea');
  const send = section.querySelector('#inquiry-submit');
  const sendLabel = send.querySelector('span');
  const sendStatus = section.querySelector('#inquiry-submit-status');
  const copy = section.querySelector('#inquiry-copy');
  const copyLabel = copy.querySelector('.copy-label');
  const copySymbol = copy.querySelector('.copy-symbol');
  const status = section.querySelector('#inquiry-status');
  const help = section.querySelector('#inquiry-draft-help');
  const whatsapp = section.querySelector('#inquiry-whatsapp');
  const email = section.querySelector('#inquiry-email');
  const number = contactConfig.whatsappNumber.replace(/[^0-9]/g, '');
  const address = contactConfig.email.trim();
  whatsapp.hidden = !number;
  email.hidden = !address;
  if (number || address) help.textContent = 'Send your draft directly, or copy it for another app.';
  let feedbackTimer;
  let copyPending = false;
  let submitting = false;
  let attempt;
  const attribution = inquiryAttribution();
  if (section.dataset?.page) attribution.page = section.dataset.page;
  let contactPoint = location.hash === '#contact' ? 'contact-link' : 'form';

  const selectedChips = () => chips.filter(chip => chip.getAttribute('aria-pressed') === 'true');
  let started = false;
  let invalidReported = false;
  function record(name, extra = {}) {
    if (!globalThis.kinetiqTrack) return;
    const selected = selectedChips();
    const service = selected.length > 1 ? 'multiple' : selected[0]?.dataset.service || 'unspecified';
    globalThis.kinetiqTrack(name, { service, contact_point:contactPoint, ...extra });
  }
  function start() {
    if (started) return;
    started = true;
    record('inquiry_start');
  }
  // A single submit can invalidate several fields at once.
  form.addEventListener('invalid', () => {
    if (invalidReported) return;
    invalidReported = true;
    record('inquiry_error', { error_type:'validation' });
    setTimeout(() => { invalidReported = false; }, 0);
  }, true);
  for (const field of [message, form.elements.name, form.elements.email]) {
    field.addEventListener('input', start, { once:true });
  }

  function clearSendFeedback() {
    message.setCustomValidity('');
    if (submitting) return;
    sendLabel.textContent = 'Send inquiry';
    sendStatus.textContent = '';
  }

  function resetFeedback() {
    clearTimeout(feedbackTimer);
    copyLabel.textContent = 'Copy message';
    copySymbol.textContent = '⧉';
    status.textContent = '';
  }

  function setSendLink(link, href) {
    if (href) {
      link.href = href;
      link.removeAttribute('aria-disabled');
    } else {
      link.removeAttribute('href');
      link.setAttribute('aria-disabled', 'true');
    }
  }

  function updateLinks() {
    resetFeedback();
    clearSendFeedback();
    const hasDraft = Boolean(message.value.trim());
    copy.disabled = !hasDraft;
    if (number) setSendLink(whatsapp, hasDraft ? 'https://wa.me/' + number + '?' + new URLSearchParams({ text:message.value }) : '');
    if (address) {
      const query = new URLSearchParams({ subject:'Project inquiry for Kinetiq', body:message.value });
      setSendLink(email, hasDraft ? 'mailto:' + address + '?' + query.toString().replace(/\+/g, '%20') : '');
    }
  }

  chips.forEach(chip => chip.addEventListener('click', () => {
    chip.setAttribute('aria-pressed', String(chip.getAttribute('aria-pressed') !== 'true'));
    start();
    if (chip.getAttribute('aria-pressed') === 'true') record('service_select', { service:chip.dataset.service });
    clearSendFeedback();
  }));
  message.addEventListener('input', updateLinks);
  for (const field of [form.elements.name, form.elements.email]) {
    field.addEventListener('input', clearSendFeedback);
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitting) return;
    const details = message.value.trim();
    if (!details) {
      message.setCustomValidity('Add a little detail about your project.');
      message.reportValidity();
      return;
    }
    if (location.protocol === 'file:' || !globalThis.crypto?.randomUUID) {
      record('inquiry_error', { error_type:'unsupported' });
      sendStatus.textContent = 'Open the hosted preview to send an inquiry. You can still copy this draft.';
      return;
    }
    const payload = {
      name:form.elements.name.value.trim(),
      email:form.elements.email.value.trim(),
      message:details,
      services:selectedChips().map(chip => chip.dataset.service),
      companyWebsite:form.elements.companyWebsite.value
    };
    const signature = JSON.stringify(payload);
    // Retries must keep both the ID and the original notification content.
    if (attempt?.signature !== signature) {
      attempt = { signature, id:crypto.randomUUID(), sent:false, attribution:{ ...attribution, contactPoint } };
    }
    if (attempt.sent) {
      sendStatus.textContent = 'This inquiry has already been sent.';
      return;
    }
    submitting = true;
    start();
    const fields = { contact_point:attempt.attribution.contactPoint,
      service:payload.services.length > 1 ? 'multiple' : payload.services[0] || 'unspecified' };
    record('inquiry_attempt', fields);
    send.disabled = true;
    send.setAttribute('aria-busy', 'true');
    sendLabel.textContent = 'Sending…';
    sendStatus.textContent = '';
    try {
      const response = await fetch(form.action, {
        method:'POST',
        headers:{ 'Content-Type':'application/json' },
        referrerPolicy:'no-referrer',
        body:JSON.stringify({ ...payload, submissionId:attempt.id, attribution:attempt.attribution }),
        signal:AbortSignal.timeout(27000)
      });
      const result = await response.json().catch(() => null);
      if (response.status === 202 && result?.partial === true) {
        attempt.partial = true;
        record('inquiry_partial', fields);
        sendStatus.textContent = 'Brief received. Full delivery unconfirmed. You can retry safely.';
        return;
      }
      if (response.status !== 200 || result?.ok !== true) {
        record('inquiry_error', { ...fields, error_type:response.status >= 500 ? 'server' :
          response.ok ? 'unconfirmed' : 'rejected' });
        sendStatus.textContent = result?.error || 'We couldn’t confirm delivery. Try again or copy your draft.';
        return;
      }
      attempt.sent = true;
      attempt.partial = false;
      sendStatus.textContent = 'Inquiry sent.';
      record('generate_lead', fields);
    } catch (error) {
      record('inquiry_error', { ...fields, error_type:error?.name === 'TimeoutError' ? 'timeout' : 'network' });
      sendStatus.textContent = 'Connection interrupted. Try again or copy your draft.';
    } finally {
      submitting = false;
      send.disabled = false;
      send.removeAttribute('aria-busy');
      sendLabel.textContent = attempt.partial ? 'Retry delivery' : 'Send inquiry';
    }
  });
  send.disabled = false;
  copy.addEventListener('click', async () => {
    if (copyPending || copy.disabled) return;
    const draft = message.value;
    copyPending = true;
    resetFeedback();
    try {
      try {
        await navigator.clipboard.writeText(draft);
      } catch {
        if (message.value !== draft) return;
        message.select();
        const copied = document.execCommand('copy');
        copy.focus({ preventScroll:true });
        if (!copied) throw new Error('Clipboard unavailable');
      }
      if (message.value !== draft) return;
      copyLabel.textContent = 'Copied';
      copySymbol.textContent = '✓';
      status.textContent = 'Message copied.';
    } catch {
      message.select();
      status.textContent = 'Copy unavailable. Use your device’s copy command.';
    } finally {
      copyPending = false;
      if (status.textContent) feedbackTimer = setTimeout(resetFeedback, 2000);
    }
  });
  updateLinks();
  return (link, services) => {
    contactPoint = link.matches('[data-service-contact]') ? 'services'
      : link.matches('.primary') ? 'hero'
      : link.matches('.faq-contact') ? 'faq'
      : link.matches('.footer-pill') ? 'footer' : 'navigation';
    if (services) {
      chips.forEach(chip => chip.setAttribute('aria-pressed', String(services.includes(chip.dataset.service))));
      clearSendFeedback();
    }
    record('contact_click');
  };
}
