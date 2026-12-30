/* Ergonomie des rails et des menus. Le routeur garde les droits, l’historique
   et la gestion du retour. Les raccourcis ne ciblent que des boutons visibles. */
(() => {
  'use strict';
  const rail = document.getElementById('main-tabs');
  const drawerRoot = document.getElementById('mobile-drawer-root');
  if (!rail || !drawerRoot) return;

  const isVisible = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const choices = (scope, selector = 'button:enabled') =>
    Array.from(scope.querySelectorAll(selector)).filter(isVisible);
  const railChoices = scope => choices(scope, 'button:enabled:not(.nav-dropdown-item)');
  const mobile = matchMedia('(max-width:760px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  // Le portail de la liste flotte à la fin de body. Lier le groupe à son
  // bouton et identifier la destination courante même après un retour arrière.
  function showDestination(trigger) {
    const menu = document.getElementById(trigger.getAttribute('aria-controls'));
    if (!menu?.classList.contains('open')) return;
    menu.setAttribute('role', 'group');
    menu.setAttribute('aria-labelledby', trigger.id);
    for (const item of menu.querySelectorAll('.nav-dropdown-item')) {
      const action = item.getAttribute('onclick') || '';
      const target = item.dataset.appTab || action.match(/switchDropTab\('([\w-]+)'/)?.[1] ||
        (action.includes('forceOpenOwnProfile(') ? 'fiche' : action.includes('openFirstSteps(') ? 'premiers-pas' : '');
      if (target && target === window._navCurrent) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    }
    // Un ancien défilement ne doit pas masquer les premières actions à la réouverture.
    menu.scrollTop = 0;
  }

  function jumpTo(section, drawer) {
    const first = choices(section, '.drawer-item:enabled')[0];
    if (!first) return;
    const top = section.getBoundingClientRect().top - drawer.getBoundingClientRect().top +
      drawer.scrollTop - drawer.firstElementChild.offsetHeight;
    first.focus({preventScroll: true});
    drawer.scrollTo({top: Math.max(0, top), behavior: reduced.matches ? 'instant' : 'smooth'});
  }

  function hasOwnCharacter() {
    if (!document.querySelector('#s-app.has-character')) return false;
    // Pour le staff, CU.pid peut aussi désigner la fiche consultée à des
    // fins de gestion. Seule la liaison du compte autorise ce raccourci.
    const user = window.CU;
    if (!user?.pid) return false;
    if (user.role === 'joueur') return true;
    return window.getAccountByPseudo?.(user.pseudo || user.name)?.pid === user.pid;
  }

  function prepareDrawer() {
    const drawer = document.getElementById('mobile-drawer');
    if (!drawer || drawer.inert) return;
    const header = drawer.firstElementChild;
    const profile = drawer.querySelector('[data-drawer-page="fiche"]');
    const linked = hasOwnCharacter();
    const previous = drawer.querySelector('[data-drawer-page="inventory"]');
    if (!linked) previous?.remove();
    if (profile && linked && !previous) {
      const item = document.createElement('button');
      item.className = 'drawer-item';
      item.type = 'button';
      item.dataset.drawerPage = 'inventory';
      item.textContent = 'Inventaire';
      const icon = document.querySelector('#dd-aventure-menu [onclick*="np-sheet-inventory"] svg');
      if (icon) item.prepend(icon.cloneNode(true));
      else if (window.NPPolarIcons?.svg) item.insertAdjacentHTML('afterbegin', window.NPPolarIcons.svg('inventory'));
      item.querySelector('svg')?.classList.add('au-icon');
      item.addEventListener('click', () => {
        window.closeMobileDrawer();
        if (hasOwnCharacter()) window.openOwnChapter('np-sheet-inventory');
      });
      profile.after(item);
    }
    if (header.querySelector('.np-drawer-jumps')) return;
    const jumps = document.createElement('div');
    jumps.className = 'np-drawer-jumps';
    jumps.setAttribute('role', 'group');
    jumps.setAttribute('aria-label', 'Aller à une rubrique du menu');
    const sections = [
      ['Espace', profile?.parentElement],
      ['Univers', drawer.querySelector('[data-drawer-page="synopsis"]')?.parentElement],
      ['Staff', document.getElementById('drawer-staff-section')]
    ];
    for (const [label, section] of sections) {
      if (!section || !isVisible(section)) continue;
      const jump = document.createElement('button');
      jump.type = 'button';
      jump.textContent = label;
      jump.setAttribute('aria-label', 'Aller à la rubrique ' + label);
      jump.addEventListener('click', () => jumpTo(section, drawer));
      jumps.append(jump);
    }
    if (jumps.childElementCount > 1) header.append(jumps);
  }

  // Les seuls changements observés sont l'ouverture explicite d'un des menus.
  // Pas d'observation des pages, des données ou de la saisie.
  new MutationObserver(records => {
    for (const {target} of records) {
      if (target.getAttribute('aria-expanded') !== 'true') continue;
      if (target.id === 'burger-btn') prepareDrawer();
      else if (target.classList.contains('nav-dropdown-btn')) showDestination(target);
    }
  }).observe(rail, {subtree: true, attributes: true, attributeFilter: ['aria-expanded']});

  mobile.addEventListener('change', event => {
    if (event.matches && rail.querySelector('.nav-dropdown-btn.open')) {
      window._closeAllNavDrops();
      document.getElementById('burger-btn')?.focus({preventScroll: true});
    }
  });

  function focusEntry(button) {
    if (!button) return;
    button.focus({preventScroll: true});
    button.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'instant'});
  }

  const normalize = str => str.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/^[^\p{L}]+/u,'').toLowerCase();
  function navigate(event, items, vertical) {
    const index = items.indexOf(event.target);
    if (index < 0) return;
    let dest;
    if (event.key === 'Home') dest = items[0];
    else if (event.key === 'End') dest = items.at(-1);
    else if (event.key === (vertical ? 'ArrowUp' : 'ArrowLeft')) dest = items.at(index - 1);
    else if (event.key === (vertical ? 'ArrowDown' : 'ArrowRight')) dest = items[(index + 1) % items.length];
    else if (/^\p{L}$/u.test(event.key)) {
      const key = normalize(event.key);
      dest = items.slice(index + 1).concat(items.slice(0, index + 1))
        .find(item => normalize(item.textContent.trim()).startsWith(key));
    }
    if (!dest) return;
    event.preventDefault();
    focusEntry(dest);
  }

  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
        !(event.target instanceof HTMLButtonElement)) return;
    const button = event.target;
    const menu = button.closest('#nav-dropdown-root .nav-dropdown-menu.open');
    if (menu) {
      const trigger = document.getElementById(menu.dataset.ownerDrop + '-btn');
      if (!trigger) return;
      const items = choices(menu);
      // Reprendre l'ordre de tabulation du rail malgré le déplacement du menu.
      if (event.key === 'ArrowLeft' || (event.key === 'Tab' &&
          button === (event.shiftKey ? items[0] : items.at(-1)))) {
        const row = railChoices(rail);
        const next = event.key === 'Tab' && !event.shiftKey ? row[row.indexOf(trigger) + 1] : trigger;
        window._closeAllNavDrops();
        if (next) {
          event.preventDefault();
          next.focus({preventScroll: true});
        } else {
          // Dernier groupe du rail. Tab suit ensuite son ordre natif.
          trigger.focus({preventScroll: true});
        }
      } else navigate(event, items, true);
      return;
    }
    const nav = button.closest('#main-tabs,.np-public-nav');
    if (nav) {
      if (button.matches('.nav-dropdown-btn') && event.key === 'ArrowRight') {
        event.preventDefault();
        if (!button.classList.contains('open')) button.click();
        const list = document.getElementById(button.getAttribute('aria-controls'));
        if (list) focusEntry(choices(list)[0]);
      } else {
        if (button.matches('.nav-dropdown-btn.open') && event.key === 'Tab' && !event.shiftKey) {
          const list = document.getElementById(button.getAttribute('aria-controls'));
          if (list) {
            event.preventDefault();
            focusEntry(choices(list)[0]);
          }
          return;
        }
        if (button.matches('.nav-dropdown-btn.open') && /^(Arrow|Home|End|Tab)/.test(event.key))
          window._closeAllNavDrops();
        navigate(event, railChoices(nav), !mobile.matches);
      }
      return;
    }
    const drawer = button.closest('#mobile-drawer:not([inert])');
    if (drawer && button.classList.contains('drawer-item'))
      navigate(event, choices(drawer, '.drawer-item:enabled'), true);
    else if (drawer && button.closest('.np-drawer-jumps'))
      navigate(event, choices(button.parentElement), false);
  });
})();
