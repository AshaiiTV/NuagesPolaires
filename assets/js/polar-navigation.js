/* Le menu est commun au clavier, à la souris et au tactile. Les entrées
   secondaires ne répètent pas les destinations de la barre principale. */
(() => {
  'use strict';
  const root = document.getElementById('mobile-drawer-root');
  if (!root) return;
  const chapters = {inventory:'np-sheet-inventory', journal:'np-sheet-stories'};
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const choices = (scope, selector = 'button:enabled') => Array.from(scope.querySelectorAll(selector)).filter(visible);
  function linked() {
    const user = window.CU;
    if (!user?.pid || !document.querySelector('#s-app.has-character')) return false;
    return user.role === 'joueur' || window.getAccountByPseudo?.(user.pseudo || user.name)?.pid === user.pid;
  }
  function chapter() {
    if (window._navCurrent !== 'fiche') return '';
    const target = document.activeElement?.closest?.('#np-sheet-inventory,#np-sheet-stories')?.id;
    const id = target || history.state?.sheet?.chapter;
    return Object.keys(chapters).find(key=>chapters[key] === id) || '';
  }
  function prepare(drawer) {
    const mine = linked();
    const current = chapter() || window._navCurrent;
    for (const item of drawer.querySelectorAll('[data-drawer-page]')) {
      const route = item.dataset.drawerPage;
      if (Object.hasOwn(chapters,route)) item.hidden = !mine;
      if (route === 'archives') item.hidden = !_canUseTabNow(route) || (!mine && roleKey(CU) === 'joueur');
      if (route === current) item.setAttribute('aria-current','page');
      else item.removeAttribute('aria-current');
    }
    for (const section of drawer.querySelectorAll('.np-menu-groups section')) {
      section.hidden = !section.querySelector('button:not([hidden])');
    }
  }
  window.NPMenu = Object.freeze({prepare});
  root.addEventListener('click', event => {
    const item = event.target.closest('button[data-drawer-page]');
    if (!item || item.hidden || !window.CU || item.closest('[inert]')) return;
    const route = item.dataset.drawerPage;
    closeMobileDrawer();
    if (route === 'logout') return logout(true);
    if (route === 'reload') return location.reload();
    if (route === 'profil') return openSettings('compte');
    if (route === 'premiers-pas') return openFirstSteps();
    if (Object.hasOwn(chapters,route)) {
      if (linked()) openOwnChapter(chapters[route]);
      return;
    }
    if (_canUseTabNow(route)) switchDropTab(route);
  });

  // Le pavé d'entrées se parcourt selon les positions réellement affichées,
  // y compris si un rôle masque des outils ou si le téléphone pivote.
  function nearest(button, items, key) {
    const rect = button.getBoundingClientRect();
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    const direction = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1;
    let best, score = Infinity;
    for (const item of items) {
      const r = item.getBoundingClientRect();
      const dx = (r.left+r.right-rect.left-rect.right)/2;
      const dy = (r.top+r.bottom-rect.top-rect.bottom)/2;
      const distance = (horizontal ? dx : dy) * direction;
      const offset = Math.abs(horizontal ? dy : dx);
      if (distance < 2 || (horizontal && offset > 34)) continue;
      const value = distance + offset * 1.6;
      if (value < score) { best = item; score = value; }
    }
    return best;
  }
  const normalize = str => str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
        !(event.target instanceof HTMLButtonElement)) return;
    const button = event.target;
    const nav = button.closest('#main-tabs,.np-public-nav');
    const menu = button.closest('#mobile-drawer:not([inert])');
    if (!nav && !menu) return;
    const items = choices(nav || menu);
    const index = items.indexOf(button);
    if (index < 0) return;
    let target;
    if (event.key === 'Home') target = items[0];
    else if (event.key === 'End') target = items.at(-1);
    else if (/^\p{L}$/u.test(event.key)) {
      const key = normalize(event.key);
      target = items.slice(index+1).concat(items.slice(0,index+1)).find(b => normalize(b.textContent).startsWith(key));
    } else if (event.key.startsWith('Arrow')) {
      if (menu) target = nearest(button,items,event.key);
      else {
        const vertical = getComputedStyle(nav).flexDirection.startsWith('column');
        if (event.key === (vertical ? 'ArrowUp' : 'ArrowLeft')) target = items.at(index-1);
        if (event.key === (vertical ? 'ArrowDown' : 'ArrowRight')) target = items[(index+1)%items.length];
        if (button.id === 'burger-btn' && event.key === (vertical ? 'ArrowRight' : 'ArrowUp')) {
          event.preventDefault();
          button.click();
          const first = choices(root,'.drawer-item:enabled')[0];
          if (first) first.focus({preventScroll:true});
          return;
        }
      }
    }
    if (target) {
      event.preventDefault();
      target.focus({preventScroll:true});
      if (menu) target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    }
  });
})();
