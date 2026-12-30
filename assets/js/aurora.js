/* Connected home. Actions delegate to the companion’s existing routes. */
(function () {
  'use strict';
  const arrow = '<svg class="au-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';
  const quill = '<svg class="au-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M3 21 15 9M6 18l1-8 7-7c5-4 11 2 7 7l-3 3h-5l2.5 2.5L13 18Z"/></svg>';
  const peaks = '<svg class="au-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M2 19l5-8 2 3 6-10 7 15ZM7 19l2-5m3-5 3 2 2-2"/></svg>';
  function avatarInitial(character) {
    const name = String(character?.name || CU.pseudo || CU.name || '').trim();
    return (Array.from(name)[0] || '✦').toLocaleUpperCase('fr-FR');
  }

  // Objects and landmarks, never a stock face for a player's identity.
  const drawings = {
    'journal':'<path d="M24 28L8 37V84l52-5 16-10V29M10 80l50-5 12-6M15 35l10-6 34-3 13 3M60 75V29M25 29l1 48M34 41l12-1m-12 6 9-1m-9 6 5-1M19 38v35"/><path d="M45 67Q63 30 88 12M53 51Q51 16 93 9Q93 21 84 32l-8 3 6 .5q-7 11-27 16" fill="#60483b"/><path d="M46 66Q62 34 88 13M65 36l1-9m4 4 9-3M60 43l9-2"/>',
    'inventory':'<path d="M16 43C15 29 24 20 37 20H66C79 20 87 27 86 43L84 74Q83 82 75 82H25Q16 82 16 72Z M40 20q0-12 10-12t11 12M16 33Q17 58 51 58T86 33M23 39q6 13 25 13m7 0q18-1 24-13M13 44H8V65h8m70-21h7v22h-8M41 78H23l-2-14m39 14h18l2-14"/><path d="M45 33h11v35l-5 5-6-5Z" fill="#524437"/><rect x="42" y="52" width="17" height="11" rx="2"/><path d="M51 53v6M31 20v17m39-17v17M28 34h6m33 0h6M50 25v4"/>',
    'synopsis':'<path d="M5 70l18-21 7 9 23-38 13 25 7-5 21 30M29 70l19-30-10 30m19-47-2 21 6 10-2-11 13 18M8 73h82M22 78h48m-36 5h24M21 36A30 30 0 0 1 77 28M8 58h13M68 65h24M40 89h12"/><path d="m81 20 2 7 6 1-6 2-2 7-2-7-6-2 6-1Z" fill="currentColor"/>',
    'bestiaire':'<path d="M34 40Q4 35 13 9q4 26 26 25M27 32Q18 19 24 7M36 35l-3-18M65 40Q88 34 88 11Q82 30 61 34M71 30l4-22m5 17 10-3M62 31l-2-16M23 39l7 8-3 20-10 8 6 9 13-1 14 9 27-32-3-15-9-5-7 9-12 1-7-8ZM37 80l-8-2 10-15 1-9M54 57l4-8M51 79l12-15 5-13M72 59l-3 10M32 63l5-3-4 5ZM20 76l4 4 3-4Z"/><path d="M43 69l-4 7 7 10 5 5 15-12 7-15"/>',
    'combat':'<path d="M50 9 86 29 91 66 50 91 10 66 14 29Z M50 9 31 39 14 29M50 9 70 39 86 29M10 66 31 39H70L91 66 50 70Z M31 39 50 70 70 39M50 70v21M17 59l9-15m55 15-7-15M38 35l12-19M57 35l-7-11M18 72l24 14M56 87l22-14"/><path d="m50 44 2 6 5 1-5 2-2 6-1-6-6-2 6-1Z" fill="currentColor"/>',
    'premiers-pas':'<circle cx="50" cy="50" r="32"/><path d="M50 4V19M50 81V96M4 50H19M81 50H96M22 22l6 6M72 72l6 6M22 78l6-6M72 28l6-6M50 24v4M50 72v4M24 50h4m44 0h4M32 68l10-25 26-11-11 25Z"/><path d="M42 43l15 14L68 32Z" fill="currentColor"/>',
    archives:'<path d="M22 18h54a8 8 0 0 1 8 8v6H69M34 77H16a9 9 0 0 0 9 10h39a7 7 0 0 0 7-7V27a9 9 0 0 1 6-9M25 77V26a8 8 0 0 0-8-8h8M32 77h24a10 10 0 0 0 8 10M35 32h26m-26 8h19m-19 8h13"/><circle cx="61" cy="58" r="10"/><path d="m55 66-4 12 7-3 5 5 2-13M61 52v12m-5-6h10"/>',
    reglement:'<path d="M9 24q24-9 41 6 17-15 41-6v54q-23-8-41 5-18-13-41-5zm41 6v53M19 36q11-3 22 2m-22 8q11-3 22 2m-22 8q11-3 22 2m19 5q11-6 22-4"/><path d="m71 26 2 11 9 2-9 3-2 10-3-10-9-3 9-2Z" fill="currentColor"/>',
    serments:'<path d="M14 66 27 33 49 48 67 15 86 66 46 83 27 33m22 15 37 18M46 83l3-35M27 33l40-18" opacity=".8"/><path fill="currentColor" d="M49 28 53 44 68 48 53 52 49 67 45 52 30 48 45 44Z"/><g fill="#203647"><circle cx="27" cy="33" r="4"/><circle cx="67" cy="15" r="4"/><circle cx="86" cy="66" r="3"/><circle cx="46" cy="83" r="3"/><circle cx="14" cy="66" r="3"/></g>',
    evenements:'<rect x="14" y="23" width="72" height="62" rx="8"/><path d="M30 14v18m40-18v18M14 43h72M28 56h6m12 0h6M28 68h6m12 0h6m11-3 5 5 9-13"/>',
    collection:'<path d="M50 8 86 36 50 91 14 36Zm0 0L34 36l16 55 16-55zM14 36h72M4 78h17m-9-9v17M82 12v13m-7-6h14"/>',
    'panel-mj':'<path d="M5 50Q50-6 95 50 50 106 5 50ZM50 7v9M24 13l6 9m40 0 6-9m-26 71v9"/><circle cx="50" cy="50" r="20"/><path fill="currentColor" d="m50 37 3 10 8 3-8 3-3 10-3-10-8-3 8-3Z"/>',
    joueurs:'<path d="M31 22q19 0 19 29Q30 46 31 22Zm38 0q-19 0-19 29 20-5 19-29ZM50 51v38M14 29v15m72-15v15M14 65q3-18 17-16m55 16q-3-18-17-16M25 80q1-18 25-18t25 18"/>',
    apparitions:'<path d="M24 81V40a26 26 0 0 1 52 0v41M16 81h68M34 81V42a16 16 0 0 1 32 0v39M50 42v25M40 54h20M50 7v10M11 46h13m52 0h13"/>'
  };
  function tileArt(route, character, avatar) {
    const identity = route === 'fiche' || route === 'profil';
    const drawing = drawings[route] || drawings[route === 'combat-mj' ? 'combat' : 'panel-mj'];
    const portrait = avatar ? '<img class="au-tile-portrait" src="' + _imageAttr(avatar) + '" alt="" onerror="this.remove()">' : '';
    const motif = identity
      ? '<b class="au-monogram">' + esc(avatarInitial(character)) + portrait + '</b>'
      : '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round" stroke-linecap="round">' + drawing + '</svg>';
    return '<span class="au-engraving" aria-hidden="true">' + motif + '</span>';
  }

  // Each chapter borrows the same emblem as the route that opens it.
  for (const mark of document.querySelectorAll('.np-sheet-chapter-mark[data-emblem]')) {
    mark.innerHTML = tileArt(mark.dataset.emblem);
  }

  function card([route, title, caption], character) {
    const p = route === 'fiche' && character;
    const avatar = p && _normalizeImageDataUrl(p.avatar);
    const progress = p && p.xpMax > 0
      ? '<progress max="' + Number(p.xpMax) + '" value="' + Number(p.xp || 0) + '" aria-label="Expérience"></progress>' : '';
    return '<button class="au-tile" type="button" data-au-route="' + route + '">' +
      tileArt(route, character, avatar) +
      '<span><strong>' + esc(title) + '</strong><span class="au-meta">' + esc(caption) + '</span></span>' +
      '<span class="au-ball">' + arrow + '</span>' + progress + '</button>';
  }

  function shelf(title, link, route, items, character, world) {
    return '<section class="au-row' + (world ? ' au-world' : '') + '"><div class="au-section-head"><h2>' +
      esc(title) + '</h2>' + (route ? '<button class="au-link" data-au-route="' + route + '">' + esc(link) + arrow +
      '</button>' : '') + '</div><div class="au-tiles">' + items.map(item => card(item, character)).join('') + '</div></section>';
  }

  // Compare calendar days in the same local time zone as the displayed hour.
  // Tomorrow can be more than 24 hours away, especially when clocks change.
  function eventDay(date, now = new Date()) {
    if (date.toDateString() === now.toDateString()) return 'Aujourd’hui';
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    if (date.toDateString() === tomorrow.toDateString()) return 'Demain';
    return '';
  }

  function eventCard(event) {
    const date = event && new Date(event.date);
    const when = date ? (eventDay(date) || date.toLocaleDateString('fr-FR', { day:'numeric', month:'short' })) +
      ' · ' + date.toLocaleTimeString('fr-FR', { hour:'2-digit', minute:'2-digit' }).replace(':',' h ') : 'Voir l’agenda';
    return '<button type="button" data-au-route="evenements" class="au-spot">' +
      '<span class="au-spot-picture" aria-hidden="true"></span>' +
      '<span class="au-kicker">Prochain événement</span><strong>' +
      esc(event ? event.nom || 'Événement' : 'Aucune date prévue') + '</strong>' +
      '<span class="au-foot"><span class="au-meta">' + esc(when) + '</span><span class="au-ball">' + arrow + '</span></span></button>';
  }

  // Les trois jauges reprennent les valeurs de la fiche. Le suivi Discord
  // actualise uniquement les états, sans recréer les liens ou déplacer le focus.
  function vitals(character) {
    const gauges = [
      ['pv','Vie','M12 20 4 12C-1 6 7 0 12 6 17 0 25 6 20 12ZM6 12h3l2-4 2 7 2-3h3'],
      ['ep','Énergie physique','M14 2 5 14h6l-1 8 9-13h-6Z'],
      ['em','Énergie magique','M12 2 19 13 12 22 5 13ZM12 2v20M5 13l7-3 7 3']
    ];
    return '<div class="au-vitals" role="group" aria-label="Ressources du personnage">' +
      gauges.map(([key,label,path])=>{
        const max = Number(character[key+'Max']), value = Number(character[key+'Cur']);
        if (!(max>0 && Number.isFinite(max) && Number.isFinite(value))) return '';
        return '<span class="au-vital au-vital-'+key+'" title="'+label+'">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+path+'"/></svg>'+
          '<abbr title="'+label+'">'+key.toUpperCase()+'</abbr> <b>'+value+'</b><small>/ '+max+'</small>'+
          '<i aria-hidden="true" style="--fill:'+pct(value,max)+'"></i></span>';
      }).join('') + '</div>';
  }
  function refreshCondition(character) {
    if(!character || !CU?.pid || character.id!==CU.pid) return;
    const list = document.querySelector('#p-accueil-c .np-character-status');
    const status = document.querySelector('#p-accueil-c .au-condition');
    if(!list && !status) return;
    const effects = (character.statuts || []).map(s=>STATUT_EFFECTS[s.id] || {label:s.id});
    const labels = effects.map(s=>s.label);
    if (status) {
      const summary = labels.length ? labels[0] + (labels.length>1 ? ' · +'+(labels.length-1) : '') : '';
      if(status.textContent!==summary) {
        status.textContent=summary;
        status.hidden=!summary;
      }
      if (status.title!==labels.join(', ')) status.title=labels.join(', ');
    }
    if (list && (list.childElementCount!==labels.length ||
        labels.some((label,i)=>list.children[i].textContent!==label))) {
      list.replaceChildren(...effects.map(effect=>{
        const li=document.createElement('li');
        li.textContent=effect.label;
        if(effect.col) li.style.setProperty('--status-color',effect.col);
        return li;
      }));
      list.hidden=!effects.length;
    }
  }

  function dashboard({character, event, staff, lead, name}) {
    const hour = new Date().getHours();
    const greeting = hour < 6 ? 'Bonne nuit' : hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';
    const linked = Boolean(CU.pid);
    const action = linked ? ['fiche','Ouvrir ma fiche'] : lead ? ['joueurs','Personnages'] :
      staff ? ['bestiaire-admin','Atelier bestiaire'] : ['premiers-pas','Comprendre la liaison'];
    const pending = !staff && !linked;
    const journal = pending ? '' : linked ? '<button class="au-round" data-au-route="journal" aria-label="Consulter mon journal" title="Consulter mon journal">' + quill + '</button>' :
      '<button class="au-round" data-au-route="synopsis" aria-label="Découvrir le monde">' + peaks + '</button>';
    const personal = character && !staff;
    const hello = greeting + (name ? ', ' + esc(name) : '') + '.';
    const intro = personal ?
      '<div class="au-kicker">'+(character.name===name ? 'Nuages Polaires' : hello)+'</div><h1>'+esc(character.name || name || 'Mon personnage')+'</h1>'+
      '<div class="au-overview"><span>'+esc(character.classe || 'Serment à définir')+' · Niv. '+esc(String(character.level || 1))+'</span>'+
      '<span class="au-condition" role="status" hidden></span></div>'+vitals(character) :
      '<div class="au-kicker">Tableau de bord</div><h1>Nuages <br>Polaires</h1><p>'+hello+'<br>'+
      (staff ? 'On prépare la prochaine partie ?' : linked ? 'Ta fiche est momentanément indisponible.' : 'Ton compte est créé.') + '</p>';
    let html = '<section class="au-hero"><div class="au-intro'+(personal?' au-personal':'')+'">'+intro+
      '<div class="au-actions"><button class="au-primary" data-au-route="' + action[0] + '"><span class="au-ball">' +
      arrow + '</span>' + action[1] + '</button>' + journal + '</div></div>' + eventCard(event) + '</section>';

    if (lead) {
      html += shelf('Maîtriser une partie','Voir l’agenda','evenements',[
        ['panel-mj','Panel MJ','Le Veilleur'],['joueurs','Personnages','Registre'],
        ['apparitions','Apparitions','Rencontres'],['combat-mj','Simulation','Combat']
      ]);
    } else if (staff) {
      html += shelf('Mon atelier','Voir l’agenda','evenements',[
        ['bestiaire-admin','Atelier bestiaire','Créatures'],['evenements','Événements','Calendrier'],
        ['collection','Ma collection','Thèmes'],['premiers-pas','Premiers pas','Guide']
      ]);
    }
    if (character) {
      const tiles = [
        ['fiche','Mon personnage',(character.classe || 'Serment à définir') + ' · Niv. ' + (character.level || 1)],
        ['journal','Mon journal','Notes de voyage'],
        roleKey(CU) === 'designer' ? ['evenements','Événements','Agenda'] : ['archives','Mes combats','Archives'],
        ['inventory','Mon inventaire','Équipement']
      ];
      html += shelf('Mon aventure','Voir l’agenda','evenements',tiles,character);
    } else if (pending) {
      html += shelf('Mon espace',null,null,[
        ['profil','Mon compte','Pseudo et accès'],
        ['evenements','Événements','Agenda'],['collection','Ma collection','Thèmes']
      ]);
    }
    return html + shelf('Explorer l’univers','Premiers pas',pending || staff && !lead ? null : 'premiers-pas',[
      ['synopsis','Le monde','Synopsis'],['serments','Les Serments','Voies et héritages'],
      ['bestiaire','Le bestiaire','Créatures'],['combat','Système de jeu','Mécaniques'],
      ['reglement','Le règlement','Hors roleplay']
    ],null,true);
  }

  const home = document.getElementById('p-accueil-c');
  let origin = null;
  function rememberHome() {
    const buttons = Array.from(home.querySelectorAll('[data-au-route]'));
    return {y:window.scrollY, index:buttons.indexOf(origin), route:origin?.dataset.auRoute};
  }
  function restoreHome(position) {
    const button = home.querySelectorAll('[data-au-route]')[position.index];
    if (button && button.dataset.auRoute === position.route) button.focus({preventScroll:true});
    window.scrollTo({top:position.y,behavior:'instant'});
    if (button && document.activeElement === button) {
      const rect = button.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top >= innerHeight) button.scrollIntoView({block:'center',behavior:'instant'});
    }
  }
  home.addEventListener('click', function (e) {
    const button = e.target.closest('[data-au-route]');
    if (!button || !window.CU) return;
    origin = button;
    queueMicrotask(() => {origin = null;});
    const route = button.dataset.auRoute;
    if (route === 'journal') return openOwnChapter('np-sheet-stories');
    if (route === 'inventory') return openOwnChapter('np-sheet-inventory');
    if (route === 'fiche') return forceOpenOwnProfile();
    if (route === 'collection' || route === 'profil') return openSettings(route === 'collection' ? route : 'compte');
    if (route === 'premiers-pas') return openFirstSteps();
    if (_canUseTabNow(route)) switchDropTab(route);
  });
  // Le journal est un chapitre de la fiche avec son propre raccourci mobile.
  const journal = document.querySelector('#main-tabs [data-sheet-tab="journal"]');
  const character = document.querySelector('#main-tabs [data-app-tab="fiche"]');
  let scheduled = false;
  function sheetNavigation() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      const sheet = document.querySelector('#fiche.active');
      const section = sheet?.querySelector('#np-sheet-stories');
      const bounds = section && journal.getClientRects().length && section.getBoundingClientRect();
      const current = Boolean(bounds && bounds.top <= innerHeight*.45 && bounds.bottom >= innerHeight*.35);
      for (const [button, selected] of [[journal,current],[character,Boolean(sheet) && !current]]) {
        if (button.classList.contains('active') === selected) continue;
        button.classList.toggle('active',selected);
        if (selected) button.setAttribute('aria-current','page');
        else button.removeAttribute('aria-current');
      }
    });
  }
  function checkSheet() {
    if (window._navCurrent === 'fiche') sheetNavigation();
  }
  window.addEventListener('scroll',checkSheet,{passive:true});
  window.addEventListener('resize',checkSheet,{passive:true});
  document.getElementById('fiche').addEventListener('scroll',checkSheet,{passive:true});
  const drawerIcons = {
    archives:'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
    'premiers-pas':'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9.7 9.7 17 7l-2.7 7.3L7 17Z',
    synopsis:'M2 19l5-8 2 3 6-10 7 15ZM7 19l2-5m3-5 3 2 2-2',
    combat:'M12 2 22 8v9l-10 5-10-5V8ZM2 8l10 5 10-5M12 13v9',
    reglement:'M5 2h10l4 4v16H5ZM14 2v5h5m-10 5h6m-6 4h4',
    reload:'M20 5v6h-6M20 11a8 8 0 1 0-1 6',
    logout:'M13 3H4v18h9M10 12h12l-5-5m5 5-5 5',
    outils:'M12 2 22 7 12 12 2 7ZM2 12l10 5 10-5M2 17l10 5 10-5'
  };
  function drawerNavigation(drawer) {
    if (!drawer.dataset.scrollHint) {
      const last = drawer.querySelector('[data-drawer-page="logout"]');
      const observer = new IntersectionObserver(([entry]) => {
        drawer.dataset.scrollHint = entry.intersectionRatio < .98 ? 'more' : 'end';
      }, {root: drawer, threshold: .98});
      drawer.dataset.scrollHint = 'end';
      observer.observe(last);
    }
    for (const entry of drawer.querySelectorAll('[data-drawer-page]')) {
      const route = entry.dataset.drawerPage;
      if (route === window._navCurrent) entry.setAttribute('aria-current','page');
      else entry.removeAttribute('aria-current');
      if (entry.querySelector('svg')) continue;
      const railIcon = document.querySelector('#main-tabs [data-app-tab="' + route + '"] svg');
      if (railIcon) entry.prepend(railIcon.cloneNode(true));
      else entry.insertAdjacentHTML('afterbegin','<svg class="au-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="' +
        (drawerIcons[route] || drawerIcons.outils) + '"/></svg>');
    }
  }
  window.NPAurora = { avatarInitial, dashboard, refreshCondition, eventDay, rememberHome, restoreHome, sheetNavigation, drawerNavigation };
})();
