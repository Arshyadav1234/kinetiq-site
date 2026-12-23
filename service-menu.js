// Use links for destinations and a disclosure for the desktop navigation.
(() => {
  const picker = document.querySelector('.service-picker');
  const trigger = picker.querySelector('button');
  const mobile = matchMedia('(max-width:700px)');
  const close = () => trigger.setAttribute('aria-expanded', 'false');
  trigger.addEventListener('click', () => {
    trigger.setAttribute('aria-expanded', String(trigger.getAttribute('aria-expanded') !== 'true'));
  });
  document.addEventListener('pointerdown', e => {
    if (!picker.contains(e.target)) close();
  });
  document.addEventListener('focusin', e => {
    if (!picker.contains(e.target)) close();
  });
  picker.addEventListener('click', e => {
    if (e.target.closest('a')) close();
  });
  picker.addEventListener('keydown', e => {
    if (e.key === 'Escape' && trigger.getAttribute('aria-expanded') === 'true') {
      close();
      trigger.focus();
    }
  });
  mobile.addEventListener('change', close);
})();
