// The examples use illustrative inputs only. All enquiry actions stay in inquiry.js.
(() => {
  const kind = document.body.dataset.industry;
  const find = selector => document.querySelector(selector);
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const svg = (tag, attrs) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  };
  const easing = 'cubic-bezier(.19,.78,.22,1)';
  function reveal(el, delay = 0) {
    if (!motion.matches || !el.animate || el.contains(document.activeElement)) return;
    el.animate([{opacity:0, translate:'0 24px'}, {opacity:1, translate:'0 0'}],
      {duration:620, delay, easing, fill:'backwards'});
  }
  let explored = false;
  function onExplore() {
    if (explored) return;
    explored = true;
    window.kinetiqTrack?.('demo_interaction', { service:document.body.dataset.serviceType });
  }
  if (kind === 'quotes') {
    const qty = find('#qty'), discount = find('#discount');
    const price = find('#price'), result = find('.decision');
    const rupees = new Intl.NumberFormat('en-IN', { style:'currency', currency:'INR', minimumFractionDigits:0 });
    function update() {
      const units = qty.valueAsNumber, rate = discount.valueAsNumber;
      find('#units').textContent = units === 1 ? '1 unit' : units + ' units';
      find('#rate').textContent = rate + '%';
      discount.setAttribute('aria-valuetext', rate + ' percent');
      price.textContent = rupees.format(750 * units * (100 - rate) / 100);
      const alerts = [];
      if (units > 24) alerts.push('Short by ' + (units - 24) + '. Confirm the balance date.');
      if (rate > 10) alerts.push('Manager approval needed.');
      result.dataset.hold = String(alerts.length > 0);
      result.textContent = alerts.join(' ') || 'In stock. Ready for sales review.';
    }
    find('.sliders').hidden = false;
    find('.sliders').addEventListener('input', () => { update(); onExplore(); });
    update();
  } else {
    const events = [
      ['Product launch · Sample brief','What are you unveiling?', 'Ask for the product dimensions, reveal moment and filming needs alongside the date and city.'],
      ['Conference · Sample brief','How many sessions run at once?', 'Capture the guest count, breakout rooms and streaming requirements so the team can plan the room layout.'],
      ['Exhibition · Sample brief','How much floor space is booked?', 'Ask for the stand dimensions, open sides and power needs before suggesting a design.']
    ];
    const editorial = [
      ['01 / Harbour notice','“A June trial is proposed, subject to approval.”', 'The month is a target. The notice does not confirm a launch date.'],
      ['02 / Operator update','“Ticket sales will open after the trial.”', 'A trial and a public launch are two separate milestones. The operator has given no date for tickets.'],
      ['Revision / For editor review','“A June ferry trial is awaiting approval. Ticket sales would follow the trial.”', 'The first sentence keeps the condition in source 01. The second follows source 02. The editor decides what goes on air.']
    ];
    const group = find('.switches'), controls = [...group.children], output = find('.output');
    const samples = kind === 'events' ? events : editorial;
    const seats = find('.seats');
    if (seats) for (let i=0; i<48; i++) seats.append(svg('rect',{rx:2}));
    function layout(index) {
      find('.plan-stage').style.transform = 'scaleX(' + [1,1.48,.66][index] + ')';
      [...seats.children].forEach((seat,i) => {
        const row = Math.floor(i/12), col = i%12;
        const angle = (col-5.5) * .155, radius = 55 + row*24;
        const plans = [
          [225 + Math.sin(angle)*radius*1.75, 37 + Math.cos(angle)*radius,10,9],
          [52 + col*29 + (col>=6?25:0), 75 + row*26,12,10],
          [31 + col*32 + Math.floor(col/3)*5, 70 + row*27,25,18]
        ];
        const [x,y,w,h] = plans[index];
        seat.style.cssText = 'x:'+x+'px;y:'+y+'px;width:'+w+'px;height:'+h+'px';
      });
    }
    if (seats) layout(0);
    group.hidden = false;
    controls.forEach((button,index) => button.addEventListener('click', () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      controls.forEach(item => item.setAttribute('aria-pressed',String(item===button)));
      [...output.children].forEach((el,i) => el.textContent = samples[index][i]);
      if (seats) layout(index);
      reveal(output);
      onExplore();
    }));
  }

  const art = find('.artwork'), object = find('.object'), lines = find('.contours'), scope = find('.scope-art');
  const tilt = {events:-27, quotes:35, creators:-49}[kind];
  // The orbit follows the same visual language as the main service illustrations.
  for (let i=0;i<39;i++) {
    lines.append(svg('ellipse',{cx:400,cy:380,rx:242+i*5.7,ry:90+i*3.9,
      transform:'rotate('+(tilt+(i-19)*1.02)+' 400 380)',opacity:.2+.46*Math.sin(Math.PI*i/39)}));
  }
  const ribbon = svg('g',{});
  scope.append(ribbon);
  for (let i=0;i<=24;i++) {
    const y = 20+i*7.3;
    const curve = kind==='events' ? 'M10 '+y+' Q210 '+(180-i*6)+' 410 '+y :
      kind==='quotes' ? 'M12 '+y+' l95 -18 100 36 98 -36 101 18' :
      'M12 '+y+' C135 '+(230-i*6)+' 270 '+(-52+i*9)+' 408 '+y;
    ribbon.append(svg('path',{d:curve, opacity:.2+.7*Math.sin(Math.PI*i/24)}));
  }
  function paint() {
    const bounds = art.getBoundingClientRect();
    if (bounds.bottom > 0 && bounds.top < innerHeight) {
      const t = motion.matches ? Math.max(-1,Math.min(1,(innerHeight/2 - bounds.top - bounds.height/2)/innerHeight)) : 0;
      lines.style.rotate = (t*23)+'deg';
      find('.floating').style.translate = '0 '+(-t*60)+'px';
    }
    const box = scope.getBoundingClientRect();
    if (box.bottom > 0 && box.top < innerHeight) {
      const f = motion.matches ? (innerHeight-box.top)/(innerHeight+box.height) : .5;
      ribbon.setAttribute('transform','translate(210 110) scale(1 '+(.57+.43*Math.sin(f*Math.PI))+') skewX('+(f-.5)*12+') translate(-210 -110)');
    }
  }
  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued=false; paint(); });
  }
  const reset = () => {object.style.removeProperty('--rx'); object.style.removeProperty('--ry');};
  art.addEventListener('pointermove',event=>{
    if (!motion.matches || event.pointerType !== 'mouse') return;
    const rect = art.getBoundingClientRect();
    object.style.setProperty('--rx', (0.5-(event.clientY-rect.top)/rect.height)*9+'deg');
    object.style.setProperty('--ry', ((event.clientX-rect.left)/rect.width-.5)*12+'deg');
  });
  art.addEventListener('pointerleave',reset);
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
  motion.addEventListener('change',()=>{reset();schedule();});
  paint();
  if (!motion.matches || !window.IntersectionObserver) return;
  [...find('.service-copy').children].forEach((el,i)=>reveal(el,55*i));
  const entries = new IntersectionObserver(items => {
    for (const item of items) if (item.isIntersecting) {
      entries.unobserve(item.target);
      reveal(item.target, item.target.matches('.floating')?245:0);
    }
  }, {threshold:.06});
  document.querySelectorAll('.show-window,.paper,.floating,.lab h2,.pitch,.instrument,.split h2,.deliverables li,.scope-invite,details,.inquiry-intro,.inquiry-editor,.inquiry-direct,.service-footer nav a').forEach(el=>entries.observe(el));
})();
