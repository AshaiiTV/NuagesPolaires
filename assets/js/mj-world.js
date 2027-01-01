/* Le registre reste dans le dialogue privé du MJ. Les seules écritures
   possibles ici concernent le monde, jamais une narration ni son envoi. */
(function () {
  'use strict';

  const visibility = {
    visible:'Visible en scène', clue:'À découvrir', restricted:'Personnages choisis', secret:'Secret MJ'
  };
  const hints = {
    visible:'Le Veilleur peut utiliser ce fait dans ses prochains brouillons.',
    clue:'Le fait et son indice restent privés. À toi de décider quand la découverte a lieu.',
    restricted:'Note qui connaît ce fait. Le Veilleur le garde hors de ses brouillons.',
    secret:'Seuls les MJ et les administrateurs peuvent lire ce fait. Le Veilleur ne le reçoit pas.'
  };
  const symbols = {
    compass:'M12 1v3m0 16v3M1 12h3m16 0h3M3 12a9 9 0 1 1 18 0 9 9 0 1 1-18 0Zm5 4 2-6 6-2-2 6Z',
    lock:'M6 10h12v10H6zm2 0V7a4 4 0 1 1 8 0v3m-4 4v2',
    time:'M4 5v5h5m-5 0a8.6 8.6 0 1 1 1 7m7-10v5l3 2',
    star:'m12 2 2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8Z',
    close:'M6 6l12 12M6 18 18 6',
    back:'M20 12H4m7-7-7 7 7 7'
  };
  function node(tag, value, cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (value != null) el.textContent = value;
    return el;
  }
  function box(cls, ...children) {
    const el = node('div', null, cls);
    el.append(...children);
    return el;
  }
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const line = document.createElementNS(svg.namespaceURI, 'path');
    line.setAttribute('d', symbols[name]);
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.append(line);
    return svg;
  }
  function button(label, fn, cls = 'mj-button', symbol) {
    const el = node('button', label, cls);
    el.type = 'button';
    if (symbol) el.prepend(icon(symbol));
    el.addEventListener('click', fn);
    return el;
  }
  function link(label, href) {
    const el = node('a', label);
    el.href = href;
    el.target = '_blank';
    el.rel = 'noopener noreferrer';
    return el;
  }
  function field(label, input) {
    const el = node('label', label);
    el.append(input);
    return el;
  }
  function select(label, options, value) {
    const el = node('select');
    el.setAttribute('aria-label', label);
    for (const [key, name] of Object.entries(options)) el.add(new Option(name, key));
    if (value != null) el.value = value;
    return el;
  }
  // Même identité de rubrique que words() côté serveur.
  const normalized = value => String(value).normalize('NFKD').replace(/\p{M}/gu,'')
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const note = value => node('p', value, 'mw-note');
  const warning = value => node('p', value, 'mw-caution');
  const primary = 'mj-button mj-primary';
  const date = new Intl.DateTimeFormat('fr-FR', {day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit'});

  window.npOpenMjWorld = function ({request, placeKey, active, onChange}) {
    const root = document.querySelector('#p-mj-panel');
    const allowed = () => active() && !window.__logoutBusy && window.CU && ['mj','admin'].includes(roleKey(CU));
    if (!root || !allowed() || root.querySelector('.mj-world[open]')) return;
    const {places, regions} = window.NPAtlasLieux;
    const place = key => places.find(p => p.key === key);
    const dialog = node('dialog', null, 'mj-confirm mj-world');
    const title = node('h2', 'Mémoire du monde');
    title.id = 'mw-title';
    dialog.setAttribute('aria-labelledby', title.id);
    const nav = node('nav', null, 'mw-nav');
    nav.setAttribute('aria-label', 'Registre du monde');
    const body = box('mw-body');
    const status = box('mw-status');
    status.setAttribute('role','status');
    let data, editing, busy = false, view = 'places', privateView = false;
    let filter = {};
    const valid = () => dialog.open && dialog.isConnected && allowed();
    const allowExit = () => (!busy || !editing) && (!editing?.dirty || window.confirm('Abandonner la saisie en cours ?'));
    const close = button('Fermer', () => { if (allowExit()) dialog.close(); }, 'mw-plain mw-close', 'close');
    close.setAttribute('aria-label','Fermer la mémoire du monde');
    dialog.append(box('mw-header', icon('compass'), title, nav, close), status, body);
    dialog.addEventListener('keydown', e => e.stopPropagation());
    dialog.addEventListener('cancel', e => {
      if (editing) {
        e.preventDefault();
        if (allowExit()) render();
      }
    });
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    root.append(dialog);
    dialog.showModal();
    load(placeKey);

    function feedback(message = '', retry) {
      status.textContent = message;
      if (retry) status.append(button('Actualiser', retry, 'mj-link'));
    }
    function loading(value) {
      busy = value;
      // Garder Échap dans le dialogue même si le contrôle actif devient inerte.
      if (value) {
        title.tabIndex = -1;
        title.focus({preventScroll:true});
      }
      nav.inert = body.inert = value;
      body.setAttribute('aria-busy', String(value));
      close.disabled = value && Boolean(editing);
    }
    async function load(key, then = () => render()) {
      if (busy || !valid()) return;
      loading(true);
      feedback('Lecture du registre…');
      try {
        const result = await request('world', key ? {placeKey:key} : {});
        if (!valid()) return;
        if (!place(result.placeKey) || (key && key !== result.placeKey)) throw new Error('Lieu introuvable.');
        data = result;
        feedback();
        then();
      } catch (error) {
        failed(error, () => load(key, then));
      } finally {
        loading(false);
      }
    }
    function failed(error, retry) {
      if (!valid()) return;
      if ([401,403].includes(error.status)) {
        nav.replaceChildren();
        body.replaceChildren();
        data = editing = null;
        return feedback('Accès au registre refusé. Ferme cette fenêtre et vérifie tes droits MJ.');
      }
      feedback(error.message || 'Registre indisponible.', retry);
    }
    async function write(action, params, message) {
      if (!valid() || busy || editing?.stale) return;
      loading(true);
      feedback('Enregistrement…');
      const key = data.placeKey;
      try {
        const result = await request(action, {placeKey:key, version:data.version, ...params});
        if (!valid()) return;
        data = result;
        if (action === 'world_save') privateView = params.fact.visibility !== 'visible';
        if (action === 'world_defer') { view = 'pending'; filter = {placeKey:key}; }
        render(message);
        onChange?.();
      } catch (error) {
        if (!valid()) return;
        if ([409,412].includes(error.status)) {
          const draft = editing;
          draft.stale = true;
          body.querySelectorAll('button.mj-primary').forEach(el => { el.disabled = true; });
          failed(new Error('Le lieu a changé. Actualise pour comparer avant de confirmer.'), () => load(key, () => {
            const proposal = draft.proposal && data.proposals.find(p => p.id === draft.proposal.id);
            if ((draft.proposal && !proposal) || !draft.fact) return render('Registre actualisé. Vérifie la dernière décision.');
            editor({proposal, fact:draft.fact, defer:draft.defer, dirty:true, clueFrom:draft.clueFrom,
              base:draft.base && existing(draft.base.topic), conflict:true});
          }));
        } else failed(error);
      } finally {
        loading(false);
      }
    }
    function focus(el) {
      el.tabIndex = -1;
      // Attendre la fin de loading() sans reprendre le focus au premier champ saisi.
      queueMicrotask(() => { if (valid() && el.isConnected) el.focus({preventScroll:true}); });
    }
    function navigate(next, key = '') {
      view = next;
      filter = {placeKey:key};
      if (next === 'places') privateView = false;
      render();
    }
    function render(message = '') {
      editing = null;
      feedback(message);
      nav.hidden = false;
      nav.replaceChildren();
      for (const [key, label, symbol] of [['places','Lieux','compass'], ['history','Chronologie','time'], ['pending','À arbitrer','star']]) {
        const tab = button(label, () => navigate(key), 'mw-plain', symbol);
        tab.setAttribute('aria-pressed', String(view === key));
        if (key === 'pending') tab.append(node('b', data.proposals.length));
        nav.append(tab);
      }
      body.replaceChildren();
      if (view === 'places') showPlace();
      else showJournal();
      focus(body.querySelector('h3'));
    }

    function placeSelect(selected, all) {
      const el = select(all ? 'Filtrer par lieu' : 'Choisir un lieu', all ? {'':'Tous les lieux'} : {});
      for (const [id, region] of Object.entries(regions)) {
        const group = node('optgroup');
        group.label = region.name;
        places.filter(p => p.region === id).forEach(p => group.append(new Option(p.name, p.key)));
        el.append(group);
      }
      el.value = selected;
      return el;
    }
    function showPlace() {
      const current = place(data.placeKey);
      const sidebar = node('nav', null, 'mw-side');
      sidebar.setAttribute('aria-label', 'Lieux par région');
      function choose(key) { load(key, () => navigate('places')); }
      const picker = placeSelect(current.key, false);
      picker.addEventListener('change', () => { choose(picker.value); picker.value = current.key; });
      const mobile = box('mw-switch', picker);
      for (const [id, region] of Object.entries(regions)) {
        sidebar.append(node('h4', region.name));
        for (const p of places.filter(p => p.region === id)) {
          const info = data.places.find(row => row.key === p.key);
          const btn = button(p.name, () => choose(p.key), 'mw-plain');
          if (info?.pending) {
            const flag = node('b', info.pending);
            flag.setAttribute('aria-label', info.pending + ' à arbitrer');
            btn.append(flag);
          } else if (info?.count) {
            const count = node('span', info.count, 'mw-count');
            count.setAttribute('aria-label', info.count + (info.count === 1 ? ' fait' : ' faits'));
            btn.append(count);
          }
          if (p.key === current.key) btn.setAttribute('aria-current','location');
          sidebar.append(btn);
        }
      }
      const heading = node('h3', current.name);
      const hero = box('mw-hero', node('span', regions[current.region].name, 'mw-label'), heading);
      hero.dataset.region = current.region;
      if (current.note) hero.append(node('p', current.note));
      hero.append(link('Ouvrir l’Atlas ↗', '#cartes'));
      const sheet = box('mw-sheet', hero);
      body.append(box('mw-layout', sidebar, box('mw-right', mobile, sheet)));
      requestAnimationFrame(() => sidebar.querySelector('[aria-current]')?.scrollIntoView({block:'nearest'}));

      const facts = data.facts.filter(f => (f.visibility !== 'visible') === privateView);
      const pending = data.proposals.filter(p => p.placeKey === current.key).length;
      const tabs = box('mw-row mw-subnav');
      for (const [isPrivate, label] of [[false,'État actuel'],[true,'Secrets']]) {
        const tab = button(label, () => { privateView = isPrivate; render(); }, 'mw-plain', isPrivate ? 'lock' : '');
        tab.setAttribute('aria-pressed', String(privateView === isPrivate));
        tab.append(node('span', data.facts.filter(f => (f.visibility !== 'visible') === isPrivate).length));
        tabs.append(tab);
      }
      tabs.append(button('Historique', () => navigate('history', current.key), 'mw-plain', 'time'));
      sheet.append(tabs);
      const section = box('mw-pad');
      if (pending) section.append(button(pending + (pending === 1 ? ' décision en attente' : ' décisions en attente') + '  →',
        () => navigate('pending', current.key), 'mw-plain mw-pending', 'star'));
      section.append(box('mw-row mw-add',
        button(privateView ? 'Ajouter un secret' : 'Ajouter un fait', () => editor({}), primary),
        button('Prévoir une suite', () => editor({defer:true}), 'mj-button', 'time')));
      if (!facts.length) section.append(node('h4', privateView ? 'Aucun secret ici' : 'Aucun fait établi', 'mw-empty'));
      section.append(note(privateView ? 'Ces informations restent entre MJ, hors des brouillons du Veilleur.'
        : 'Ces faits guident les prochains brouillons du Veilleur. Aucun envoi sur Discord.'));
      for (const fact of facts) section.append(entry(fact, 'current'));
      sheet.append(section);
    }

    function showJournal() {
      const pending = view === 'pending';
      const sheet = box('mw-sheet mw-journal');
      const heading = node('h3', pending ? 'À arbitrer' : 'Chronologie');
      const list = box('mw-list');
      const source = pending ? data.proposals : data.events;
      const picker = placeSelect(filter.placeKey || '', true);
      const kinds = pending ? {'':'Toutes les suites',rp:'Choix RP', deferred:'Suites différées'}
        : {'':'Faits visibles',private:'Secrets',important:'Faits visibles importants',all:'Tout, secrets inclus'};
      const kind = select('Filtrer par type', kinds, filter.kind || '');
      const search = node('input');
      search.type = 'search';
      search.placeholder = 'Rubrique, personnage ou jour RP';
      search.value = filter.query || '';
      search.setAttribute('aria-label','Rechercher dans le registre');
      const count = note('');
      count.setAttribute('role','status');
      sheet.append(heading, note(pending
        ? 'Chaque suite attend ta décision. Tu peux modifier une proposition avant de la valider.'
        : 'Les 200 derniers changements du monde, du plus récent au plus ancien. Les secrets sont masqués par défaut.'),
        box('mw-filters', picker, kind, search), count, list);
      body.append(sheet);
      function update() {
        filter = {placeKey:picker.value, kind:kind.value, query:search.value};
        const term = normalized(filter.query);
        const matches = source.filter(row => {
          if (filter.placeKey && row.placeKey !== filter.placeKey) return false;
          if (pending) {
            if (filter.kind && row.kind !== filter.kind) return false;
          } else if (filter.kind !== 'all') {
            if ((filter.kind === 'private') !== (row.visibility !== 'visible')) return false;
            if (filter.kind === 'important' && !row.important) return false;
          }
          return !term || normalized([row.topic, row.text, place(row.placeKey)?.name, row.condition,
            row.day ? 'Jour ' + row.day : '', ...row.participants || []].join(' ')).includes(term);
        });
        count.textContent = matches.length > 0 ? matches.length + (matches.length > 1 ? ' entrées' : ' entrée') :
          pending && !source.length ? 'Aucune décision en attente.' : 'Aucune entrée pour ces critères.';
        list.replaceChildren();
        const more = button('Voir la suite', append);
        let cursor = 0;
        function append() {
          more.remove();
          for (const row of matches.slice(cursor, cursor + 20)) list.append(entry(row, view));
          cursor += 20;
          if (cursor < matches.length) list.append(more);
        }
        append();
      }
      picker.addEventListener('change', update);
      kind.addEventListener('change', update);
      search.addEventListener('input', update);
      update();
    }
    function sourceOf(row) {
      if (!row.quote && !row.participants?.length && !row.messageId) return null;
      const details = node('details');
      details.append(node('summary', 'Source RP' + (row.participants?.length ? ' · ' + row.participants.join(', ') : '')));
      if (row.quote) details.append(node('blockquote', row.quote));
      const ids = [data.guildId, row.channelId, row.messageId];
      if (ids.every(id => /^\d{16,20}$/.test(id))) details.append(link('Voir le message d’origine ↗', 'https://discord.com/channels/' + ids.join('/')));
      return details;
    }
    function entry(row, mode) {
      const item = node('article', null, 'mw-entry');
      const meta = box('mw-meta');
      const pending = mode === 'pending';
      const label = pending ? (row.kind === 'deferred' ? 'Suite différée' : 'Choix RP') : visibility[row.visibility];
      if (mode === 'history' || pending) {
        meta.append(button(place(row.placeKey).name, () => load(row.placeKey, () => {
          privateView = !pending && row.visibility !== 'visible';
          view = 'places';
          render();
        }), 'mj-link'));
      }
      if (mode !== 'current' || privateView) meta.append(node('span', label));
      if (row.important) meta.append(node('strong', 'Important'));
      if (row.day) meta.append(node('span', 'Jour ' + row.day));
      if (row.createdAt) meta.append(node('time', date.format(new Date(row.createdAt))));
      if (mode === 'history') meta.append(node('span', row.active ? 'Actuel' : 'Archivé'));
      const content = box('mw-copy', meta, node('h4', row.topic), node('p', row.text));
      if (row.visibility === 'restricted') content.append(note('Personnages informés · ' +
        row.playerIds.map(id => data.players.find(p => p.id === id)?.name || 'personnage indisponible').join(', ')));
      if (row.clue) content.append(box('mw-detail', node('strong','Indice'), node('p', row.clue)));
      if (row.condition) content.append(box('mw-detail', node('strong', pending ? 'Déclencheur' : 'Condition'), node('p',row.condition)));
      const source = sourceOf(row);
      if (source) content.append(source);
      item.append(content);
      if (mode === 'current') {
        const actions = box('mw-row',
          button('Modifier', () => editor({base:row}), 'mj-button'),
          button('Retirer', () => remove(row), 'mw-plain'));
        if (row.clue && row.visibility !== 'visible') actions.prepend(button('Préparer un indice',
          () => editor({fact:{text:row.clue,visibility:'visible'}, clueFrom:row}), 'mj-button'));
        item.append(actions);
      }
      if (pending) {
        function resolve(dismiss) {
          load(row.placeKey, () => {
            const proposal = data.proposals.find(p => p.id === row.id);
            if (!proposal) return render('Cette proposition a déjà été traitée.');
            if (dismiss) remove(proposal);
            else editor({proposal});
          });
        }
        item.append(box('mw-row', button('Examiner', () => resolve(false), primary),
          button('Écarter', () => resolve(true), 'mw-plain')));
      }
      return item;
    }

    function startEdit(label, back = () => { if (allowExit()) render(); }) {
      nav.hidden = true;
      const heading = node('h3', label);
      const page = box('mw-sheet mw-form',
        box('mw-row mw-back', button('Retour', back, 'mw-plain', 'back'), node('span', place(data.placeKey).name)),
        heading);
      body.replaceChildren(page);
      feedback();
      focus(heading);
      return page;
    }
    function remove(row) {
      editing = {proposal:row.kind ? row : null};
      const discard = Boolean(row.kind);
      const page = startEdit(discard ? 'Écarter cette proposition ?' : 'Retirer ce fait ?');
      page.append(entry(row, 'review'), note(discard
        ? 'Le lieu reste inchangé. Cette proposition quittera la file des décisions.'
        : 'Le fait quittera l’état actuel. Son historique restera accessible.'),
        box('mw-row', button('Annuler', () => render()),
          button(discard ? 'Confirmer le rejet' : 'Confirmer le retrait', () => discard
            ? write('world_dismiss', {id:row.id}, 'Proposition écartée.')
            : write('world_retire', {id:row.id,confirmed:true}, 'Fait retiré.'), primary)));
    }
    function existing(topic) {
      return data.facts.find(row => normalized(row.topic) === normalized(topic));
    }
    function editor(options) {
      const {proposal, base, defer, clueFrom} = options;
      editing = options;
      const original = base || (proposal && existing(proposal.topic));
      const initial = options.fact || original || {};
      const content = options.fact || proposal || base;
      const page = startEdit(defer ? 'Prévoir une suite' : proposal ? 'Examiner une proposition' :
        base ? 'Modifier le fait' : clueFrom ? 'Préparer un indice' : privateView ? 'Ajouter un secret' : 'Ajouter un fait');
      if (options.conflict) page.append(warning('Ton texte est conservé. Vérifie le nouvel état avant de confirmer.'));
      if (proposal) {
        const source = sourceOf(proposal);
        if (proposal.important) page.append(warning('Conséquence importante à valider.'));
        if (proposal.condition) page.append(note('Déclencheur · ' + proposal.condition));
        if (source) { source.open = true; page.append(source); }
      }
      if (clueFrom) page.append(note('Choisis une nouvelle rubrique. Seul l’indice est repris, le secret restera intact.'));
      const form = node('form');
      form.autocomplete = 'off';
      form.addEventListener('input', () => { editing.dirty = true; });
      const topic = node('input');
      topic.maxLength = 64;
      topic.required = true;
      topic.value = content?.topic || '';
      topic.placeholder = 'Ex. Accès au sous-sol';
      const day = node('input');
      day.type = 'number';
      day.min = 1;
      day.max = 99999;
      day.placeholder = 'Facultatif';
      day.value = content?.day || '';
      function area(value, placeholder, required) {
        const el = node('textarea');
        el.maxLength = 320;
        el.value = value || '';
        el.rows = required ? 3 : 2;
        el.required = required;
        el.placeholder = placeholder;
        return el;
      }
      const text = area(content?.text, 'Décris le changement en une ou deux phrases.', true);
      const condition = area(defer ? content?.condition : initial.condition, 'Ex. Au retour de la patrouille.', false);
      const clue = area(initial.clue, 'Un signe que les personnages peuvent percevoir.', false);
      const important = node('input');
      important.type = 'checkbox';
      important.checked = Boolean(content?.important || original?.important);
      const access = select('Visibilité', visibility, initial.visibility || (!proposal && privateView ? 'secret' : 'visible'));
      const explanation = note('');
      const players = node('fieldset', null, 'mw-players');
      players.append(node('legend', 'Qui connaît le fait ?'));
      for (const player of data.players) {
        const input = node('input');
        input.type = 'checkbox';
        input.value = player.id;
        input.checked = initial.playerIds?.includes(player.id) || false;
        players.append(field(player.name,input));
      }
      const detail = box('mw-fields', field('Indice facultatif',clue), field('Condition de découverte',condition));
      function showAccess() {
        explanation.textContent = hints[access.value];
        players.hidden = access.value !== 'restricted';
        detail.hidden = access.value === 'visible';
      }
      showAccess();
      access.addEventListener('change', showAccess);
      const conflict = box('mw-conflict');
      function compare() {
        const match = base || existing(topic.value);
        conflict.replaceChildren();
        if (!defer && match) {
          conflict.append(note('État actuel · ' + visibility[match.visibility]), node('p', match.text));
          if (!base) conflict.append(warning('Cette rubrique existe déjà. Confirmer remplacera son contenu.'));
          if (base && existing(topic.value) && existing(topic.value).id !== base.id)
            conflict.append(warning('Ce nom est déjà pris par une autre rubrique.'));
        }
      }
      compare();
      topic.addEventListener('input', compare);
      form.append(box('mw-fields mw-topic', field('Rubrique',topic), field('Jour RP',day)), conflict,
        field(defer ? 'Suite envisagée' : 'Fait à retenir', text));
      if (defer) {
        form.append(field('Condition de déclenchement', condition),
          note('Indique le jour RP ou une condition. La suite restera à arbitrer jusqu’à ta décision.'));
      } else {
        form.append(box('mw-fields mw-options', field('Visibilité', access), field('Conséquence importante', important)),
          explanation, players, detail);
      }
      const next = node('button', 'Vérifier', primary);
      next.type = 'submit';
      form.append(box('mw-row', button('Annuler', () => { if (allowExit()) render(); }, 'mw-plain'), next));
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (!valid() || busy) return;
        function invalid(field, message) { feedback(message); field?.focus(); }
        if (!normalized(topic.value)) return invalid(topic, 'Précise une rubrique.');
        if (base && existing(topic.value) && existing(topic.value).id !== base.id)
          return invalid(topic, 'Choisis un autre nom de rubrique.');
        if (!text.value.trim()) return invalid(text, 'Renseigne le contenu.');
        if (clueFrom && existing(topic.value)) return invalid(topic, 'Utilise une rubrique encore libre pour cet indice.');
        if (defer && !condition.value.trim() && !day.value) return invalid(condition,'Précise un jour RP ou un déclencheur.');
        const fact = {topic:topic.value.trim(), text:text.value.trim(), day:day.value ? Number(day.value) : null,
          condition:defer || access.value !== 'visible' ? condition.value.trim() : ''};
        if (!defer) {
          const ids = players.hidden ? [] : [...players.querySelectorAll('input:checked')].map(el => el.value);
          if (!players.hidden && !ids.length) return invalid(players.querySelector('input') || access, 'Choisis au moins un personnage.');
          Object.assign(fact, {visibility:access.value, playerIds:ids,
            clue:detail.hidden ? '' : clue.value.trim(), important:important.checked});
        }
        review({...options, fact});
      });
      page.append(form);
    }
    function review(options) {
      const {fact, proposal, defer} = options;
      editing = options;
      const previous = !defer && (options.base || existing(fact.topic));
      const page = startEdit(defer ? 'Confirmer le rappel' : previous ? 'Confirmer le remplacement' : 'Confirmer l’ajout',
        () => { if (!options.stale) editor(options); else if (allowExit()) render(); });
      if (previous) page.append(note('Avant · ' + previous.topic + ' · ' + visibility[previous.visibility]), node('p', previous.text));
      if (previous && fact.visibility === 'visible' && previous.visibility !== 'visible')
        page.append(warning('Cette rubrique était privée. Le nouveau texte sera accessible au Veilleur.'));
      if (fact.important || proposal?.important) page.append(warning('Ta confirmation valide cette conséquence importante.'));
      page.append(entry(defer ? {...fact,kind:'deferred'} : fact, 'review'),
        note((defer ? 'Ce rappel restera à arbitrer.' : hints[fact.visibility]) + ' Aucun envoi sur Discord.'));
      function confirm() {
        if (defer) return write('world_defer', fact, 'Suite ajoutée aux décisions en attente.');
        const params = {fact, confirmed:true};
        if (previous) params.previousId = previous.id;
        if (proposal) params.proposalId = proposal.id;
        write('world_save', params, 'Registre mis à jour.');
      }
      page.append(box('mw-row', button('Reprendre', () => {
        if (options.stale) return status.querySelector('button')?.click();
        editor(options);
      }),
        button(defer ? 'Créer le rappel' : previous ? 'Confirmer et remplacer' : 'Confirmer et enregistrer', confirm, primary)));
    }
    return dialog;
  };
})();
