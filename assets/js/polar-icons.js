/* Dessins du Compagnon. Les commandes et les gabarits partagent une grille de
   24 unités. Un losange plein indique le nord ou un point de lumière. */
(() => {
  'use strict';
  const paths = {
    accueil: 'M2 11 12 2l10 9M4.5 9v12h5v-6a2.5 2.5 0 0 1 5 0v6h5V9M12 7v2',
    profil: 'M7.8 7a4.2 4.2 0 1 0 8.4 0 4.2 4.2 0 1 0-8.4 0ZM3.5 21c.1-4.8 3.4-7 8.5-7s8.4 2.2 8.5 7M8 15l4 4 4-4',
    fiche: 'M5 3h14v14l-7 4.5L5 17ZM9.1 9a2.9 2.9 0 1 0 5.8 0 2.9 2.9 0 1 0-5.8 0ZM7.5 16c1.2-3.1 7.8-3.1 9 0',
    journal: 'M4 20.5 16 8m-8.5 9L9 10Q11 4 22 2q-1 6-4 9l-3.5 1 1.5 1.5q-3 3.2-8.5 4ZM12 21h9',
    inventory: 'M8 6V4q0-2 2-2h4q2 0 2 2v2M4 8q0-2 2-2h12q2 0 2 2v11q0 2-2 2H6q-2 0-2-2Zm.2 2q1.5 3 5.8 3m4 0q4.3 0 5.8-3M10 12h4v4h-4Z',
    aventure: 'M2 20 8.5 9l2.5 4 5-9 6 16H2Zm5 0 4-7m2-3 3 2 2-2',
    evenements: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2Zm2-3v6m10-6v6M3 10h18M7 14h2m-2 3.5h2m4-1.5 1.5 1.5 3-4',
    univers: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0ZM7.5 16.5l2.8-6.2 6.2-2.8-2.8 6.2ZM10.3 10.3l3.4 3.4M12 1v4m0 14v4M1 12h4m14 0h4',
    cartes: 'M2.5 5 9 2.5 15 5l6.5-2.5V19L15 21.5 9 19l-6.5 2.5ZM9 2.5V19m6-14v16.5',
    synopsis: 'M2 19h20M4 15a8.2 8.2 0 1 1 16 0M3 16l5-6 2 2.5L13 9l7 7M7 22h10',
    serments: 'm12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4ZM5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
    bestiaire: 'M3 3q0 6 6 6L7 3m14 0q0 6-6 6l2-6M3 11l4 2 3 8h4l3-8 4-2M7 13l2-4h6l2 4m-7 1 .5.5m3.5-.5-.5.5M11 18h2',
    'premiers-pas': 'M12 6Q8 3 2 4.5v15Q8 18 12 21q4-3 10-1.5v-15Q16 3 12 6v15M6 9h2m-2 4h2M16 5v8l2-2 1.6 1.5V4.4',
    reglement: 'M5 2.5h10L20 8v13.5H5ZM14 3v6h5M9 13h7m-7 4h5',
    archives: 'M4 3h15a2 2 0 0 1 2 2v2h-4M7 17V6q0-3-3-3T1 7h3m12 10H4q0 4 3 4h12q-3 0-3-4ZM19 3q-3 0-3 3v11M10 8h3m-3 4h3',
    combat: 'M12 2 22 8v9l-10 5-10-5V8ZM2 8l10 5 10-5M12 13v9M7 11l5-9 5 9',
    'combat-mj': 'M3 3l4 1 12 13-2 2L4 7Zm10 16 6-6m-1 5 3 3M14 8l3-4 4-1-1 4-4 4M8 14l-3 3 2 2 3-3M5 13l6 6m-5-1-3 3',
    outils: 'M2 7 12 2l10 5-10 5Zm0 5 10 5 10-5M2 17l10 5 10-5',
    edit: 'M3 21l1-5L18 2l4 4L8 20ZM15 5l4 4M5 15l4 4M14 21h7',
    stats: 'M4 20V10m8 10V4m8 16v-7M1 14h6m2-6h6m2 8h6',
    branch: 'M6 22V8m0 9c0-6 12 0 12-9M3 5a3 3 0 1 1 6 0 3 3 0 1 1-6 0Zm12 0a3 3 0 1 1 6 0 3 3 0 1 1-6 0Z',
    'panel-mj': 'M1.5 12q10.5-13 21 0-10.5 13-21 0ZM8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0Zm4-10v1.5m0 17V22M4 5l1 1m14 0 1-1',
    joueurs: 'M5.5 8a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0ZM2 20q0-6 7-6t7 6M16 5a3.2 3.2 0 1 1 0 6.4M18 14q4 1 4 5',
    apparitions: 'M4 21V10a8 8 0 1 1 16 0v11M8 21V10a4 4 0 1 1 8 0v11M2 21h20M12 10l2 4-2 4-2-4Z',
    'bestiaire-admin': 'M5 14q2-6 5-6t5 6q.4 4-5 2-5.5 2-5-2ZM3 8l-1-2m6-2-.5-2M13 4l1-2m3 6 1-2M12 22l2-4 6-6 2 2-6 6Z',
    'serments-admin': 'M10 2l2 6 6 2-6 2-2 6-2-6-6-2 6-2ZM13 22l1-3 6-6 2 2-6 6ZM4 17v3m-1.5-1.5h3',
    database: 'M4 6a8 3.5 0 1 0 16 0A8 3.5 0 1 0 4 6Zm0 0v12a8 3.5 0 0 0 16 0V6M4 12a8 3.5 0 0 0 16 0',
    collection: 'M2 9 7 3h10l5 6-10 13ZM2 9h20M12 22 8 9l4-6 4 6-4 13',
    memory: 'M5 18V4a2 2 0 0 1 2-2h12v19H7a2 2 0 1 1 0-4h12M9 2v15M13 2v9l2-2 2 2V2',
    dossiers: 'M2 6q0-2 2-2h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2ZM2 10h20M6 15h5',
    reload: 'M20 5v6h-6m6 0a8 8 0 1 0-1.5 6',
    logout: 'M13 3H4v18h9M10 12h12l-5-5m5 5-5 5',
    search: 'M17.5 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 5.5 6 6',
    bell: 'M3 18q3-3 3-8a6 6 0 0 1 12 0q0 5 3 8ZM12 2v2m-2 16q2 3 4 0',
    menu: 'M3 6h18M3 12h6m6 0h6M3 18h18',
    close: 'M5 5l14 14m0-14L5 19',
    back: 'M21 12H3m8-8-8 8 8 8',
    right: 'M3 12h18m-8-8 8 8-8 8',
    down: 'M5 9l7 7 7-7',
    check: 'M3 12l6 6L21 5',
    plus: 'M3 12h18M12 3v18',
    enter: 'M21 5v10H3m6-6-6 6 6 6',
    pv: 'M12 21 3.5 12.5C-2 6 7 0 12 6.5 17 0 26 6 20.5 12.5ZM7 12h3l1.5-3 1.5 6 1.5-3H17',
    ep: 'M14 2 4 14h7l-1 8 10-12h-7Z',
    em: 'M12 2 5 10l7 12 7-12ZM5 10h14m-7-8v20M2 3v4M0 5h4m17 11v4m-2-2h4',
    helmet: 'M3 13V9a9 7 0 1 1 18 0v4l-3 7-4 2v-9l5-3M10 22l-4-2-3-7m2-3 5 3v9M12 2v6',
    armor: 'M9 3Q12 8 15 3l6 3q-4 5-2 8l-1 5-6 3-6-3-1-5q2-3-2-8ZM12 10v8M6 9l6 3 6-3M6 16l6 3 6-3',
    boots: 'M4 3h10l-1 10 7 3q2 1 2 5H3v-6l2-3ZM5 7h8M3 17h7l4-4M7 21v-4',
    blesse: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
    saignement: 'M12 2q7 9 7 13a7 7 0 0 1-14 0q0-4 7-13Zm-3 13q0 2 2 3',
    empoisonne: 'M7 16Q3 14 3 10a9 8 0 1 1 18 0q0 4-4 6v5H7ZM7 10l2 2m8-2-2 2m-5 6v3m4-3v3',
    brulure: 'M11 2q7 5 5 10l3-3q6 10-6 13-12-1-8-11l2 3Q6 10 11 2Zm1 11q-5 7 0 9 5-2 0-9Z',
    gel: 'M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M4 11l3-2-1-4m14 8-3 2 1 4M4 13l3 2-1 4m14-8-3-2 1-4',
    etourdi: 'M3 11c0-6 18-6 18 0s-15 6-15 1 10-4 10-1M4 3v3M2.5 4.5h3M17 16v5m-2.5-2.5h5',
    entrave: 'M10 7l2-2a5 5 0 1 1 7 7l-2 2M7 10l-2 2a5 5 0 1 0 7 7l2-2M8 16l8-8',
    aveugle: 'M3 3l18 18M6 7l-4 5q6 8 14 5M9 6q8-2 13 6l-3 4M9 9a4 4 0 0 0 6 6',
    silence: 'M3 8h4l6-5v18l-6-5H3Zm14 2 5 5m0-5-5 5',
    peur: 'M5 21V9a7 7 0 1 1 14 0v12l-4-2-3 2-3-2ZM9 9v2m6-2v2m-5 5q2-3 4 0',
    fragilise: 'M3 15 15 3q2-2 5 1t1 5L9 21q-2 2-5-1t-1-5ZM8 10l6 6M10 8l6 6',
    renforce: 'M12 2 4 6q0 12 8 16 8-4 8-16ZM12 8v8m-4-4h8'
  };
  const facets = {
    menu:'M12 9.25 14.5 12 12 14.75 9.5 12Z',
    serments:'M12 7 13.3 10.7 17 12l-3.7 1.3L12 17l-1.3-3.7L7 12l3.7-1.3Z',
    univers:'M10.3 10.3l6.2-2.8-2.8 6.2Z',
    'panel-mj':'M12 9.5 14 12l-2 2.5-2-2.5Z',
    journal:'M10.2 12.4Q12 7 19 5Z'
  };
  const aliases = {
    inspire:'serments', serment:'serments', branche:'branch', creature:'bestiaire',
    'home-public':'accueil', 'login-public':'profil', 'register-public':'aventure', 'premiers-pas-public':'premiers-pas'
  };
  // Only local, constant keys make it into SVG markup.
  function svg(name, rail = false) {
    if (typeof name !== 'string') return '';
    const key = Object.hasOwn(aliases,name) ? aliases[name] : name;
    if (!Object.hasOwn(paths,key)) return '';
    return '<svg class="np-picto' + (rail ? ' au-icon' : '') + '" data-symbol="' + key +
      '" aria-hidden="true" focusable="false" width="1.15em" height="1.15em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="' + paths[key] + '"/>' +
      (facets[key] ? '<path stroke="none" fill="currentColor" d="' + facets[key] + '"/>' : '') + '</svg>';
  }
  window.NPPolarIcons = Object.freeze({svg});

  function mark(element, key, rail = false) {
    if (!element || element.querySelector(':scope > .np-picto')) return;
    const markup = svg(key, rail);
    if (!markup) return;
    const old = element.querySelector(':scope > svg[aria-hidden="true"]');
    if (old) old.remove();
    element.insertAdjacentHTML('afterbegin', markup);
  }

  function navigation(root) {
    if (!root) return;
    const controls = {
      'dd-aventure-btn':'aventure', 'dd-joueurs-btn':'univers', 'dd-staff-btn':'outils',
      'burger-btn':'menu', 'au-search-btn':'search', 'notif-bell':'bell'
    };
    for (const [id, key] of Object.entries(controls)) mark(root.getElementById(id), key, true);
    for (const item of root.querySelectorAll('.au-nav-btn[data-app-tab], .au-nav-btn[data-sheet-tab], .drawer-item[data-drawer-page]')) {
      mark(item, item.dataset.appTab || item.dataset.sheetTab || item.dataset.drawerPage, true);
    }
    // Buttons keep their labels, event handlers and badges. The route is
    // taken from the site's own menu definitions, never from a player's text.
    for (const item of root.querySelectorAll('.nav-dropdown-item')) {
      const action = item.getAttribute('onclick') || '';
      const key = item.dataset.appTab || action.match(/switchDropTab\('([a-z-]+)'/)?.[1] ||
        (action.includes('forceOpenOwnProfile') ? 'fiche' :
         action.includes('openFirstSteps') ? 'premiers-pas' :
         action.includes('np-sheet-stories') ? 'journal' :
         action.includes('np-sheet-inventory') ? 'inventory' :
         action.includes('location.reload') ? 'reload' : null);
      if (!svg(key)) continue;
      const icon = item.querySelector('.nav-item-icon') || document.createElement('span');
      if (!icon.parentNode) item.prepend(icon);
      icon.classList.add('nav-item-icon');
      icon.setAttribute('aria-hidden','true');
      icon.replaceChildren();
      mark(icon, key);
    }
    for (const button of root.querySelectorAll('#hdr-back, #mobile-drawer button[aria-label="Fermer le menu"]')) {
      if (!button.hasAttribute('aria-label')) continue;
      button.replaceChildren();
      mark(button, button.id === 'hdr-back' ? 'back' : 'close');
    }
  }
  // Populate the inert templates once so all login/logout cycles inherit
  // the same controls without observing the whole document.
  navigation(document);
  for (const id of ['tpl-mobile-drawer','tpl-staff-nav']) navigation(document.getElementById(id)?.content);
  for (const [selector,key] of [
    ['.np-nav-login','profil'], ['.np-public-nav [data-public-section="np-home-content"]','accueil'],
    ['.np-public-nav [data-public-section="np-univers"]','univers'],
    ['.np-public-nav [data-public-section="np-serments"]','serments'],
    ['.np-public-nav [onclick*="openFirstSteps"]','premiers-pas'],
    ['.np-public-nav [onclick*="s-hrp"]','reglement']
  ]) mark(document.querySelector(selector), key);

  // Each of these renderers replaces its own immediate children. No subtree
  // watch, no rerender on scroll or character edits. The pictos live below
  // the directly observed elements and cannot retrigger the callback.
  const watched = new WeakSet();
  function watchRender(id, decorate) {
    const root = document.getElementById(id);
    if (!root || watched.has(root)) return;
    watched.add(root);
    decorate(root);
    new MutationObserver(() => decorate(root)).observe(root,{childList:true});
  }
  // The private shells are emptied before authentication. Rebind only the
  // regenerated nodes, without retaining a previous character's elements.
  const statusNames = new Map(Object.entries(window.STATUT_EFFECTS || {}).map(([id,effect]) => [effect.label,id]));
  watchRender('fiche', sheet => {
    for (const [selector,key] of [
      ['.np-sheet-back','accueil'], ['#p-statuts-card .card-title','blesse'],
      ['.np-sheet-equipment-card .card-title','armor'],
      ['.np-sheet-status-grid .card:has(#p-gems) .card-title','collection'],
      ['#np-sheet-inventory .card-title','inventory']
    ]) mark(sheet.querySelector(selector), key);
    for (const key of ['pv','ep','em']) {
      mark(document.getElementById(key + '-v')?.previousElementSibling, key);
    }
    watchRender('p-equip', root => {
      for (const [slot,key] of [['h','helmet'],['c','armor'],['l','boots']]) {
        mark(root.querySelector('#esl-' + slot + ' > .esll'), key);
      }
    });
    watchRender('p-av', root => {
      const pencil = root.querySelector('.np-sheet-avatar-edit .av-overlay[aria-hidden="true"]');
      if (pencil) {
        pencil.replaceChildren();
        mark(pencil,'edit');
      }
    });
    watchRender('shero-admin-btns', root => {
      const labels = new Map([['✎ Stats','stats'],['⇄ Serment','serments'],['⇄ Branche','branch']]);
      for (const label of root.querySelectorAll('button > span')) {
        const key = labels.get(label.textContent);
        if (!key) continue;
        label.textContent = label.textContent.slice(2);
        mark(label,key);
      }
    });
    for (const id of ['p-statuts-content','p-inv-statuts']) {
      watchRender(id,root => {
        for (const label of root.querySelectorAll('.np-sheet-effects > li > strong')) {
          mark(label, statusNames.get(label.textContent));
        }
      });
    }
  });
  watchRender('panel-mj', () => watchRender('p-mj-panel', root => {
    mark(root.querySelector('.mj-header > .mj-button:first-of-type'),'reload');
    mark(root.querySelector('.mj-open-memory'),'memory');
    mark(root.querySelector('.mj-open-dossiers'),'dossiers');
  }));
  watchRender('p-accueil-c', root => {
    mark(root.querySelector('.au-round[data-au-route="journal"]'),'journal',true);
    // Distinguish the staff cards that otherwise share the fallback eye.
    for (const route of ['joueurs','bestiaire-admin','apparitions','combat-mj']) {
      const art = root.querySelector('.au-tile[data-au-route="' + route + '"] .au-engraving');
      if (art) {
        art.replaceChildren();
        mark(art, route);
      }
    }
  });
})();
