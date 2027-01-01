/* Registre des PNJ. Les actions de ce dialogue n'envoient jamais de narration. */
(function () {
  'use strict';

  const ranks = {secondary:'Secondaire',major:'Majeur'};
  const states = {alive:'En vie',wounded:'Blessé',missing:'Disparu',dead:'Décédé'};
  const memories = {observed:'Observation',reported:'Propos rapportés',belief:'Croyance',lie:'Mensonge',promise:'Promesse'};
  const changes = {create:'Nouveau PNJ',edit:'Fiche modifiée',encounter:'Rencontre',memory:'Souvenir',promise:'Promesse',relation:'Relation',move:'Déplacement',
    life:'État',goal:'Objectif',reveal:'Révélation'};
  const traits = {appearance:'Apparence',traits:'Personnalité',voice:'Voix et gestes',goal:'Objectif'};
  const labels = {name:'Nom',role:'Rôle',rank:'Importance',placeKey:'Lieu',life:'État',portrait:'Médaillon',...traits,
    locked:'Verrouillage',secret:'Secret MJ',hint:'Indice autorisé'};
  const icons = {
    people:'M3 20v-1a6 6 0 0 1 12 0v1M9 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 1 1 0-7Zm7 0a3.5 3.5 0 0 1 0 7m1 2a6 6 0 0 1 4 6v1',
    lock:'M6 10h12v10H6zm2 0V7a4 4 0 1 1 8 0v3m-4 4v2',
    time:'M4 5v5h5m-5 0a8.6 8.6 0 1 1 1 7m7-10v5l3 2',
    star:'m12 2 2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8Z',
    close:'M6 6l12 12M6 18 18 6',
    back:'M20 12H4m7-7-7 7 7 7',
    add:'M12 5v14M5 12h14',
    place:'M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13ZM9 9a3 3 0 1 1 6 0 3 3 0 0 1-6 0Z',
    edit:'m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1Zm10-10 4 4'
  };
  // Profils gravés de la galerie. Un motif par archétype, sans URL ni image tierce.
  const portraits = {
    merchant:['Marchand','M17 56Q19 50 32 47L33 41Q25 37 25 27Q16 25 20 20L30 14Q41 10 46 21L53 25L47 28L46 31L50 37L46 38L45 44Q43 49 37 48L42 52L51 58Q36 68 17 56Z','M21 21Q30 24 48 22M25 27L45 26M40 31L45 31M27 29Q27 35 33 37L35 42Q37 36 42 39L46 39M33 47L39 55L33 60M23 52L31 54L28 58M34 14L37 19M30 30L33 32'],
    guard:['Garde','M18 57L23 45L21 29Q21 14 34 14L35 10L39 10L40 14Q51 17 49 30L54 33L47 34L49 39L45 39L44 45L39 45L40 48L53 54L51 58Q34 67 18 57Z','M21 28L48 25M36 13L38 27L36 42L30 46L28 32L21 29M39 32L48 30M44 27L42 32M24 43L37 50L40 48M27 46L24 51L35 56L42 51M40 55L46 54'],
    scholar:['Érudit','M17 55L26 48L28 42Q21 41 22 33Q17 29 24 22Q20 11 31 16Q38 11 46 20Q48 23 46 31L50 36L46 37L45 44L38 46L39 49L51 57Q31 67 17 55Z','M24 22Q31 24 36 19Q37 24 47 25M25 37Q33 41 32 30Q38 29 36 23M21 34Q29 36 28 28L35 24M34 31L42 32M42 32a3 3 0 1 0 6 0a3 3 0 1 0-6 0M41 42L45 41M27 46L34 50L39 48M24 51L30 60L38 53'],
    scout:['Éclaireur','M17 54L23 42Q13 48 13 40Q16 27 23 20L33 12Q46 15 50 28L45 28L49 36L45 37L43 43L39 44L41 49L51 57Q34 67 17 54Z','M47 25Q36 22 30 35L39 44M29 36L26 44L38 51M21 48L34 55L42 50M42 32L45 31M34 18L25 29L21 38M27 19L22 26M33 40L42 39'],
    healer:['Soigneur','M18 55L22 46Q14 45 21 29Q21 19 29 17Q30 9 37 12Q42 11 42 18Q49 22 46 31L50 36L46 37Q47 47 38 44L38 49L52 57Q35 67 18 55Z','M22 30Q33 31 39 22L46 28M42 31L45 31M43 40L46 40M30 31L31 38L26 44L29 50L23 55M22 32L25 41M30 17Q36 15 42 18M31 49L36 57L41 50M36 54L36 60M33 57L39 57'],
    traveler:['Voyageur','M18 56L23 48L29 47L30 41Q23 36 23 26Q25 12 40 16L49 19L45 25L46 31L50 37L46 38Q48 46 38 45L39 49L52 57Q35 67 18 56Z','M25 30L32 32L34 26L39 26L39 22L45 25M41 31L45 31M43 41L45 40M22 49L35 54L39 49M45 55L38 57L36 61M27 24L33 20M29 37L33 37']
  };
  const date = new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
  const primary = 'mj-button mj-primary';
  const normalized = value => String(value).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
  function node(tag, text, cls) {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function box(cls,...items) {
    const el = node('div',null,cls);
    el.append(...items);
    return el;
  }
  const row = (...items) => box('mw-row',...items);
  const note = text => node('p',text,'mw-note');
  const caution = text => node('p',text,'mw-caution');
  function vector(tag, attributes) {
    const el = document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [k,v] of Object.entries(attributes)) el.setAttribute(k,v);
    return el;
  }
  function icon(name) {
    const el = vector('svg',{viewBox:'0 0 24 24','aria-hidden':'true'});
    el.append(vector('path',{d:icons[name]}));
    return el;
  }
  function medal(key) {
    const [,shape,lines] = Object.hasOwn(portraits,key) ? portraits[key] : portraits.traveler;
    const el = vector('svg',{class:'npc-medal',viewBox:'0 0 72 72','aria-hidden':'true'});
    el.append(vector('circle',{cx:36,cy:36,r:34,fill:'var(--npc-enamel)'}),
      vector('circle',{cx:36,cy:36,r:30,'stroke-dasharray':'1 3',opacity:'.65'}),
      vector('path',{d:shape,fill:'currentColor'}),vector('path',{d:lines,stroke:'var(--npc-enamel)'}),
      vector('path',{d:'M7 36h5M60 36h5M57 13v8M53 17h8'}));
    return el;
  }
  function button(label, fn, cls='mj-button', shape) {
    const b = node('button',label,cls);
    b.type = 'button';
    if (shape) b.prepend(icon(shape));
    b.addEventListener('click',fn);
    return b;
  }
  function field(label, control) {
    const el = node('label',label);
    el.append(control);
    return el;
  }
  function select(label, options, value) {
    const control = node('select');
    control.setAttribute('aria-label',label);
    for (const [key,label] of Object.entries(options)) control.add(new Option(label,key));
    if (value != null) control.value = value;
    return control;
  }
  function input(value, maxLength, placeholder, rows) {
    const el = node(rows ? 'textarea' : 'input');
    el.maxLength = maxLength;
    el.value = value || '';
    el.placeholder = placeholder || '';
    if (rows) el.rows = rows;
    return el;
  }
  function check(checked) {
    const el = node('input');
    el.type = 'checkbox';
    el.checked = !!checked;
    return el;
  }


  window.npOpenMjNpcs = function({request, npcId, placeKey, active, onChange}) {
    const root = document.querySelector('#p-mj-panel');
    const allowed = () => active() && !window.__logoutBusy && window.CU && ['mj','admin'].includes(roleKey(CU));
    if (!root || !allowed() || root.querySelector('.mj-npcs[open]')) return;
    const {places} = window.NPAtlasLieux;
    const place = key => places.find(p=>p.key===key);
    const locations = Object.fromEntries(places.map(p=>[p.key,p.name]));
    const dialog = node('dialog',null,'mj-confirm mj-world mj-npcs');
    const title = node('h2','Registre des PNJ');
    title.id = 'npc-reg-title';
    title.tabIndex = -1;
    dialog.setAttribute('aria-labelledby',title.id);
    const nav = node('nav',null,'mw-nav');
    nav.setAttribute('aria-label','Gestion des PNJ');
    const body = box('mw-body');
    const status = box('mw-status');
    status.setAttribute('role','status');
    let data, editing, busy = false, view = 'profiles', tab = 'profile', currentId = npcId;
    let location = !npcId && place(placeKey) ? placeKey : '', search = '', scope = '';
    const valid = () => dialog.open && dialog.isConnected && allowed();
    const npc = id => data.npcs.find(n=>n.id===id);
    const player = id => data.players.find(p=>p.id===id);
    const target = id => player(id)?.name || npc(id)?.name || 'Personnage indisponible';
    const allowExit = () => (!busy || !editing) && (!editing?.dirty || window.confirm('Abandonner la saisie en cours ?'));
    const close = button('Fermer',()=>{ if (allowExit()) dialog.close(); },'mw-plain mw-close','close');
    close.setAttribute('aria-label','Fermer le registre des PNJ');
    dialog.append(box('mw-header',icon('people'),title,nav,close),status,body);
    dialog.addEventListener('keydown',e=>e.stopPropagation());
    dialog.addEventListener('cancel',e=>{
      if (editing) {
        e.preventDefault();
        if (allowExit()) render();
      }
    });
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    root.append(dialog);
    dialog.showModal();
    load('npcs',{},()=>{
      if (npcId && !npc(npcId)) return render('Ce PNJ est introuvable. Vérifie le registre.');
      render();
    });

    function feedback(message='',retry) {
      status.textContent = message;
      if (retry) status.append(button('Actualiser',retry,'mj-link'));
    }
    function focus(el) {
      el.tabIndex = -1;
      queueMicrotask(()=>{ if (valid() && el.isConnected) el.focus({preventScroll:true}); });
    }
    async function load(action,params,done) {
      if (!valid() || busy || (editing?.stale && action!=='npcs')) return;
      busy = true;
      title.focus({preventScroll:true});
      nav.inert = body.inert = true;
      close.disabled = !!editing;
      body.setAttribute('aria-busy','true');
      feedback(action==='npcs' ? 'Lecture du registre…' : 'Enregistrement…');
      try {
        const result = await request(action,params);
        if (!valid()) return;
        data = result;
        feedback();
        done();
        if (action!=='npcs') onChange?.();
      } catch (e) {
        if (!valid()) return;
        if ([401,403].includes(e.status)) {
          data = editing = null;
          body.replaceChildren();
          nav.replaceChildren();
          feedback('Accès au registre refusé. Vérifie tes droits MJ.');
        } else if (action==='npcs') {
          feedback(e.message || 'Registre indisponible.',()=>load('npcs',{},done));
        } else if ([409,412].includes(e.status)) {
          const draft = editing;
          draft.stale = true;
          body.querySelectorAll('button').forEach(el=>{ el.disabled = true; });
          feedback('Le registre a changé. Actualise pour comparer avant de confirmer.',()=>load('npcs',{},()=>reconcile(draft)));
        } else feedback(e.message || 'Enregistrement impossible. Vérifie la fiche.');
      } finally {
        busy = false;
        nav.inert = body.inert = close.disabled = false;
        body.setAttribute('aria-busy','false');
      }
    }

    function open(id,section='profile') {
      currentId = id;
      tab = section;
      view = 'profiles';
      search = location = '';
      render();
    }
    function navigate(key,id='') {
      view = key;
      scope = id;
      render();
    }
    function render(message='') {
      editing = null;
      feedback(message);
      nav.hidden = false;
      nav.replaceChildren();
      for (const [key,label,symbol] of [['profiles','Fiches','people'],['history','Chronologie','time'],['pending','À arbitrer','star']]) {
        const b = button(label,()=>navigate(key),'mw-plain',symbol);
        b.setAttribute('aria-pressed',String(view===key));
        if (key==='pending') b.append(node('b',data.proposals.length));
        nav.append(b);
      }
      body.replaceChildren();
      if (view==='profiles') directory();
      else journal();
      const heading = body.querySelector('h3');
      if (heading) focus(heading);
    }

    function directory() {
      const side = box('npc-side');
      const sheet = box('mw-sheet npc-sheet');
      const list = box('npc-list');
      const filter = select('Filtrer le répertoire par lieu',{'':'Tous les lieux',...locations},location);
      const query = input(search,120,'Nom ou fonction');
      query.type = 'search';
      query.setAttribute('aria-label','Chercher un PNJ');
      const count = note('');
      count.setAttribute('role','status');
      const add = button('',()=>edit({type:'new'}),primary,'add');
      add.setAttribute('aria-label','Créer un PNJ');
      const caption = node('span','Créer');
      caption.append(node('span',' un PNJ'));
      add.append(caption);
      const picker = select('Choisir un PNJ',{},null);
      const controls = box('npc-picker',picker,add);
      side.append(controls,box('npc-search',query,filter,count),list);
      body.append(box('npc-layout',side,sheet));
      function show(id,reset) {
        currentId = id;
        if (reset) tab = 'profile';
        picker.value = currentId || '';
        for (const b of list.children) {
          if (b.dataset.id===currentId) b.setAttribute('aria-current','true');
          else b.removeAttribute('aria-current');
        }
        sheet.replaceChildren();
        const current = npc(id);
        if (current) profile(sheet,current);
        else {
          const empty = node('h3',data.npcs.length ? 'Aucun résultat' : 'Première rencontre');
          const start = node('p',data.npcs.length ? 'Essaie un autre nom ou choisis un autre lieu.' :
            'Donne un nom, une voix et un lieu à un personnage que le Veilleur pourra faire revenir.');
          const intro = box('npc-welcome',medal('traveler'),empty,start);
          if (data.npcs.length) intro.append(button('Voir tous les PNJ',()=>open(data.npcs[0].id)));
          if (data.proposals.length) intro.append(button('Examiner les propositions',()=>navigate('pending'),'mj-link'));
          sheet.append(intro);
        }
        sheet.scrollTop = 0;
      }
      function populate() {
        search = query.value;
        location = filter.value;
        // Garder les filtres modifiables si l’écran rétrécit.
        side.classList.toggle('npc-filtered',!!(location || search));
        const matches = data.npcs.filter(n=>(!location || n.placeKey===location) &&
          normalized(n.name+' '+n.role).includes(normalized(search)));
        count.textContent = matches.length+' PNJ';
        picker.replaceChildren();
        picker.hidden = !matches.length;
        list.replaceChildren();
        for (const n of matches) {
          const b = button('',()=>show(n.id,true),'mw-plain');
          b.dataset.id = n.id;
          b.setAttribute('aria-label',n.name+' · '+locations[n.placeKey]);
          b.append(medal(n.portrait),box('npc-mini',node('strong',n.name),node('span',locations[n.placeKey])));
          const pending = data.proposals.filter(p=>p.npcId===n.id).length;
          if (pending) b.append(node('b',pending));
          list.append(b);
          picker.add(new Option(n.name+' · '+locations[n.placeKey],n.id));
        }
        const id = matches.find(n=>n.id===currentId)?.id || matches[0]?.id;
        show(id,id!==currentId);
        list.querySelector('[aria-current]')?.scrollIntoView({block:'nearest'});
      }
      picker.addEventListener('change',()=>show(picker.value,true));
      filter.addEventListener('change',populate);
      query.addEventListener('input',populate);
      populate();
    }

    function profile(sheet,n) {
      const hero = box('mw-hero npc-hero');
      hero.dataset.region = place(n.placeKey)?.region;
      const location = box('npc-location',icon('place'),node('span',locations[n.placeKey]));
      const heading = node('h3',n.name);
      const subtitle = [n.role,ranks[n.rank],states[n.life]].filter(Boolean).join(' · ');
      hero.append(medal(n.portrait),box('npc-banner',location,heading,node('p',subtitle)));
      const tabs = box('mw-row npc-tabs');
      const section = box('mw-pad npc-section');
      sheet.append(hero,tabs,section);
      const categories = {profile:'Portrait',relations:'Relations',memories:'Souvenirs',secrets:'Secrets'};
      for (const [key,label] of Object.entries(categories)) {
        const b = button(label,()=>{
          tab = key;
          paint();
        },'mw-plain',key==='secrets'?'lock':null);
        b.dataset.tab = key;
        if (Array.isArray(n[key])) b.append(node('span',n[key].length));
        tabs.append(b);
      }
      function paint() {
        for (const b of tabs.children) b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
        section.replaceChildren();
        const pending = data.proposals.filter(p=>p.npcId===n.id).length;
        if (pending) section.append(button(pending+(pending===1?' décision en attente':' décisions en attente')+'  →',
          ()=>navigate('pending',n.id),'mw-plain mw-pending','star'));
        if (tab==='profile') {
          section.append(box('mw-row mw-add',button('Modifier la fiche',()=>edit({type:'profile',base:n}),primary,'edit'),
            button('Historique',()=>navigate('history',n.id),'mw-plain','time')));
          if (['dead','missing'].includes(n.life)) section.append(caution('Ce PNJ ne peut plus intervenir dans les scènes.'));
          if (n.locked) section.append(box('npc-locked',icon('lock'),note('Fiche verrouillée · Modification manuelle par le MJ uniquement.')));
          const dl = node('dl',null,'npc-facts');
          for (const key of ['goal','traits','voice','appearance']) {
            const dimension = node('div');
            dimension.append(node('dt',traits[key]),node('dd',n[key] || 'À préciser',n[key] ? '' : 'mw-note'));
            dl.append(dimension);
          }
          section.append(dl);
        } else if (tab==='secrets') {
          section.append(box('mw-row mw-add',button('Modifier les secrets',()=>edit({type:'secrets',base:n}),primary,'edit')),
            entry('Secret MJ',n.secret || 'Aucun secret', 'Réservé au MJ et aux administrateurs'),
            entry('Indice autorisé',n.hint || 'Aucun indice', 'Le Veilleur peut le suggérer en scène'));
        } else {
          const rel = tab==='relations';
          const rows = n[tab];
          const max = rel ? 100 : 150;
          const add = button(rel ? 'Ajouter une relation' : 'Ajouter un souvenir',()=>edit({type:tab,base:n}),primary,'add');
          add.disabled = rows.length>=max;
          section.append(box('mw-row mw-add',add),note(rel ?
            'Ce que ressent '+n.name+' envers un personnage peut guider son jeu en présence de celui-ci.' :
            'Seuls les souvenirs autorisés peuvent guider le Veilleur.'));
          if (add.disabled) section.append(caution('Limite de '+max+(rel?' relations':' souvenirs')+' atteinte. Retire une entrée pour continuer.'));
          if (!rows.length) section.append(node('h4',rel ? 'Aucune relation établie' : 'Aucun souvenir','mw-empty'));
          for (const record of rows) {
            const item = recordView(tab,record);
            const options = {type:tab,base:n,record};
            item.append(row(button('Modifier',()=>edit(options)),button('Retirer',()=>review({...options,remove:true}),'mw-plain')));
            section.append(item);
          }
        }
      }
      paint();
    }
    function entry(heading,text,meta) {
      const item = node('article',null,'mw-entry');
      item.append(box('mw-copy',node('div',meta,'mw-meta'),node('h4',heading),node('p',text)));
      return item;
    }
    function recordView(type,r) {
      if (type==='relations') return entry(target(r.targetId),r.reason,(npc(r.targetId)?'PNJ':'Joueur')+' · '+r.stance);
      const audience = !r.shared ? 'Privé MJ' : r.playerId ? 'En tête-à-tête avec '+target(r.playerId) : 'Utilisable en public';
      return entry(memories[r.kind],r.text,audience);
    }


    function source(item) {
      const ids = [data.guildId,item.channelId,item.messageId];
      const details = node('details');
      if (item.quote) details.append(node('blockquote',item.quote));
      if (ids.every(id=>/^\d{16,20}$/.test(id))) {
        const link = node('a','Voir le message d’origine ↗');
        link.href = 'https://discord.com/channels/'+ids.join('/');
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        details.append(link);
      }
      if (!details.children.length) return null;
      details.prepend(node('summary','Source RP'));
      return details;
    }

    function journal() {
      const pending = view==='pending';
      const rows = pending?data.proposals:data.events;
      const picker = select('Filtrer par PNJ',{'':'Tous les PNJ',...Object.fromEntries(data.npcs.map(n=>[n.id,n.name]))},scope);
      const query = input('',120,'Chercher dans les entrées');
      query.type = 'search';
      query.setAttribute('aria-label','Chercher dans les entrées');
      const heading = node('h3',pending?'À arbitrer':'Chronologie');
      const list = box('mw-list');
      const summary = note('');
      summary.setAttribute('role','status');
      body.append(box('mw-sheet mw-journal',heading,
        note(pending ? 'Chaque proposition attend ta décision. Aucun envoi sur Discord.' : 'Les 300 derniers changements du registre, du plus récent au plus ancien.'),
        box('mw-filters npc-filters',picker,query),summary,list));
      function show() {
        scope = picker.value;
        const term = normalized(query.value);
        const matches = rows.filter(r=>(!scope || scope===r.npcId) && normalized([npc(r.npcId)?.name,
          r.name,r.summary,r.text,changes[r.kind],locations[r.placeKey],r.day && 'Jour '+r.day].join(' ')).includes(term));
        summary.textContent = matches.length ? matches.length+(matches.length>1?' entrées':' entrée') :
          !rows.length && pending ? 'Aucune décision en attente.' : 'Aucune entrée pour ces critères.';
        list.replaceChildren();
        const more = button('Voir la suite',append);
        let cursor = 0;
        function append() {
          more.remove();
          for (const r of matches.slice(cursor,cursor+20)) {
            const person = npc(r.npcId);
            const label = person?.name || r.name || 'PNJ à identifier';
            const item = entry(changes[r.kind] || 'Fiche du PNJ',pending?r.text:r.summary,'');
            const meta = item.querySelector('.mw-meta');
            meta.append(person ? button(label,()=>open(person.id),'mj-link') : node('strong',label));
            if (r.important) meta.append(node('strong','Important'));
            if (r.placeKey) meta.append(node('span',locations[r.placeKey]));
            if (r.day) meta.append(node('span','Jour '+r.day));
            if (r.createdAt) meta.append(node('time',date.format(new Date(r.createdAt))));
            const proof = source(r);
            if (proof) item.querySelector('.mw-copy').append(proof);
            if (pending) {
              const examine = button('Examiner',()=>inspect(r,person),primary);
              examine.disabled = !person && r.kind!=='create';
              item.append(row(examine,button('Écarter',()=>review({proposal:r,dismiss:true}),'mw-plain')));
            }
            list.append(item);
          }
          cursor += 20;
          if (cursor<matches.length) list.append(more);
        }
        append();
      }
      picker.addEventListener('change',show);
      query.addEventListener('input',show);
      show();
    }

    function inspect(p,base) {
      const options = {proposal:p,base};
      if (p.kind==='create') return edit({...options,type:'new',values:{
        name:p.name,role:p.value,placeKey:p.placeKey,portrait:'traveler',observation:p.text
      }});
      if (['memory','promise','reveal'].includes(p.kind)) return edit({...options,type:'memories',values:{
        kind:p.kind==='promise'?'promise':Object.hasOwn(memories,p.value)?p.value:'observed',
        text:p.text,playerId:p.playerId,shared:false
      }});
      if (p.kind==='relation') {
        const record = base.relations.find(r=>r.targetId===p.playerId);
        return edit({...options,type:'relations',record,values:{targetId:p.playerId,stance:p.value,reason:p.text}});
      }
      const values = {...base};
      if (p.kind==='goal') values.goal = p.text;
      if (p.kind==='move' && place(p.value)) values.placeKey = p.value;
      if (p.kind==='life' && Object.hasOwn(states,p.value)) values.life = p.value;
      edit({...options,type:'profile',values});
    }

    function start(options,action) {
      editing = options;
      nav.hidden = true;
      feedback();
      const heading = node('h3',action);
      const page = box('mw-sheet mw-form npc-form',
        box('mw-row mw-back',button('Retour',()=>{ if (allowExit()) render(); },'mw-plain','back'),
          node('span',options.base?.name || 'Registre privé')),heading);
      body.replaceChildren(page);
      focus(heading);
      if (options.conflict) page.append(caution('Le registre a changé. Vérifie les éléments actualisés avant de confirmer.'));
      const p = options.proposal;
      if (p) {
        const origin = entry(changes[p.kind],p.text,[p.name,locations[p.placeKey]].filter(Boolean).join(' · '));
        const proof = source(p);
        if (proof) {
          proof.open = true;
          origin.querySelector('.mw-copy').append(proof);
        }
        page.append(origin);
        if (p.important && !options.dismiss) page.append(caution('Cette conséquence attend ta validation individuelle.'));
      }
      return page;
    }
    function edit(options) {
      const {type,base,record,proposal} = options;
      const collection = type==='memories' || type==='relations';
      const add = !record;
      const value = options.values || (collection?record:base) || {};
      const action = {new:'Créer un PNJ',profile:'Modifier la fiche',secrets:'Modifier les secrets',
        relations:add?'Ajouter une relation':'Modifier la relation',memories:add?'Ajouter un souvenir':'Modifier le souvenir'};
      const page = start({...options},action[type]);
      const form = node('form');
      form.autocomplete = 'off';
      const fields = {};
      const addField = (key,control,label=labels[key]) => {
        fields[key] = control;
        return field(label,control);
      };
      const pair = (...els)=>box('mw-fields',...els);
      const invalid = (control,message) => {
        feedback(message);
        control.focus();
        control.scrollIntoView({block:'center'});
      };
      function secretFields() {
        form.append(addField('secret',input(value.secret,1000,'Histoire cachée, véritable motivation…',4)),
          note('Réservé aux MJ et administrateurs. Le Veilleur ne reçoit jamais cette note.'),
          addField('hint',input(value.hint,320,'Une trace observable que le Veilleur peut faire apparaître.',2)),
          note('Cet indice pourra apparaître dans les narrations. Laisse ce champ vide pour ne rien suggérer.'));
      }
      if (type==='secrets') secretFields();
      else if (type==='new' || type==='profile') {
        const badges = node('fieldset',null,'npc-badges');
        badges.append(node('legend','Médaillon'));
        for (const [key,[label]] of Object.entries(portraits)) {
          const badge = node('input');
          badge.type = 'radio';
          badge.name = 'portrait';
          badge.value = key;
          badge.checked = key===(Object.hasOwn(portraits,value.portrait)?value.portrait:'traveler');
          const option = node('label');
          option.append(badge,medal(key),node('span',label));
          badges.append(option);
        }
        const placeKeyDefault = value.placeKey || location || placeKey;
        const site = select('Lieu',{'':'Choisir un lieu',...locations},placeKeyDefault);
        const lock = check(value.locked);
        form.append(pair(addField('name',input(value.name,64,'Nom du PNJ')),addField('role',input(value.role,80,'Ex. Marchand itinérant'))),
          pair(addField('placeKey',site),addField('life',select('État',states,value.life))),
          pair(addField('rank',select('Importance',ranks,value.rank)),addField('locked',lock,'Verrouiller la fiche')),
          note('Une fiche verrouillée reste modifiable par le MJ. Les personnages disparus ou décédés ne participent plus aux scènes.'),
          badges, node('h4','Repères du Veilleur'),
          note('Ces informations peuvent guider les répliques du PNJ. Garde ses véritables secrets dans la rubrique privée.'),
          addField('goal',input(value.goal,320,'Que cherche ce personnage ?',2)),
          pair(addField('traits',input(value.traits,320,'Tempérament, peurs, limites morales…',3)),
            addField('voice',input(value.voice,320,'Tournures de phrases, gestes récurrents…',3))),
          addField('appearance',input(value.appearance,320,'Signes distinctifs, tenue…',2)));
        if (type==='new') {
          form.append(addField('observation',input(value.observation,320,'Une première rencontre, un geste observé…',2),
            'Première observation · privée'));
          form.append(node('h4','Secrets'));
          secretFields();
        }
      } else if (type==='relations') {
        const targetId = select('Personnage',{'':'Choisir une personne'});
        for (const [group,people] of [['Joueurs',data.players],['PNJ',data.npcs]]) {
          const groupNode = node('optgroup');
          groupNode.label = group;
          for (const p of people) {
            if (p.id===base.id) continue;
            groupNode.append(new Option(p.name,p.id));
          }
          targetId.append(groupNode);
        }
        targetId.value = value.targetId || '';
        form.append(addField('targetId',targetId,'Personnage'),
          note('Cette relation décrit le point de vue de '+base.name+'. Elle peut guider son jeu lorsque les deux personnages sont présents.'),
          addField('stance',input(value.stance,80,'Ex. Reconnaissant mais méfiant'),'Attitude'),
          addField('reason',input(value.reason,320,'Pourquoi ce lien ? Quelle faveur ou quelle dette les unit ?',4),'Origine du lien'));
      } else {
        const targetId = select('Personnage concerné',{'':'Aucun personnage précis',
          ...Object.fromEntries(data.players.map(p=>[p.id,p.name]))},value.playerId);
        const share = check(value.shared && (!value.playerId || player(value.playerId)));
        const audience = note('');
        const explain = () => {
          audience.textContent = !share.checked ? 'Privé MJ. Ce souvenir reste hors des narrations.' : targetId.value ?
            'Le Veilleur pourra s’en inspirer uniquement en tête-à-tête avec '+target(targetId.value)+'.' :
            'Ce souvenir pourra guider les répliques du PNJ en public.';
        };
        targetId.addEventListener('change',()=>{ share.checked = false; explain(); });
        share.addEventListener('change',explain);
        explain();
        if (proposal?.kind==='reveal') form.append(caution('Le secret reste dans la fiche privée. Vérifie qui en a été témoin avant d’autoriser le souvenir.'));
        form.append(pair(addField('kind',select('Nature',memories,value.kind),'Nature'),
          addField('playerId',targetId,'Personnage concerné')),
          addField('text',input(value.text,320,'Que sait le personnage ? Qui le lui a dit ?',4),'Souvenir'),
          addField('shared',share,'Autoriser le Veilleur à utiliser ce souvenir'),audience);
      }
      const submit = button('Vérifier',()=>{},primary);
      submit.type = 'submit';
      form.append(row(submit));
      form.addEventListener('input',()=>{ editing.dirty = true; });
      form.addEventListener('submit',e=>{
        e.preventDefault();
        if (!valid() || busy) return;
        const values = {};
        for (const [key,control] of Object.entries(fields)) values[key] = control.type==='checkbox'?control.checked:control.value.trim();
        if (fields.name) {
          if (!values.name) return invalid(fields.name,'Renseigne le nom du PNJ.');
          if (!place(values.placeKey)) return invalid(fields.placeKey,'Choisis un lieu de l’Atlas.');
          if (proposal?.kind==='create' && values.placeKey!==proposal.placeKey) {
            return invalid(fields.placeKey,'Conserve le lieu de la rencontre. Tu pourras ensuite déplacer le PNJ.');
          }
          values.portrait = form.elements.portrait.value;
        }
        if (type==='relations') {
          if (!values.targetId) return invalid(fields.targetId,'Choisis un personnage.');
          if (base.relations.some(r=>r.targetId===values.targetId && r.id!==record?.id)) {
            return invalid(fields.targetId,'Cette relation existe déjà. Reprends le lien existant.');
          }
          if (!values.stance) return invalid(fields.stance,'Indique comment le PNJ considère cette personne.');
          if (!values.reason) return invalid(fields.reason,'Précise l’origine du lien.');
        }
        if (type==='memories') {
          if (!values.text) return invalid(fields.text,'Décris le souvenir.');
          if (!values.playerId) delete values.playerId;
        }
        if (collection && add && base[type].length>=(type==='relations'?100:150)) {
          return feedback('La limite de cette rubrique est atteinte. Retire une entrée pour continuer.');
        }
        review({type,base,record,proposal,values,dirty:true});
      });
      page.append(form);
    }


    function valueLabel(key,value) {
      if (key==='locked') return value?'Verrouillée':'Libre';
      if (key==='rank') return ranks[value];
      if (key==='life') return states[value];
      if (key==='portrait') return portraits[value]?.[0] || portraits.traveler[0];
      if (key==='placeKey') return locations[value];
      return value || 'Non renseigné';
    }
    function review(options) {
      const {type,base,record,proposal,values,remove,dismiss} = options;
      const decision = dismiss?'Écarter la proposition':remove?'Retirer cette entrée':type==='new'?'Créer le PNJ':'Enregistrer les changements';
      const page = start(options,decision);
      const collection = type==='memories' || type==='relations';
      const updated = {...base,relations:base?.relations || [],memories:base?.memories || []};
      let changed = true;
      if (dismiss) page.append(note('La fiche restera inchangée.'));
      else if (collection) {
        if (record) page.append(note(remove?'Entrée à retirer':'Avant'),recordView(type,record));
        if (remove) updated[type] = base[type].filter(r=>r.id!==record.id);
        else {
          page.append(note('Après'),recordView(type,values));
          updated[type] = record?base[type].map(r=>r.id===record.id?{id:r.id,...values}:r):[...base[type],values];
        }
      } else {
        const diff = node('dl',null,'npc-facts npc-diff');
        for (const [key,label] of Object.entries(labels)) {
          if (!Object.hasOwn(values,key) || values[key]===(base?.[key]??'')) continue;
          const part = node('div');
          part.append(node('dt',label));
          if (base) part.append(node('dd',valueLabel(key,base[key]),'mw-note'));
          part.append(node('dd',valueLabel(key,values[key])));
          diff.append(part);
        }
        changed = !!diff.childElementCount;
        Object.assign(updated,values);
        if (type==='new') {
          delete updated.observation;
          if (values.observation) {
            const first = {kind:'observed',text:values.observation,shared:false};
            updated.memories.push(first);
            page.append(note('Premier souvenir'),recordView('memories',first));
          }
        }
        if (!changed) page.append(caution('Aucune modification. Reprends la fiche pour la corriger.'));
        else page.append(diff);
        if (updated.life==='dead' && base?.life!=='dead') page.append(caution('Ce décès mettra fin aux interventions de ce personnage.'));
        if (values.hint && values.hint!==base?.hint) page.append(caution('Le Veilleur pourra faire apparaître cet indice.'));
      }
      const confirm = button(dismiss?'Confirmer le rejet':remove?'Confirmer le retrait':type==='new'?'Confirmer la création':'Confirmer et enregistrer',()=>{
        if (dismiss) return load('npc_dismiss',{id:proposal.id,confirmed:true},()=>render('Proposition écartée.'));
        const params = {npc:updated,confirmed:true};
        if (proposal) params.proposalId = proposal.id;
        load('npc_save',params,()=>{
          currentId = data.savedId || updated.id;
          view = 'profiles';
          tab = collection || type==='secrets'?type:'profile';
          search = location = '';
          render(remove?'Entrée retirée.':type==='new'?'PNJ créé.':'Fiche enregistrée.');
        });
      },primary);
      confirm.disabled = !changed;
      if (!dismiss) page.append(note('La mise à jour concerne le registre privé. Aucun message ne sera envoyé sur Discord.'));
      const back = button(dismiss || remove?'Annuler':'Reprendre',()=>dismiss || remove?render():edit(options));
      page.append(row(back,confirm));
    }

    // Après un conflit, conserver les champs saisis et les comparer à la fiche
    // relue, sans recopier les autres rubriques depuis une version périmée.
    function reconcile(draft) {
      const {type,base,record,proposal,values} = draft;
      const latest = base && npc(base.id);
      if (proposal && !data.proposals.some(p=>p.id===proposal.id)) return render('Cette proposition a déjà été traitée.');
      if (!values || (base && !latest)) return render('Registre actualisé. Vérifie la dernière version.');
      const current = record && latest[type].find(r=>r.id===record.id);
      if (record && !current) return render('Cette entrée a été retirée. Vérifie le registre.');
      const merged = {...values};
      if (type==='profile' || type==='secrets') {
        for (const key of Object.keys(merged)) if (merged[key]===base[key]) merged[key] = latest[key];
      }
      edit({type,base:latest,record:current,values:merged,proposal,dirty:true,conflict:true});
    }
    return dialog;
  };
})();
