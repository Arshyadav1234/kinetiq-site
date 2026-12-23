// These examples are local interactions. They never send a draft or enquiry.
(() => {
  const compare = document.querySelector('.study-compare');
  if (compare) {
    const slider = compare.querySelector('input');
    function update() {
      const amount = slider.valueAsNumber;
      compare.style.setProperty('--split', amount + '%');
      compare.dataset.end = String(amount === 0 || amount === 100);
      slider.setAttribute('aria-valuetext', amount + '% original, ' + (100 - amount) + '% redesign');
    }
    slider.addEventListener('input', update);
    document.querySelectorAll('[data-split]').forEach(button => {
      button.addEventListener('click', () => {
        slider.value = button.dataset.split;
        update();
      });
    });
    update();
  }

  const desk = document.querySelector('.study-news');
  if (desk) {
    const controls = [...desk.querySelectorAll('[data-review]')];
    const label = desk.querySelector('[data-draft-label]');
    const title = desk.querySelector('[data-draft-text]');
    const note = desk.querySelector('[data-review-note]');
    const outcomes = {
      reset: [label.textContent, title.textContent, note.textContent],
      revise: ['Revised headline', 'Ferry terminal could reopen Friday if it passes inspection', 'The timing and condition are now in the headline. The creator still decides whether to publish.'],
      hold: ['Held for confirmation', 'Awaiting the inspection result', 'The terminal has a proposed date. Wait for the port authority to confirm the result before reporting a reopening.']
    };
    controls.forEach(button => button.addEventListener('click', () => {
      const choice = button.dataset.review;
      [label.textContent, title.textContent, note.textContent] = outcomes[choice];
      if (choice === 'reset') controls[0].focus({preventScroll:true});
      controls.forEach(option => {
        if (option.dataset.review === 'reset') option.hidden = choice === 'reset';
        else option.setAttribute('aria-pressed', String(option === button));
      });
    }));
  }

  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !window.IntersectionObserver || !Element.prototype.animate) return;
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      reveal.unobserve(entry.target);
      if (!entry.target.contains(document.activeElement)) {
        entry.target.animate([{opacity:.25,transform:'translateY(20px)'},{opacity:1,transform:'none'}],
          {duration:600, easing:'cubic-bezier(.16,.7,.27,1)'});
      }
    }
  });
  document.querySelectorAll('.study-copy section,.study-end h2,.next-study').forEach(el => reveal.observe(el));
})();
