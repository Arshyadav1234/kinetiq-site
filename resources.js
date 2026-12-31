// Both calculators work locally. Analytics receives only the interaction type.
(() => {
  const body = document.body;
  const track = event => window.kinetiqTrack?.(event);
  if (body.dataset.resource === 'guide') {
    const chapters = [...document.querySelectorAll('.chapter')];
    const menu = [...document.querySelectorAll('.contents a')];
    let viewed = false;
    function markChapter() {
      const active = chapters.filter(el => el.getBoundingClientRect().top <= innerHeight * .38).length - 1;
      menu.forEach((a,i) => {
        if (i === Math.max(0,active)) a.setAttribute('aria-current','location');
        else a.removeAttribute('aria-current');
      });
      if (!viewed && active === chapters.length - 1) {
        track('guide_last_section');
        viewed = true;
      }
    }
    addEventListener('scroll',markChapter,{passive:true});
    markChapter();
    return;
  }

  const calc = document.querySelector('#estimate');
  const isWeb = body.dataset.resource === 'website';
  const inputs = [...calc.querySelectorAll('input')];
  const status = document.querySelector('#calc-status');
  const fields = [...document.querySelectorAll('[data-output]')];
  const use = document.querySelector('#use-result');
  const copy = document.querySelector('#copy-result');
  const message = document.querySelector('#inquiry-message');
  const number = n => n.toLocaleString('en-IN',{maximumFractionDigits:2});
  const money = v => (v<0?'−':'')+'₹'+number(Math.abs(v));
  let brief = '', started = false, inserted = '', revision = 0;

  function estimateWeb({rate,base,layouts,perLayout,entries,minutes,routing,booking,annual}) {
    const hours = base + layouts * perLayout + entries * minutes / 60 + routing + booking;
    const build = hours * rate;
    const total = build + annual;
    const detail = [number(hours)+' h', money(build), money(annual)];
    const message = 'Website planning example: '+layouts+' page layouts, '+entries+' portfolio entries. '+
      number(base)+' h setup, '+number(perLayout)+' h per layout, '+number(minutes)+' min per entry, '+
      number(routing)+' h enquiry routing and '+number(booking)+' h booking integration. '+
      number(hours)+' h at '+money(rate)+'/h, plus '+money(annual)+'/year. First year: '+money(total)+
      '. Please review the scope and provide a quote.';
    return {value:money(total),detail,part:total ? build/total : 0,brief:message,
      note:'Build plus one year of upkeep. Excludes taxes and any extras you haven’t entered.'};
  }

  function estimateROI({volume,before,after,labour,setup,monthly}) {
    const hours = volume * (before - after) / 60;
    const gross = hours * labour;
    const net = gross - monthly;
    const cost = setup + monthly * 12;
    const benefit = net * 12 - setup;
    const roi = cost > 0 ? number(benefit / cost * 100)+'%' : 'N/A';
    const months = net <= 0 ? 'No payback' : setup === 0 ? 'Immediate' :
      (setup/net < .01 ? '< 0.01' : number(setup/net))+' months';
    const note = !cost ? 'ROI needs a non-zero cost. Your time estimate still applies.' :
      net <= 0 ? 'Monthly costs or added workload absorb the value of the time saved.' :
      'Time is valued at your hourly cost. Cash savings depend on how you use those hours.';
    const message = 'Automation planning example: '+volume+' tasks/month, '+number(before)+' min each now, '+
      number(after)+' min after automation at '+money(labour)+'/h. Setup '+money(setup)+', monthly cost '+
      money(monthly)+'. Modelled first-year ROI: '+roi+'. Please check whether this is feasible.';
    return {value:roi,detail:[number(hours)+' h',money(net),months,money(benefit)],brief:message,note,
      part:before>0?Math.max(0,(before-after)/before):0};
  }

  function update() {
    revision++;
    const invalid = inputs.filter(el => !el.validity.valid || !Number.isFinite(el.valueAsNumber));
    for (const el of inputs) el.setAttribute('aria-invalid',String(invalid.includes(el)));
    const values = Object.fromEntries(inputs.map(el => [el.name,el.valueAsNumber]));
    const result = invalid.length ? null : (isWeb ? estimateWeb(values) : estimateROI(values));
    const label = invalid[0]?.labels[0].textContent.trim();
    status.textContent = invalid.length ? label+' needs a value from '+invalid[0].min+' to '+invalid[0].max+
      (invalid[0].step==='1'?' in whole numbers.':' in steps of '+invalid[0].step+'.') : '';
    brief = result?.brief || '';
    copy.disabled = use.disabled = !result;
    for (const el of fields) {
      const key = el.dataset.output;
      el.textContent = !result ? '—' : key==='value' || key==='note' ? result[key] : result.detail[Number(key)];
    }
    document.querySelector('.meter i').style.width = (result?.part || 0)*100+'%';
    const labelEl = document.querySelector('#share-label');
    labelEl.textContent = result ? number(result.part*100)+'%' : '—';
  }
  calc.addEventListener('input',()=>{
    if (!started) { track('calculator_start'); started = true; }
    update();
  });
  calc.addEventListener('submit',e=>e.preventDefault());
  document.querySelector('#reset-calc').addEventListener('click',()=>{
    calc.reset();
    update();
  });
  copy.addEventListener('click',async()=>{
    const copyRevision = revision;
    try {
      await navigator.clipboard.writeText(brief);
      if (revision === copyRevision) status.textContent = 'Estimate copied.';
      track('calculator_copy');
    } catch {
      if (revision === copyRevision) status.textContent = 'Select this text to copy it. '+brief;
    }
  });
  use.addEventListener('click',()=>{
    const current = message.value;
    const next = inserted && current.includes(inserted) ? current.replace(inserted, brief) :
      [current,brief].filter(Boolean).join('\n\n');
    if (next.length > message.maxLength) {
      status.textContent = 'Your draft is nearly full. Copy the estimate or shorten the draft first.';
      return;
    }
    message.value = next;
    inserted = brief;
    message.dispatchEvent(new Event('input',{bubbles:true}));
    track('calculator_to_brief');
    location.hash = 'contact';
    message.focus({preventScroll:true});
  });
  update();
})();
