/* Connected home. Actions delegate to the companion’s existing routes. */
(function () {
  'use strict';
  const arrow = '<svg class="au-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';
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
    database:'<path d="M50 8Q28 22 15 22v23q0 30 35 46 35-16 35-46V22Q72 22 50 8ZM50 19Q35 28 24 29v16q0 23 26 36 26-13 26-36V29Q65 28 50 19Z"/><circle cx="50" cy="43" r="8"/><path d="M47 51l-3 13h12l-3-13"/>'
  };
  function monogram(character) {
    const avatar = character && _normalizeImageDataUrl(character.avatar);
    const portrait = avatar ? '<img class="au-tile-portrait" src="' + _imageAttr(avatar) + '" alt="" onerror="this.remove()">' : '';
    return '<b class="au-monogram" aria-hidden="true">' + esc(avatarInitial(character)) + portrait + '</b>';
  }
  function tileArt(route) {
    const drawing = drawings[route] || drawings['panel-mj'];
    const motif = route === 'profil' ? monogram()
      : '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round" stroke-linecap="round">' + drawing + '</svg>';
    return '<span class="au-engraving" aria-hidden="true">' + motif + '</span>';
  }

  // Each chapter borrows the same emblem as the route that opens it.
  for (const mark of document.querySelectorAll('.np-sheet-chapter-mark[data-emblem]')) {
    mark.innerHTML = tileArt(mark.dataset.emblem);
  }

  function card([route, title, caption]) {
    return '<button class="au-tile" type="button" data-au-route="' + route + '">' +
      tileArt(route) +
      '<span><strong>' + esc(title) + '</strong><span class="au-meta">' + esc(caption) + '</span></span>' +
      '<span class="au-ball">' + arrow + '</span></button>';
  }

  function shelf(title, items, teamAction) {
    const teamLink = teamAction ? '<button type="button" class="au-shortcut au-team-link" data-au-route="'+teamAction[0]+'">'+teamAction[1]+arrow+'</button>' : '';
    return '<section class="au-row"><div class="au-section-head"><h2>' + esc(title) +
      '</h2>'+teamLink+'</div><div class="au-tiles">' + items.map(card).join('') + '</div></section>';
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
    const candidate = event && new Date(Number(event.date));
    const date = candidate && Number.isFinite(candidate.getTime()) ? candidate : null;
    const when = date ? (eventDay(date) || date.toLocaleDateString('fr-FR', { day:'numeric', month:'short' })) +
      ' · ' + date.toLocaleTimeString('fr-FR', { hour:'2-digit', minute:'2-digit' }).replace(':',' h ') : 'Voir les événements';
    const detail = date && date.toLocaleString('fr-FR', {day:'numeric', month:'long', hour:'2-digit', minute:'2-digit'});
    const stamp = date
      ? '<time class="au-meta" datetime="' + date.toISOString() + '" title="' + esc(detail) + '" aria-label="' + esc([eventDay(date),detail].filter(Boolean).join(', ')) + '">' + esc(when) + '</time>'
      : '<span class="au-meta">' + esc(when) + '</span>';
    return '<button type="button" data-au-route="evenements" class="au-spot">' +
      '<span class="au-spot-picture" aria-hidden="true"></span>' +
      '<span class="au-kicker">Prochain événement</span><strong>' +
      esc(event ? event.nom || 'Événement' : 'Aucune date prévue') + '</strong>' +
      '<span class="au-foot">' + stamp + '<span class="au-ball">' + arrow + '</span></span></button>';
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
          '<span class="au-gauge-label">'+label+'</span><span class="au-gauge-value"><b>'+value+'</b> <small>/ '+max+'</small></span>'+
          '<i aria-hidden="true" style="--fill:'+pct(value,max)+'"></i></span>';
      }).join('') + '</div>';
  }
  function refreshCondition(character) {
    if (!character || !CU?.pid || character.id !== CU.pid) return;
    const status = document.querySelector('#p-accueil-c .au-condition');
    if (!status) return;
    const labels = (character.statuts || []).map(s => STATUT_EFFECTS[s.id]?.label || s.id);
    const summary = labels.length ? labels[0] + (labels.length > 1 ? ' · +' + (labels.length - 1) : '') : '';
    if (status.textContent !== summary) {
      status.textContent = summary;
      status.hidden = !summary;
      if (summary) status.dataset.auRoute = 'etat';
      else delete status.dataset.auRoute;
    }
    const detail = labels.join(', ');
    if (status.title !== detail) {
      status.title = detail;
      status.setAttribute('aria-label',detail+' · Voir mon état');
    }
  }

  function dashboard({character, event, staff, lead, name, pendingCount, playerCount}) {
    const hour = new Date().getHours();
    const greeting = hour < 6 ? 'Bonne nuit' : hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';
    const hello = greeting + (name ? ', ' + esc(name) : '') + '.';
    let shortcuts;
    if (lead) {
      const count = pendingCount ? pendingCount + (pendingCount > 1 ? ' comptes à lier' : ' compte à lier')
        : playerCount + (playerCount > 1 ? ' fiches' : ' fiche');
      shortcuts = shelf('Campagne',[
        ['panel-mj','Suivi NP','Scènes et dossiers RP'],
        ['joueurs','Personnages',count],
        can('manage_mjs') ? ['database','Administration','Accès et comptes'] : ['archives','Archives','Combats passés']
      ]);
    } else if (staff) {
      shortcuts = shelf('Mon atelier',[
        ['bestiaire','Bestiaire','Créatures'],
        ['serments','Serments','Explorer l’arbre'],
        ['collection','Collection','Thèmes']
      ],['bestiaire-admin','Atelier bestiaire']);
    } else if (character) {
      shortcuts = shelf('Mon aventure',[
        ['inventory','Inventaire','Objets et tenue'],
        ['journal','Journal','Mes aventures'],
        ['archives','Archives','Mes combats']
      ]);
    } else {
      shortcuts = shelf('Premiers repères',[
        ['profil','Mon compte','Mes accès'],
        ['serments','Serments','Explorer l’arbre'],
        ['bestiaire','Bestiaire','Créatures']
      ]);
    }
    const intro = character ?
      '<div class="au-kicker">'+(character.name===name ? 'Nuages Polaires' : hello)+'</div><h1>'+esc(character.name || name || 'Mon personnage')+'</h1>'+
      '<div class="au-overview"><span>'+esc(character.classe || 'Serment à définir')+' · Niveau '+esc(String(character.level || 1))+'</span>'+
      '<button type="button" class="au-condition" aria-live="polite" hidden></button></div>'+vitals(character) :
      '<div class="au-kicker">'+hello+'</div><h1>Nuages <br>Polaires</h1><p>'+
      (staff ? (lead ? 'Consulte les décisions de NP et les fiches des personnages.' : 'Prépare les créatures des prochaines rencontres.') : CU.pid ? 'Ta fiche est momentanément indisponible.' :
        'Pour relier ta fiche, transmets ton pseudo à un administrateur sur Discord.') + '</p>';
    // La fiche suit uniquement la liaison du compte. Sans lien, ouvrir l’aide.
    const profile = character || CU.pid ? 'fiche' : 'premiers-pas';
    const icon = character ? monogram(character) : '<span class="au-ball">'+arrow+'</span>';
    const mapIcon = '<path d="M3 5.5 9 3l6 2.5L21 3v15.5L15 21l-6-2.5L3 21zM9 3v15.5M15 5.5V21"/>';
    const calendarIcon = '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18m-13 5 2.5 2.5 5-5"/>';
    const shortcut = (route,label,drawing) => '<button type="button" class="au-shortcut" data-au-route="'+route+'">'+
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+drawing+'</svg>'+label+'</button>';
    return '<section class="au-hero"><div class="au-intro'+(character?' au-personal':'')+'">'+intro+
      '<div class="au-actions"><div class="au-home-links" role="group" aria-label="Accès rapides">'+
      '<button type="button" class="au-primary" data-au-route="'+profile+'"'+
      (profile==='premiers-pas'?' aria-label="Voir son perso · Comment lier ma fiche ?"':'')+'>'+icon+'Voir son perso</button>'+
      shortcut('cartes','Carte',mapIcon)+shortcut('evenements','Événements',calendarIcon)+
      '</div></div></div>' + eventCard(event) + '</section>' + shortcuts;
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
    if (route === 'fiche' || route === 'etat') return forceOpenOwnProfile();
    if (route === 'collection' || route === 'profil') return openSettings(route === 'collection' ? route : 'compte');
    if (route === 'premiers-pas') return openFirstSteps();
    if (_canUseTabNow(route)) switchDropTab(route);
  });
  window.NPAurora = { avatarInitial, dashboard, refreshCondition, eventDay, rememberHome, restoreHome };
})();
