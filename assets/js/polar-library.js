/* Navigation dans les trois lectures longues. Aucun texte de partie en mémoire locale. */
window.NPReader = (() => {
  'use strict';
  const levels = [1, 1.125, 1.25, 1.4];
  const storageKey = 'np:reader:scale';
  let level = 0;
  try {
    const saved = Number(localStorage.getItem(storageKey));
    if (Number.isInteger(saved) && levels[saved]) level = saved;
  } catch { /* La lecture reste possible sans stockage. */ }
  const specs = {
    synopsis: ['p-synopsis-c', '.synopsis-beat', 'Le monde'],
    combat: ['p-combat-c', '.rsec h3', 'Système de combat'],
    reglement: ['p-regles-c', '.rsec h2', 'Règlement']
  };
  const names = ['Préambule', 'Hors roleplay', 'Roleplay', 'Sanctions', 'Dispositions', 'Glossaire', 'Mentions légales', 'Confidentialité'];
  const controllers = new WeakMap();
  let current = null, frame = 0;

  function meter() {
    frame = 0;
    if (!current) return;
    if (!current.panel.isConnected || !current.panel.closest('.tab-content.active') ||
        !current.bar.isConnected || !current.panel.getClientRects().length) {
      current = null;
      return;
    }
    const {panel, bar, headings, menu, progress, index} = current;
    const rect = panel.getBoundingClientRect();
    const threshold = bar.getBoundingClientRect().bottom + 28;
    const bottom = document.getElementById('main-tabs')?.getBoundingClientRect();
    const limit = bottom && bottom.width > bottom.height ? bottom.top : innerHeight;
    const atEnd = rect.bottom <= limit + 2;
    let active = 0;
    for (let i=1; i<headings.length; i++) {
      if (headings[i].getBoundingClientRect().top > threshold) break;
      active = i;
    }
    if (atEnd && rect.top < 0) active = headings.length - 1;
    if (index.textContent !== String(active + 1)) index.textContent = String(active + 1);
    if (document.activeElement !== menu && menu.selectedIndex !== active) menu.selectedIndex = active;
    const ratio = atEnd ? 1 : Math.max(0, Math.min(1, -rect.top / Math.max(1,rect.height - limit)));
    progress.style.transform = 'scaleX(' + ratio + ')';
  }
  function schedule() {
    if (current && !frame) frame = requestAnimationFrame(meter);
  }
  window.addEventListener('scroll', schedule, {passive:true});
  window.addEventListener('resize', schedule, {passive:true});

  function updateSize(reader) {
    reader.panel.style.setProperty('--np-reader-size', levels[level] + 'rem');
    reader.output.textContent = Math.round(levels[level]*100) + ' %';
    reader.down.disabled = level === 0;
    reader.up.disabled = level === levels.length - 1;
    schedule();
  }

  function build(id, panel, selector, name) {
    const headings = [...panel.querySelectorAll(selector)];
    if (!headings.length) return;
    const bar = document.createElement('nav');
    bar.setAttribute('aria-label', 'Lecture · ' + name);
    bar.className = 'np-reader';
    bar.innerHTML =
      '<div class="np-chapters">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" aria-hidden="true"><path d="M2 5Q7 3 12 6Q17 3 22 5V19Q17 17 12 20Q7 17 2 19ZM12 6V20M5 9Q7 8.5 9 9.5M15 9.5Q17 8.5 19 9"/></svg>' +
      '<span class="np-chapter-index" aria-hidden="true"><b>1</b> / ' + headings.length + '</span>' +
      '<select aria-label="Aller au chapitre"></select></div>' +
      '<div class="np-type-tools" role="group" aria-label="Taille du texte">' +
      '<button type="button" aria-label="Réduire le texte" title="Réduire le texte">A−</button>' +
      '<output aria-label="Taille du texte"></output>' +
      '<button type="button" aria-label="Agrandir le texte" title="Agrandir le texte">A+</button></div>' +
      '<i aria-hidden="true"></i>';
    const [down, up] = bar.querySelectorAll('button');
    const menu = bar.querySelector('select');
    const reader = {panel, bar, headings, menu, down, up, progress:bar.querySelector('i'),
      output:bar.querySelector('output'), index:bar.querySelector('b')};
    headings.forEach((heading, i) => {
      const title = id==='reglement' && headings.length===names.length ? names[i] :
        heading.textContent.trim().replace(/^[IVX]+\.\s+/, '');
      menu.add(new Option(title, String(i)));
      heading.tabIndex = -1;
    });
    function jump() {
      const target = headings[menu.selectedIndex];
      if (!target) return;
      const y = window.scrollY + target.getBoundingClientRect().top - bar.offsetHeight - 24;
      target.focus({preventScroll:true});
      window.scrollTo({top:Math.max(0,y),behavior:'instant'});
      schedule();
    }
    menu.addEventListener('change', jump);
    menu.addEventListener('blur', schedule);
    function scale(delta) {
      level = Math.max(0,Math.min(levels.length - 1, level + delta));
      const control = document.activeElement;
      updateSize(reader);
      if (control === up && up.disabled) down.focus({preventScroll:true});
      if (control === down && down.disabled) up.focus({preventScroll:true});
      try { localStorage.setItem(storageKey, String(level)); } catch {}
    }
    down.addEventListener('click', () => scale(-1));
    up.addEventListener('click', () => scale(1));
    panel.prepend(bar);
    panel.classList.add('np-book');
    controllers.set(panel, reader);
    return reader;
  }

  function mount(id) {
    const [target, selector, name] = specs[id];
    const panel = document.getElementById(target);
    if (!panel) return;
    const existing = controllers.get(panel);
    current = existing && panel.contains(existing.bar) ? existing : build(id, panel, selector, name);
    if (current) updateSize(current);
  }
  return {mount};
})();
