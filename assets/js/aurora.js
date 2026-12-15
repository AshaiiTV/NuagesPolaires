/* Connected home. Actions delegate to the companion’s existing routes. */
(function () {
  'use strict';
  const arrow = '<svg class="au-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';
  const quill = '<svg class="au-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M3 21 15 9M6 18l1-8 7-7c5-4 11 2 7 7l-3 3h-5l2.5 2.5L13 18Z"/></svg>';
  const compass = '<svg class="au-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9.7 9.7 17 7l-2.7 7.3L7 17Z"/></svg>';
  function art(n) {
    return '<span class="au-art au-art-' + n + '" aria-hidden="true"></span>';
  }

  function card([route, title, caption, image], character) {
    const p = route === 'fiche' && character;
    const avatar = p && _normalizeImageDataUrl(p.avatar);
    const progress = p && p.xpMax > 0
      ? '<progress max="' + Number(p.xpMax) + '" value="' + Number(p.xp || 0) + '" aria-label="Expérience"></progress>' : '';
    return '<button class="au-tile" type="button" data-au-route="' + route + '">' +
      art(image) + (avatar ? '<img class="au-tile-portrait" src="' + _imageAttr(avatar) + '" alt="" onerror="this.remove()">' : '') +
      '<span><strong>' + esc(title) + '</strong><span class="au-meta">' + esc(caption) + '</span></span>' +
      '<span class="au-ball">' + arrow + '</span>' + progress + '</button>';
  }

  function shelf(title, link, route, items, character, world) {
    return '<section class="au-row' + (world ? ' au-world' : '') + '"><div class="au-section-head"><h2>' +
      esc(title) + '</h2><button class="au-link" data-au-route="' + route + '">' + esc(link) + arrow +
      '</button></div><div class="au-tiles">' + items.map(item => card(item, character)).join('') + '</div></section>';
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
      '<span class="au-spot-picture">' + art(4) + '</span>' +
      '<span class="au-kicker">Prochain événement</span><strong>' +
      esc(event ? event.nom || 'Événement' : 'Aucune date prévue') + '</strong>' +
      '<span class="au-foot"><span class="au-meta">' + esc(when) + '</span><span class="au-ball">' + arrow + '</span></span></button>';
  }

  function dashboard({character, event, staff, lead, name}) {
    const hour = new Date().getHours();
    const greeting = hour < 6 ? 'Bonne nuit' : hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';
    const linked = Boolean(CU.pid);
    const action = linked ? ['fiche','Ouvrir ma fiche'] : lead ? ['joueurs','Personnages'] :
      staff ? ['bestiaire-admin','Atelier bestiaire'] : ['premiers-pas','Mes premiers pas'];
    const journal = linked ? '<button class="au-round" data-au-route="journal" aria-label="Écrire dans le journal" title="Écrire dans le journal">' + quill + '</button>' :
      '<button class="au-round" data-au-route="synopsis" aria-label="Découvrir le monde">' + compass + '</button>';
    let html = '<section class="au-hero"><div class="au-intro"><div class="au-kicker">Tableau de bord</div>' +
      '<h1>Nuages<br>Polaires</h1><p>' + greeting + (name ? ', ' + esc(name) : '') + '.<br>' +
      (staff ? 'Le monde continue de s’écrire.' : character ? 'Ton aventure continue.' : linked ? 'Ta fiche est momentanément indisponible.' : 'Ton compte attend sa liaison.') + '</p>' +
      '<div class="au-actions"><button class="au-primary" data-au-route="' + action[0] + '"><span class="au-ball">' +
      arrow + '</span>' + action[1] + '</button>' + journal + '</div></div>' + eventCard(event) + '</section>';

    if (lead) {
      html += shelf('Maîtriser une partie','Voir l’agenda','evenements',[
        ['panel-mj','Panel MJ','Le Veilleur',2],['joueurs','Personnages','Registre',3],
        ['apparitions','Apparitions','Rencontres',1],['combat-mj','Simulation','Combat',9]
      ]);
    } else if (staff) {
      html += shelf('Mon atelier','Voir l’agenda','evenements',[
        ['bestiaire-admin','Atelier bestiaire','Créatures',1],['evenements','Événements','Calendrier',2],
        ['collection','Ma collection','Thèmes',3],['premiers-pas','Premiers pas','Guide',9]
      ]);
    }
    if (character) {
      const tiles = [
        ['fiche','Mon personnage',(character.classe || 'Serment à définir') + ' · Niv. ' + (character.level || 1),3],
        ['journal','Mon journal','Notes de voyage',2],
        roleKey(CU) === 'designer' ? ['evenements','Événements','Agenda',1] : ['archives','Mes combats','Archives',1],
        ['inventory','Mon inventaire','Équipement',9]
      ];
      html += shelf('Mon aventure','Voir l’agenda','evenements',tiles,character);
    } else if (!staff && !linked) {
      html += shelf('Mes premiers pas','Voir le guide','premiers-pas',[
        ['profil','Mon compte','Liaison',3],['premiers-pas','Le guide','Départ',2],
        ['evenements','Événements','Agenda',1],['collection','Ma collection','Thèmes',9]
      ]);
    }
    return html + shelf('Explorer l’univers','Premiers pas','premiers-pas',[
      ['synopsis','Le monde','Synopsis',0],['serments','Les Serments','Voies et héritages',5],
      ['bestiaire','Le bestiaire','Créatures',6],['combat','Système de jeu','Mécaniques',7],
      ['reglement','Le règlement','Hors roleplay',8]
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
  window.NPAurora = { dashboard, eventDay, rememberHome, restoreHome, sheetNavigation };
})();
