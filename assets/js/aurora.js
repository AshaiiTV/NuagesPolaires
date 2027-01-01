/* Connected home. Actions delegate to the companion’s existing routes. */
(function () {
  'use strict';
  function avatarInitial(character) {
    const name = String(character?.name || CU.pseudo || CU.name || '').trim();
    return (Array.from(name)[0] || '✦').toLocaleUpperCase('fr-FR');
  }

  const oathEmblem = '<path d="M14 66 27 33 49 48 67 15 86 66 46 83 27 33m22 15 37 18M46 83l3-35M27 33l40-18" opacity=".8"/><path fill="currentColor" d="M49 28 53 44 68 48 53 52 49 67 45 52 30 48 45 44Z"/><g fill="#203647"><circle cx="27" cy="33" r="4"/><circle cx="67" cy="15" r="4"/><circle cx="86" cy="66" r="3"/><circle cx="46" cy="83" r="3"/><circle cx="14" cy="66" r="3"/></g>';
  function monogram(character) {
    const avatar = character && _normalizeImageDataUrl(character.avatar);
    const portrait = avatar ? '<img class="au-tile-portrait" src="' + _imageAttr(avatar) + '" alt="" onerror="this.remove()">' : '';
    return '<b class="au-monogram" aria-hidden="true">' + esc(avatarInitial(character)) + portrait + '</b>';
  }
  for (const mark of document.querySelectorAll('.np-sheet-chapter-mark[data-emblem="serments"]')) {
    mark.innerHTML = '<span class="au-engraving" aria-hidden="true"><svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round" stroke-linecap="round">' + oathEmblem + '</svg></span>';
  }

  // Use one set of symbols on the home screen and in the permanent navigation.
  function icon(route) {
    if (route === 'database') return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.5"><path d="M12 2Q8 5 3.5 5.5V11q0 6 8.5 11 8.5-5 8.5-11V5.5Q16 5 12 2Z"/><path d="m12 6 1.4 4.1L17 11l-3.6 1-1.4 4-1.4-4L7 11l3.6-.9Z" fill="currentColor" stroke="none"/></svg>';
    return window.NPPolarIcons?.svg(route) || '';
  }

  function shelf(title, items, className = '') {
    const links = items.map(([route,label,note]) =>
      '<button class="au-tile" type="button" data-au-route="'+route+'">'+icon(route)+
      '<span><strong>'+esc(label)+'</strong>'+(note?'<small>'+esc(note)+'</small>':'')+'</span></button>'
    );
    return '<section class="au-row '+className+'" aria-labelledby="au-section-title"><h2 id="au-section-title">'+
      esc(title)+'</h2><div class="au-tiles">'+links.join('')+'</div></section>';
  }

  // Compare calendar days in the same local time zone as the displayed hour.
  // Tomorrow can be more than 24 hours away, especially when clocks change.
  function eventDay(date, now = new Date()) {
    if (date.toDateString() === now.toDateString()) return 'Aujourd’hui';
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    if (date.toDateString() === tomorrow.toDateString()) return 'Demain';
    return '';
  }

  function eventLink(event) {
    const date = event && new Date(Number(event.date));
    const scheduled = date && Number.isFinite(date.getTime());
    let detail = '';
    if (scheduled) {
      const day = eventDay(date) || date.toLocaleDateString('fr-FR', {day:'numeric', month:'short'});
      const hour = date.toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit'}).replace(':',' h ');
      const full = date.toLocaleString('fr-FR', {day:'numeric', month:'long', hour:'2-digit', minute:'2-digit'});
      const name = esc(event.nom || 'Prochain événement');
      detail = '<span class="au-date"><strong title="'+name+'">'+name+'</strong>'+
        '<time datetime="'+date.toISOString()+'" title="'+esc(full)+'" aria-label="'+
        esc([eventDay(date),full].filter(Boolean).join(', '))+'">'+esc(day+' à '+hour)+'</time></span>';
    }
    return '<button type="button" data-au-route="evenements" class="au-shortcut'+(scheduled?' au-spot':'')+'">'+
      icon('evenements')+'Événements'+detail+'</button>';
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

  // Ne modifier que le mot d’accueil au changement de tranche horaire.
  let greetingTimer;
  function salutation() {
    const now = new Date();
    const period = Math.floor(now.getHours() / 6);
    clearTimeout(greetingTimer);
    const next = new Date(now);
    next.setHours((period + 1) * 6, 0, 0, 0);
    greetingTimer = setTimeout(refreshGreeting, next - now);
    return ['Bonne nuit','Bonjour','Bon après-midi','Bonsoir'][period];
  }
  function refreshGreeting() {
    const word = home.querySelector('.au-salutation');
    if (word && !document.hidden) word.textContent = salutation();
  }
  document.addEventListener('visibilitychange', refreshGreeting);

  function portrait(player) {
    if (!player || !CU.pid || player.id !== CU.pid) return '';
    const avatar = _normalizeImageDataUrl(player.avatar);
    const variant = window.NPCharacterSkins?.variant(player) || 'n';
    const silhouette = './assets/images/silhouettes/base-'+variant+'.webp';
    const oath = player.classe && getSermFamilyRoot(player.classe);
    const sky = oath && window.NPOathEmblems?.sky?.(oath);
    return '<div class="au-portrait" aria-hidden="true">'+(sky || '')+
      '<img class="au-portrait-image" alt="" draggable="false" decoding="async" referrerpolicy="no-referrer" '+
      (avatar ? 'src="'+_imageAttr(avatar)+'" data-fallback="'+silhouette+'"' : 'src="'+silhouette+'"')+'></div>';
  }

  function dashboard({character, ownCharacter, event, staff, lead, name, pendingCount}) {
    const linked = Boolean(character || CU.pid);
    const profile = linked ? 'fiche' : 'premiers-pas';
    const pending = pendingCount ? pendingCount + (pendingCount > 1 ? ' comptes à lier' : ' compte à lier') : '';
    let shortcuts;
    if (lead) {
      shortcuts = shelf('Campagne', [
        ['panel-mj','Suivi NP'], ['joueurs','Personnages',pending],
        can('manage_mjs') ? ['database','Administration'] : ['archives','Archives']
      ], 'au-campaign');
    } else if (staff) {
      shortcuts = shelf('Atelier', [
        ['bestiaire-admin','Atelier bestiaire'], ['bestiaire','Bestiaire'],
        ['serments','Serments'], ['collection','Collection']
      ]);
    } else if (character) {
      shortcuts = shelf('Mon aventure', [
        ['inventory','Inventaire'], ['journal','Journal'], ['archives','Archives']
      ]);
    } else {
      shortcuts = shelf('Découvrir', [
        ['profil','Mon compte'], ['serments','Serments'], ['bestiaire','Bestiaire']
      ]);
    }
    const accountName = String(name || '').trim();
    const heroName = character && (character.name || accountName || 'Mon personnage');
    const repeat = heroName && heroName.localeCompare(accountName, 'fr', {sensitivity:'base'}) === 0;
    const greeting = '<span class="au-salutation">'+salutation()+'</span>'+
      (repeat ? ',' : accountName ? ', '+esc(accountName)+'.' : '.');
    const identity = character ?
      '<div class="au-hello">'+greeting+'</div><h1>'+esc(heroName)+'</h1>'+
      '<div class="au-overview"><span>'+esc(character.classe || 'Serment à définir')+' · Niveau '+esc(String(character.level || 1))+'</span>'+
      '<button type="button" class="au-condition" aria-live="polite" hidden></button></div>' :
      '<h1>'+greeting+'</h1>' +
      (!staff && linked ? '<p>Fiche momentanément indisponible.</p>' : '');
    const emblem = character ? monogram(character) : icon(profile);
    return '<section class="au-hero"><div class="au-intro'+(character?' au-personal':'')+'">'+
      '<div class="au-identity">'+identity+'</div>'+portrait(ownCharacter)+(character?vitals(character):'')+
      '<div class="au-actions"><div class="au-home-links" role="group" aria-label="Accès rapides">'+
        '<button type="button" class="au-primary" data-au-route="'+profile+'">'+emblem+(linked?'Voir son perso':'Lier ma fiche')+'</button>'+
        '<button type="button" class="au-shortcut" data-au-route="cartes">'+icon('cartes')+'Carte</button>'+
        eventLink(event)+'</div></div></div></section>'+shortcuts;
  }

  const home = document.getElementById('p-accueil-c');
  // Les avatars recadrés sont carrés. Une illustration en pied doit garder sa hauteur.
  home.addEventListener('load', event => {
    const image = event.target;
    if (!image.matches?.('.au-portrait-image')) return;
    if (image.naturalHeight > image.naturalWidth * 1.24) {
      image.classList.add('au-full-length');
    } else if (image.dataset.fallback && Math.min(image.naturalWidth,image.naturalHeight) <= 384) {
      // Les anciens carrés de 300 et 320 px n’ont plus d’original dans la fiche.
      // Limiter leur étirement et relever légèrement les contours à l’écran uniquement.
      image.style.setProperty('--portrait-limit',Math.max(240,Math.round(1.35*Math.min(image.naturalWidth,image.naturalHeight)))+'px');
      image.insertAdjacentHTML('beforebegin','<svg width="0" height="0" style="position:absolute" aria-hidden="true">'+
        '<defs><filter id="au-portrait-focus" color-interpolation-filters="sRGB">'+
        '<feGaussianBlur in="SourceGraphic" stdDeviation="1.15" result="soft"/>'+
        '<feComposite in="SourceGraphic" in2="soft" operator="arithmetic" k2="1.48" k3="-0.48"/>'+
        '</filter></defs></svg>');
      image.classList.add('au-small-portrait');
    }
  }, true);
  home.addEventListener('error', event => {
    const image = event.target;
    if (!image.matches?.('.au-portrait-image')) return;
    const fallback = image.dataset.fallback;
    if (!fallback) return image.remove();
    delete image.dataset.fallback;
    image.src = fallback;
  }, true);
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
