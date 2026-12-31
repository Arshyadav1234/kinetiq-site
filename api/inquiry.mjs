const services = new Map([
  ['website', 'Website'], ['automation', 'Automation'], ['ai-agent', 'AI agent'],
  ['app', 'App'], ['motion', 'Motion'], ['other', 'Something else']
]);
const emailPattern = /^[^\s@<>,;:"()[\]\\]+@(?:[a-z0-9-]+\.)+[a-z0-9-]+$/i;
const submissionPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const sheetWebhookPattern = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
const maxBody = 16 * 1024;


function escapeHtml(text) {
  const entities = { '&':'&amp;', '<':'&lt;', '>':'&gt;' };
  return text.replace(/[&<>]/g, character => entities[character]);
}

function attributionFields(input) {
  const tag = value => typeof value === 'string' && /^[a-z][a-z0-9_.-]{0,47}$/.test(value) &&
    !/\d{7}/.test(value) ? value : '';
  const points = ['hero', 'navigation', 'services', 'faq', 'footer', 'contact-link', 'form'];
  const campaign = tag(input?.campaign);
  const pages = ['website-development', 'business-automation', 'ai-agent-development',
    'event-management-website-design', 'distributor-quotation-automation', 'ai-research-agent-for-creators',
    'website-cost-calculator-india',
    'automation-roi-calculator',
    'event-website-design-cost-india',
    'website-form-to-google-sheets',
    'rfq-to-quote-automation',
    'youtube-research-agent-vs-chatbot'];
  return [
    ['Source', tag(input?.source) || 'unknown'],
    ['Medium', tag(input?.medium) || 'unknown'],
    ...(campaign ? [['Campaign', campaign]] : []),
    ...(pages.includes(input?.page) ? [['Service page', input.page]] : []),
    ['Contact point', points.includes(input?.contactPoint) ? input.contactPoint : 'unknown']
  ];
}

function inquiryEmail({ name, email, labels, message, attribution }) {
  const projectTypes = labels.join(', ');
  const subject = ['Kinetiq inquiry', projectTypes, name.replace(/\s+/g, ' ')].filter(Boolean).join(' — ');
  const fields = [
    ['Name', name],
    ['Reply email', email],
    ['Project type', projectTypes || 'No category selected'],
    ...attribution
  ];
  const replyHint = 'Reply to this email to reach the sender.';
  const text = [
    ...fields.map(([label, value]) => label + ': ' + value),
    '', 'Project brief', message, '', replyHint
  ].join('\n');
  const html = `
    <div style="max-width:600px;margin:auto;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#0A0A0B;background-color:#FFFFFF;border:1px solid #DADAD6">
      <div style="padding:20px 24px;background-color:#0A0A0B;color:#F5F5F0;border-top:4px solid #C6FF3D">
        <p style="margin:0;font-size:14px">Kinetiq</p>
        <h1 style="margin:4px 0 0;font-size:24px;line-height:1.2">New project inquiry</h1>
      </div>
      <div style="padding:20px 24px;overflow-wrap:anywhere">
        ${fields.map(([label, value]) => '<p style="margin:0 0 10px"><strong>' + label + '</strong><br>' + escapeHtml(value) + '</p>').join('')}
        <h2 style="margin:20px 0 8px;padding-top:16px;border-top:1px solid #DADAD6;font-size:18px">Project brief</h2>
        <p style="margin:0">${escapeHtml(message).replace(/\r\n?|\n/g, '<br>')}</p>
        <p style="margin:20px 0 0;font-size:14px;color:#4A4A46">${replyHint}</p>
      </div>
    </div>`;
  return { subject, text, html };
}

function json(data, status, headers = {}) {
  return Response.json(data, { status, headers:{ 'Cache-Control':'no-store', ...headers } });
}

async function notifyByEmail(apiKey, recipient, sender, lead, signal) {
  const { email, submissionId } = lead;
  const delivery = await fetch('https://api.resend.com/emails', {
    method:'POST',
    headers:{
      Authorization:'Bearer ' + apiKey,
      'Content-Type':'application/json',
      'Idempotency-Key':'kinetiq-inquiry/' + submissionId
    },
    body:JSON.stringify({
      from:sender,
      to:[recipient],
      reply_to:email,
      ...inquiryEmail(lead)
    }),
    signal
  });
  return delivery.ok && Boolean((await delivery.json())?.id);
}

async function saveToSheet(url, secret, lead, signal) {
  // Keep the six-column Apps Script contract and its submission ID deduplication.
  const { attribution, ...row } = lead;
  const source = attribution.map(([key, value]) => key + ': ' + value).join(' | ');
  row.message += '\n\n[Lead source] ' + source;
  const delivery = await fetch(url, {
    method:'POST',
    headers:{ 'Content-Type':'application/json' },
    body:JSON.stringify({ ...row, secret }),
    signal
  });
  return delivery.ok && (await delivery.json())?.ok === true;
}

// Both destinations deduplicate by submission ID. Only retry the unconfirmed one.
async function deliver(send) {
  // Run both channels in parallel. Even three timeouts fit inside the form deadline.
  for (const [delay, timeout] of [[0, 9500], [400, 6500], [1200, 4500]]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    try {
      if (await send(AbortSignal.timeout(timeout))) return 'confirmed';
    } catch { /* Network failures and unreadable replies are unconfirmed. */ }
  }
  return 'unconfirmed';
}

export default {
  async fetch(request) {
    if (request.method !== 'POST') return json({ error:'Method not allowed.' }, 405, { Allow:'POST' });
    if (request.headers.get('sec-fetch-site') === 'cross-site') {
      return json({ error:'Open the Kinetiq contact page to submit an inquiry.' }, 403);
    }
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return json({ error:'Send the inquiry from the contact form.' }, 415);
    }
    if (Number(request.headers.get('content-length')) > maxBody) {
      return json({ error:'The inquiry is too long.' }, 413);
    }

    let input;
    try {
      const body = await request.text();
      if (new TextEncoder().encode(body).length > maxBody) {
        return json({ error:'The inquiry is too long.' }, 413);
      }
      input = JSON.parse(body);
    } catch {
      return json({ error:'The inquiry could not be read.' }, 400);
    }
    if (!input || typeof input !== 'object' || Array.isArray(input) || input.companyWebsite) {
      return json({ error:'The inquiry could not be accepted.' }, 400);
    }

    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const email = typeof input.email === 'string' ? input.email.trim() : '';
    const message = typeof input.message === 'string' ? input.message.trim() : '';
    if (!name || name.length > 100 || /[\r\n]/.test(name)) {
      return json({ error:'Enter a name of up to 100 characters.' }, 422);
    }
    if (email.length > 254 || !emailPattern.test(email)) {
      return json({ error:'Enter a valid reply email.' }, 422);
    }
    if (!message || message.length > 3000) {
      return json({ error:'Add a project brief of up to 3,000 characters.' }, 422);
    }
    if (!Array.isArray(input.services) || input.services.length > services.size ||
        input.services.some(service => !services.has(service)) ||
        typeof input.submissionId !== 'string' || !submissionPattern.test(input.submissionId)) {
      return json({ error:'Check the inquiry and send it again.' }, 422);
    }

    const apiKey = process.env.RESEND_API_KEY?.trim();
    const recipient = process.env.INQUIRY_TO?.trim();
    const sender = process.env.INQUIRY_FROM?.trim() || 'Kinetiq <onboarding@resend.dev>';
    const sheetUrl = process.env.LEADS_WEBHOOK_URL?.trim();
    const sheetSecret = process.env.LEADS_WEBHOOK_SECRET?.trim();
    const mailReady = Boolean(apiKey && recipient);
    const sheetReady = sheetWebhookPattern.test(sheetUrl) && /^[a-f0-9]{64}$/i.test(sheetSecret);
    if (!mailReady && !sheetReady) {
      console.error('Inquiry delivery is not configured.');
      return json({ error:'The form is not connected yet. You can still reach us on Instagram or Telegram.' }, 503);
    }
    const lead = {
      name, email, message, submissionId:input.submissionId,
      attribution:attributionFields(input.attribution),
      labels:[...new Set(input.services)].map(service => services.get(service))
    };
    const [mail, sheet] = await Promise.all([
      mailReady ? deliver(signal => notifyByEmail(apiKey, recipient, sender, lead, signal)) : 'unconfigured',
      sheetReady ? deliver(signal => saveToSheet(sheetUrl, sheetSecret, lead, signal)) : 'unconfigured'
    ]);
    const complete = mail === 'confirmed' && sheet === 'confirmed';
    const partial = !complete && (mail === 'confirmed' || sheet === 'confirmed');
    const event = complete ? 'inquiry_received' : partial ? 'inquiry_partial' : 'inquiry_unconfirmed';
    // Correlate retries with the private Sheet without logging contact details.
    const outcome = JSON.stringify({ event, submissionId:lead.submissionId, mail, sheet });
    if (complete) console.info(outcome);
    else console.error(outcome);
    if (complete) return json({ ok:true }, 200);
    if (partial) return json({ ok:false, partial:true }, 202);
    return json({ error:'We couldn’t confirm delivery. Try again or message us directly.' }, 502);
  }
};
