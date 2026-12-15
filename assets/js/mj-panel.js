/* Les scènes et les modifications locales restent en mémoire jusqu’à la déconnexion. */
(function () {
  'use strict';

  const statuses = {
    queued: 'En attente', generating: 'En préparation', ready: 'À relire',
    failed: 'À relancer', sending: 'Envoi en cours', sent: 'Envoyé',
    uncertain: 'Envoi à vérifier', archived: 'Archivé'
  };
  const hints = {
    queued: 'Demande reçue. Le brouillon apparaîtra ici dès qu’il sera prêt.',
    generating: 'Le Veilleur relit la scène et prépare le prochain passage.',
    sending: 'Le panel prépare les souvenirs et transmet le passage validé à Discord.',
    uncertain: 'Vérifie si le message est arrivé dans le salon. Un second envoi est bloqué pour éviter les doublons.'
  };
  let panel;
  let timer;

  function create(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function button(label, fn, className = 'mj-button') {
    const el = create('button', label, className);
    el.type = 'button';
    el.addEventListener('click', fn);
    return el;
  }

  function link(label, url) {
    const anchor = create('a', label);
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    return anchor;
  }

  function active(p) {
    return p === panel && !window.__logoutBusy && window.CU && ['admin', 'mj'].includes(roleKey(CU));
  }

  function channel(draft) {
    return draft.channelName ? '#' + draft.channelName : 'Salon ' + draft.channelId;
  }

  function date(value) {
    const instant = new Date(value);
    return Number.isNaN(instant.getTime()) ? '' : instant.toLocaleString('fr-FR', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
  }

  function statusLabel(draft) {
    if (draft.id === 'essai' && draft.status === 'sent') return 'Envoi simulé';
    if (draft.outdated) return 'Scène dépassée';
    return statuses[draft.status] || draft.status;
  }

  function inHistory(draft) {
    return draft.status === 'sent' || draft.status === 'archived';
  }

  async function request(action, params) {
    let result;
    try {
      result = await _jsonPost('/.netlify/functions/mj-panel', {action, ...params}, {silent:true});
    } catch {
      throw new Error('Connexion interrompue. Vérifie ton réseau puis actualise le panel.');
    }
    if (result.ok !== true) {
      const error = new Error(result.error || 'Le serveur du compagnon est indisponible.');
      error.status = result.status;
      throw error;
    }
    return result;
  }

  function feedback(p, message, warning = false) {
    p.status.textContent = message;
    p.status.classList.toggle('mj-warning', warning);
  }

  function dirty(p) {
    return p.draft && p.editor && p.editor.value !== p.draft.text;
  }

  function allowChange(p) {
    return !dirty(p) || window.confirm('Quitter ce brouillon et abandonner les modifications non enregistrées ?');
  }

  function discordLink(draft, messageId, label) {
    const ids = [draft.guildId, draft.channelId];
    if (messageId) ids.push(messageId);
    if (!ids.every(id => typeof id === 'string' && /^\d{17,20}$/.test(id))) return null;
    return link(label, 'https://discord.com/channels/' + ids.join('/'));
  }

  function showSources(p, draft) {
    const previous = p.detail.querySelector('.mj-context');
    previous?.remove();
    const sources = draft.sources || [];
    if (!sources.length) return;
    const context = create('aside', null, 'mj-context');
    context.append(create('h3', 'Contexte de la scène'));
    const groups = [
      ['message', 'Messages du RP'], ['character', 'Fiches de personnage'],
      ['memory', 'Souvenirs utilisés'], ['previous', 'Dernière réponse du MJ']
    ];
    for (const [kind, title] of groups) {
      const entries = sources.filter(source => source.kind === kind);
      if (!entries.length) continue;
      const section = create('details', null, 'mj-sources');
      section.dataset.kind = kind;
      section.open = previous?.querySelector('[data-kind="' + kind + '"]')?.open ?? (kind === 'message' && entries.length <= 4);
      section.append(create('summary', kind === 'previous' ? title : title + ' (' + entries.length + ')'));
      const list = create('ul');
      for (const source of entries) {
        const item = create('li');
        const jump = kind === 'message' && discordLink(draft, source.id, source.label);
        const author = create('strong');
        if (kind === 'memory' && source.playerId) {
          const open = button(source.label, () => memoryDialog(p, source.playerId), 'mj-link');
          open.setAttribute('aria-label', 'Voir la mémoire du personnage ' + source.label);
          author.append(open);
        } else author.append(jump || source.label);
        if (jump) jump.title = 'Ouvrir le message sur Discord';
        if (kind !== 'previous') item.append(author);
        item.append(create('p', source.excerpt));
        if (source.reason) item.append(create('p', source.reason, 'mj-source-note'));
        list.append(item);
      }
      section.append(list);
      context.append(section);
    }
    if (!sources.some(source => source.kind === 'character')) {
      context.append(create('p', 'Aucune fiche reconnue. Pour la prochaine commande, précise le nom du personnage dans la consigne.', 'mj-note'));
    }
    p.detail.append(context);
  }

  // Ne pas reconstruire l’éditeur : le MJ peut être en pleine relecture.
  function syncMemorySources(p, data, forgottenId) {
    if (!p.draft?.sources) return;
    let changed = false;
    p.draft.sources = p.draft.sources.filter(source => {
      if (source.kind !== 'memory' || source.playerId !== data.playerId) return true;
      if (source.id === forgottenId) {
        changed = true;
        return false;
      }
      const current = data.memories.find(m => m.id === source.id);
      if (current && source.excerpt !== current.fact) {
        source.excerpt = current.fact;
        changed = true;
      }
      return true;
    });
    if (changed) showSources(p, p.draft);
  }

  const sampleCharacters = [
    {id:'iris', name:'Iris', classe:'Mizu', level:4, xp:72, pv:'18 PV sur 24'},
    {id:'nils', name:'Nils', classe:'Hikari', level:3, xp:27, pv:'16 PV sur 20'}
  ];

  function sampleMemories() {
    const yesterday = new Date(Date.now() - 86400000).toISOString();
    return [
      {id:'signal', playerId:'iris', fact:'Iris connaît le signal des passeurs. Trois éclats de lanterne annoncent une traversée.',
        quote:'Le passeur montre à Iris comment couvrir la flamme trois fois pour appeler le bac.',
        channelName:'le-port', createdAt:yesterday, pinned:true, revision:1},
      {id:'jetee', playerId:'nils', fact:'Nils a repéré une corde qui relie la jetée à la rive du phare.',
        quote:'Sous les planches, Nils distingue une corde qui file vers l’autre rive.',
        channelName:'la-jetée', createdAt:yesterday, pinned:false, revision:1}
    ];
  }

  // L’essai utilise des extraits de la version validée, sans appel au modèle.
  function rememberSample(p) {
    const sentences = p.draft.text.trim().split(/(?<=[.!?…])\s+|\n+/);
    for (const {id, name} of sampleCharacters) {
      const line = sentences.find(text => text.includes(name)) ||
        p.draft.sources.find(source => source.kind === 'message' && source.label === name)?.excerpt;
      if (!line) continue;
      const fact = line.length > 320 ? line.slice(0, 319) + '…' : line;
      p.sampleMemories.unshift({id:'phare-' + id, playerId:id, fact, quote:line, pinned:false,
        channelName:p.draft.channelName, createdAt:new Date().toISOString(), revision:1});
    }
  }

  function sampleMemoryRequest(p, action, {playerId = 'iris', memoryId, fact, pinned}) {
    const entry = p.sampleMemories.find(m => m.id === memoryId && m.playerId === playerId);
    if (action === 'forget_memory') p.sampleMemories = p.sampleMemories.filter(m => m !== entry);
    if (action === 'pin_memory') entry.pinned = pinned;
    if (action === 'edit_memory') entry.fact = fact;
    if (entry) entry.revision++;
    const memories = p.sampleMemories.filter(m => m.playerId === playerId).sort((a,b) => b.pinned - a.pinned);
    const character = sampleCharacters.find(c => c.id === playerId);
    return {characters:sampleCharacters, playerId, memories, profile:character ? NPMJProfile.build(character) : null};
  }

  function memoryDialog(p, initialPlayerId) {
    if (!active(p)) return;
    const dialog = create('dialog', null, 'mj-confirm mj-memories');
    const heading = create('div', null, 'mj-scene-title');
    const title = create('h2', 'Mémoire des personnages');
    title.id = 'mj-memory-title';
    dialog.setAttribute('aria-labelledby', title.id);
    const close = button('Fermer', () => { if (allowDiscard()) dialog.close(); }, 'mj-link');
    heading.append(title, close);
    const description = p.demo
      ? 'Scène d’essai · Ces souvenirs disparaîtront en quittant l’essai.'
      : 'Après l’envoi sur Discord, les nouveaux souvenirs servent à préparer les prochaines scènes.';
    const toolbar = create('div', null, 'mj-memory-picker');
    const label = create('label', 'Personnage');
    const picker = create('select');
    picker.id = label.htmlFor = 'mj-memory-player';
    const pins = create('span', null, 'mj-count');
    toolbar.append(label, picker, pins);
    toolbar.hidden = true;
    const status = create('div');
    status.setAttribute('role', 'status');
    const list = create('div', null, 'mj-memory-list');
    dialog.append(heading, create('p', description, 'mj-note'), toolbar, status, list);
    let editing;
    let busy = false;
    const pageSize = 50;
    let limit = pageSize;

    function allowDiscard() {
      return !editing || editing.value.trim() === editing.defaultValue ||
        window.confirm('Abandonner la correction de ce souvenir ?');
    }

    function edit(entry, body) {
      picker.disabled = true;
      list.classList.add('mj-editing');
      const field = editing = create('textarea');
      field.defaultValue = entry.fact;
      field.rows = 3;
      field.maxLength = 320;
      field.setAttribute('aria-label', 'Corriger le souvenir');
      const actions = create('div', null, 'mj-memory-actions');
      const count = create('small', '', 'mj-count');
      const save = button('Enregistrer', () => update('edit_memory', entry, {fact:field.value.trim()}), 'mj-button mj-primary');
      function validate() {
        count.textContent = field.value.length + ' / 320';
        save.disabled = !field.value.trim() || field.value.trim() === entry.fact;
      }
      field.addEventListener('input', validate);
      validate();
      const cancel = button('Annuler', () => {
        editing = null;
        picker.disabled = false;
        list.classList.remove('mj-editing');
        body.hidden = false;
        form.remove();
        body.querySelector('button').focus();
      }, 'mj-link');
      const form = create('div');
      actions.append(count, cancel, save);
      form.append(field, actions);
      body.hidden = true;
      body.after(form);
      field.focus();
    }

    function render({characters, playerId, profile, memories, hasMore}, focusId, more) {
      const offset = list.scrollTop;
      const expanded = new Set(Array.from(list.querySelectorAll('details[open]'), node => node.dataset.memory));
      editing = null;
      list.classList.remove('mj-editing');
      toolbar.hidden = !characters.length;
      picker.replaceChildren(...characters.map(c => new Option(c.name, c.id)));
      picker.value = playerId || '';
      const pinned = memories.filter(m => m.pinned).length;
      pins.textContent = pinned + ' / 3 épinglés';
      list.replaceChildren();
      if (profile) {
        const portrait = create('section', null, 'mj-character-profile');
        renderMJProfile(portrait, profile, picker.selectedOptions[0]?.textContent);
        list.append(portrait);
      }
      if (!characters.length) {
        list.append(create('p', 'Aucun personnage disponible.', 'mj-note'));
      } else if (!memories.length) {
        list.append(create('p', 'Aucun souvenir pour ce personnage.', 'mj-note'));
      }
      for (const entry of memories) {
        const row = create('article');
        row.tabIndex = -1;
        const meta = create('div', null, 'mj-meta');
        if (entry.pinned) meta.append(create('strong', 'Épinglé', 'mj-state'));
        const source = discordLink(entry, entry.messageId, channel(entry));
        if (source) source.title = 'Ouvrir la source sur Discord';
        meta.append(source || create('span', channel(entry)), create('time', date(entry.createdAt)));
        const body = create('div', null, 'mj-memory-body');
        body.append(create('p', entry.fact, 'mj-prose'));
        if (entry.quote && entry.quote !== entry.fact) {
          const quote = create('details');
          quote.dataset.memory = entry.id;
          quote.open = expanded.has(entry.id);
          quote.append(create('summary', 'Extrait d’origine'), create('p', entry.quote, 'mj-prose'));
          body.append(quote);
        }
        const actions = create('div', null, 'mj-memory-actions');
        const pin = button(entry.pinned ? 'Désépingler' : 'Épingler',
          () => update('pin_memory', entry, {pinned:!entry.pinned}), 'mj-link');
        pin.disabled = !entry.pinned && pinned >= 3;
        const forget = button('Oublier', () => {
          if (window.confirm('Oublier ce souvenir de ' + picker.selectedOptions[0].textContent + ' ?\n\n' + entry.fact)) {
            update('forget_memory', entry);
          }
        }, 'mj-link');
        actions.append(button('Corriger', () => edit(entry, body), 'mj-link'), pin, forget);
        body.append(actions);
        row.append(meta, body);
        list.append(row);
        if (entry.id === focusId) row.focus({preventScroll:more});
      }
      if (hasMore) {
        list.append(button('Voir les souvenirs précédents', () => update('memories', null, {limit:limit + pageSize}), 'mj-button mj-more'));
      }
      if (more) list.scrollTop = offset;
      else if (!focusId) list.scrollTop = 0;
    }

    async function update(action, entry, changes) {
      if (busy || !active(p) || !dialog.open) return;
      const playerId = entry?.playerId || picker.value || initialPlayerId;
      const params = {playerId, limit, ...changes};
      if (entry) Object.assign(params, {memoryId:entry.id, revision:entry.revision});
      const more = params.limit > limit;
      // Garder le focus dans la boîte pendant le remplacement des contrôles.
      close.focus({preventScroll:true});
      busy = picker.disabled = list.inert = true;
      status.className = 'mj-note';
      status.textContent = action === 'memories' ? 'Chargement des souvenirs…' : 'Enregistrement…';
      if (!entry && !more) list.replaceChildren();
      try {
        const data = p.demo ? sampleMemoryRequest(p, action, params) : await request(action, params);
        if (!active(p)) return;
        syncMemorySources(p, data, action === 'forget_memory' ? entry.id : null);
        if (!dialog.open) return;
        status.replaceChildren();
        status.className = '';
        list.inert = false;
        render(data, more ? data.memories[limit]?.id : entry?.id, more);
        limit = params.limit;
      } catch (error) {
        if (!active(p) || !dialog.open) return;
        status.className = 'mj-warning';
        status.textContent = error.message + ' ';
        status.append(button('Recharger les souvenirs', () => {
          if (allowDiscard()) update('memories');
        }, 'mj-link'));
      } finally {
        busy = list.inert = false;
        picker.disabled = Boolean(editing);
        if (document.activeElement === close && !toolbar.hidden) picker.focus({preventScroll:true});
      }
    }

    picker.addEventListener('change', () => { limit = pageSize; update('memories'); });
    dialog.addEventListener('cancel', event => { if (!allowDiscard()) event.preventDefault(); });
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    dialog.addEventListener('keydown', event => event.stopPropagation());
    p.layout.before(dialog);
    dialog.showModal();
    update('memories');
  }

  const sampleChannel = 'le-phare';
  const sampleInstruction = 'Fais réagir le phare à la lanterne d’Iris. Laisse au groupe le choix de traverser.';
  function sampleScene(memories) {
    return {
      id:'essai', channelName:sampleChannel, status:'ready', revision:1, createdAt:new Date().toISOString(),
      instruction:sampleInstruction,
      text:'Entre le deuxième éclat et le troisième, la mèche de la lanterne d’Iris tousse. Sur l’autre rive, le phare répète le signal, le petit raté compris.\n\nSous les pieds de Nils, la corde se tend. De la brume vient un bruit de vaisselle, comme le matin, quand on est encore au lit et que quelqu’un d’autre prépare le café.\n\nLe bac accoste sans passeur. Sur le banc, deux tasses se cognent bord à bord.',
      sources:[
        {kind:'message', label:'Iris', excerpt:'Je lève la lanterne et j’en couvre la flamme trois fois, comme au port.', reason:'Le signal d’Iris donne son rythme aux éclats du phare.'},
        {kind:'message', label:'Nils', excerpt:'Je me penche au bord de la jetée. Est-ce qu’il reste un moyen de traverser ?'},
        ...sampleCharacters.map(c => ({kind:'character', label:c.name,
          excerpt:'Serment ' + c.classe + ' · ' + NPMJProfile.progress(NPMJProfile.build(c)) + ' · ' + c.pv})),
        ...memories.map(m => ({kind:'memory', id:m.id, playerId:m.playerId, excerpt:m.fact,
          label:sampleCharacters.find(c => c.id === m.playerId).name})),
        {kind:'previous', label:'MJ', excerpt:'Depuis le départ du dernier passeur, le phare de l’autre rive est éteint.'}
      ]
    };
  }

  function startSample(p) {
    if (!active(p) || p.writing || !allowChange(p)) return;
    p.sequence++;
    clearTimeout(timer);
    p.demo = true;
    p.sampleMemories = sampleMemories();
    p.draft = sampleScene(p.sampleMemories);
    p.selected = null;
    p.stale = false;
    p.refresh.hidden = true;
    p.config.hidden = true;
    p.trial.hidden = false;
    p.layout.hidden = false;
    p.layout.classList.add('mj-demo');
    feedback(p, '');
    detailView(p);
  }

  function endSample(p) {
    if (!active(p) || !allowChange(p)) return;
    p.demo = false;
    p.sampleMemories = null;
    p.refresh.hidden = false;
    p.config.hidden = false;
    p.trial.hidden = true;
    p.layout.classList.remove('mj-demo');
    p.draft = null;
    p.editor = null;
    p.detail.replaceChildren();
    p.layout.hidden = true;
    feedback(p, '');
    refresh(p);
  }

  function emptyView(p) {
    const incomplete = !p.configuration.discord || !p.configuration.ai;
    const welcome = create('section', null, 'mj-welcome');
    if (!incomplete) {
      welcome.append(create('h2', 'Commencer sur Discord'),
        create('p', 'Lance /mj dans un salon de jeu. Tu recevras un lien privé vers la réponse à relire ici.'));
    }
    const sample = create('div', null, 'mj-sample');
    sample.append(create('span', 'Salon fictif · #' + sampleChannel, 'mj-sample-channel'),
      create('h2', 'La lanterne d’Iris'), create('p', sampleInstruction),
      create('p', 'Tu peux modifier la réponse et simuler l’envoi. Aucun appel à l’IA ou à Discord.', 'mj-sample-note'));
    welcome.append(sample, button('Essayer une scène', () => startSample(p), 'mj-button mj-primary'));
    p.detail.replaceChildren(welcome);
  }

  function renderRows(p, revealSelection = false) {
    const query = p.search.value.trim().toLocaleLowerCase('fr');
    const pending = p.rows.filter(draft => !inHistory(draft)).length;
    p.todo.textContent = 'À traiter (' + pending + ')';
    p.history.textContent = 'Historique';
    p.todo.setAttribute('aria-pressed', String(!p.past));
    p.history.setAttribute('aria-pressed', String(p.past));
    p.search.hidden = p.rows.length < 5 && !query;
    const rows = p.rows.filter(draft => inHistory(draft) === p.past && channel(draft).toLocaleLowerCase('fr').includes(query));
    p.list.replaceChildren();
    if (!rows.length) {
      const message = query ? 'Aucun salon trouvé.' : (p.past ? 'Aucune scène terminée.' : 'Toutes les scènes sont traitées.');
      p.list.append(create('p', message, 'mj-note'));
    }
    for (const draft of rows) {
      const item = button('', () => select(p, draft.id, true), 'mj-item');
      item.disabled = p.writing;
      item.setAttribute('aria-pressed', String(draft.id === p.selected));
      item.append(create('strong', channel(draft)), create('span', statusLabel(draft)), create('small', date(draft.createdAt)));
      p.list.append(item);
    }
    const selected = p.list.querySelector('[aria-pressed="true"]');
    if (revealSelection && selected && p.list.scrollWidth > p.list.clientWidth) {
      p.list.scrollLeft = selected.offsetLeft - p.list.firstElementChild.offsetLeft;
    }
  }

  function sidebar(p) {
    const aside = create('nav', null, 'mj-sidebar');
    aside.setAttribute('aria-label', 'Scènes Discord');
    const filters = create('div', null, 'mj-filters');
    function showGroup(past) {
      if (p.past === past || p.writing || !allowChange(p)) return;
      p.sequence++;
      p.search.value = '';
      p.past = past;
      p.selected = null;
      p.draft = null;
      detailView(p);
      renderRows(p);
      feedback(p, '');
      const first = p.rows.find(row => inHistory(row) === past);
      if (first) select(p, first.id);
      else poll(p);
    }
    p.todo = button('À traiter', () => showGroup(false), 'mj-filter');
    p.history = button('Historique', () => showGroup(true), 'mj-filter');
    filters.append(p.todo, p.history);
    p.search = create('input');
    p.search.type = 'search';
    p.search.placeholder = 'Chercher un salon';
    p.search.setAttribute('aria-label', p.search.placeholder);
    p.search.addEventListener('input', () => renderRows(p));
    p.list = create('div', null, 'mj-list');
    aside.append(filters, p.search, p.list);
    return aside;
  }

  function reviewDialog(p, action) {
    if (p.writing || p.stale || !active(p)) return;
    const publish = action === 'publish';
    const dialog = create('dialog', null, 'mj-confirm');
    dialog.setAttribute('aria-labelledby', 'mj-confirm-title');
    const title = publish ? (p.demo ? 'Simuler l’envoi dans ' : 'Envoyer dans ') : 'Archiver la scène de ';
    const heading = create('h2', title + channel(p.draft) + ' ?');
    heading.id = 'mj-confirm-title';
    const text = p.editor ? p.editor.value : p.draft.text;
    const note = publish ? (p.demo ? 'Cette simulation reste sur ton écran.' : 'Seul ce texte sera publié par le bot.') :
      'Le texte et ses sources resteront dans l’historique du panel.';
    dialog.append(heading, create('p', note, 'mj-note'));
    if (text) dialog.append(create('p', text, 'mj-prose mj-preview'));
    const actions = create('div', null, 'mj-actions');
    const cancel = button('Retour', () => dialog.close());
    cancel.autofocus = true;
    const label = publish ? (p.demo ? 'Simuler l’envoi' : 'Valider et envoyer sur Discord') : 'Confirmer l’archivage';
    const confirm = button(label, () => {
      dialog.close();
      if (active(p) && p.detail.contains(dialog)) change(p, action);
    }, 'mj-button mj-primary');
    actions.append(cancel, confirm);
    dialog.append(actions);
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    dialog.addEventListener('keydown', event => event.stopPropagation());
    p.detail.append(dialog);
    dialog.showModal();
  }

  function rewriteTools(p, controls) {
    const box = create('details', null, 'mj-rewrite');
    const summary = create('summary', 'Proposer une variante avec l’IA');
    const direction = create('textarea');
    direction.rows = 2;
    direction.maxLength = 500;
    direction.placeholder = 'Ex. Raccourcis la description et garde le passeur hors de vue.';
    direction.setAttribute('aria-label', 'Consigne de réécriture');
    const result = create('div', null, 'mj-variant');
    const generate = button('Générer une variante', async () => {
      if (!direction.value.trim() || !active(p) || p.writing || p.stale) return;
      const original = p.editor.value;
      const draft = p.draft;
      p.writing = true;
      direction.disabled = true;
      p.editor.readOnly = true;
      p.refresh.disabled = true;
      controls();
      result.replaceChildren(create('p', 'Réécriture en cours…', 'mj-note'));
      try {
        const {text} = await request('rewrite', {
          id:draft.id, revision:draft.revision, text:original, direction:direction.value.trim()
        });
        if (!active(p)) return;
        const apply = button('Utiliser cette version', () => {
          p.editor.value = text;
          p.editor.dispatchEvent(new Event('input'));
          p.editor.focus();
          result.replaceChildren();
          box.open = false;
        });
        result.replaceChildren(create('h3', 'Variante proposée'), create('p', text, 'mj-prose'), apply,
          button('Garder mon texte', () => { result.replaceChildren(); box.open = false; }));
      } catch (error) {
        if (active(p)) {
          result.replaceChildren(create('p', error.message, 'mj-warning'));
          if (error.status === 409) conflict(p);
        }
      } finally {
        if (active(p)) {
          p.writing = false;
          p.refresh.disabled = false;
          p.editor.readOnly = false;
          direction.disabled = false;
          controls();
        }
      }
    });
    function update() {
      generate.disabled = p.writing || p.stale || !direction.value.trim() || !p.editor.value.trim() || p.editor.value.length > 2000;
    }
    direction.addEventListener('input', update);
    p.editor.addEventListener('input', () => { result.replaceChildren(); update(); });
    result.setAttribute('role', 'status');
    box.append(summary, direction, generate, result);
    p.updateVariant = update;
    return box;
  }

  function editorView(p, main) {
    const label = create('label', 'Réponse du MJ');
    label.htmlFor = 'mj-response';
    const editor = create('textarea');
    editor.id = 'mj-response';
    editor.rows = 9;
    editor.value = p.draft.text || '';
    p.editor = editor;
    const count = create('small', null, 'mj-count');
    count.id = 'mj-length';
    editor.setAttribute('aria-describedby', count.id);
    const top = create('div', null, 'mj-editor-heading');
    top.append(label, count);
    const actions = create('div', null, 'mj-actions');
    const save = button('Enregistrer le brouillon', () => change(p, 'save'));
    const publish = button(p.demo ? 'Aperçu de l’essai' : 'Vérifier l’envoi', () => reviewDialog(p, 'publish'), 'mj-button mj-primary');
    const state = create('span', null, 'mj-note');
    const footer = create('div', null, 'mj-footer');
    const archive = button('Archiver', () => reviewDialog(p, 'archive'), 'mj-link');
    function updateControls() {
      const remaining = 2000 - editor.value.length;
      count.textContent = remaining < 0 ? Math.abs(remaining) + ' caractères en trop' : editor.value.length + ' / 2 000';
      count.classList.toggle('mj-warning', remaining < 0);
      const invalid = !editor.value.trim() || remaining < 0;
      save.disabled = invalid || !dirty(p) || p.writing || p.stale;
      publish.disabled = invalid || p.writing || p.stale || (!p.demo && !p.configuration.discord);
      archive.disabled = p.writing || p.stale || (dirty(p) && invalid);
      state.textContent = dirty(p) ? 'Modifications non enregistrées' : '';
      p.updateVariant?.();
    }
    p.controls = updateControls;
    editor.addEventListener('input', updateControls);
    editor.addEventListener('keydown', event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (!save.disabled) save.click();
      }
    });
    actions.append(save, publish);
    footer.append(state);
    if (!p.demo) footer.append(archive);
    main.append(top, editor, actions, footer);
    if (p.configuration.ai && !p.demo) main.append(rewriteTools(p, updateControls));
    updateControls();
  }

  function detailView(p) {
    const {detail, draft} = p;
    detail.replaceChildren();
    p.editor = p.controls = p.updateVariant = null;
    if (!draft) return;
    const main = create('section', null, 'mj-main');
    const heading = create('div', null, 'mj-scene-title');
    const name = create('h2', channel(draft));
    name.tabIndex = -1;
    heading.append(name, create('span', statusLabel(draft), 'mj-state'));
    main.append(heading);
    const meta = create('div', null, 'mj-meta');
    meta.append(create('time', date(draft.createdAt)));
    const jump = discordLink(draft, draft.messageId, draft.messageId ? 'Voir la réponse sur Discord' : 'Ouvrir le salon Discord');
    if (jump) meta.append(jump);
    main.append(meta);
    if (draft.instruction) {
      const instruction = create('div', null, 'mj-instruction');
      instruction.append(create('h3', 'Consigne de l’admin'), create('p', draft.instruction, 'mj-prose'));
      main.append(instruction);
    }
    if (draft.error) main.append(create('p', draft.error, 'mj-warning'));
    if (!draft.error && hints[draft.status]) main.append(create('p', hints[draft.status], 'mj-prose'));
    if (draft.outdated) main.append(create('p', 'Une autre réponse a été envoyée ou reste à vérifier dans ce salon. Consulte Discord avant de relancer /mj.', 'mj-warning'));
    if (draft.status === 'ready' && !draft.outdated) {
      editorView(p, main);
    } else {
      if (draft.text) main.append(create('h3', 'Réponse du MJ'), create('p', draft.text, 'mj-prose mj-preview'));
      if (draft.status === 'failed' && !draft.outdated) {
        const retry = button('Relancer la préparation', () => change(p, 'retry'));
        retry.disabled = !p.configuration.ai || !p.configuration.discord;
        main.append(retry);
      }
      if (draft.status === 'failed' || draft.outdated) main.append(button('Archiver', () => reviewDialog(p, 'archive'), 'mj-link'));
    }
    detail.append(main);
    showSources(p, draft);
  }

  function conflict(p) {
    p.stale = true;
    p.controls?.();
    const reload = button('Recharger le brouillon', () => select(p, p.draft.id));
    p.detail.querySelector('.mj-main').append(reload);
  }

  async function select(p, id, focus = false) {
    if (!active(p) || p.writing || !allowChange(p)) return;
    const sequence = ++p.sequence;
    p.selected = id;
    p.stale = false;
    p.draft = null;
    clearTimeout(timer);
    detailView(p);
    renderRows(p);
    feedback(p, 'Chargement du brouillon…');
    try {
      const {draft} = await request('get', {id});
      if (!active(p) || p.sequence !== sequence) return;
      p.draft = draft;
      p.past = inHistory(draft);
      detailView(p);
      renderRows(p, true);
      feedback(p, '');
      if (focus) p.detail.querySelector('h2').focus();
    } catch (error) {
      if (active(p) && p.sequence === sequence) feedback(p, error.message, true);
    } finally {
      if (active(p) && p.sequence === sequence) poll(p);
    }
  }

  function poll(p) {
    clearTimeout(timer);
    if (!active(p) || p.demo || document.hidden || !p.layout.closest('.tab-content').classList.contains('active')) return;
    const pending = p.rows.some(row => ['queued','generating','sending'].includes(row.status));
    if (!pending && !p.configuration.discord) return;
    timer = setTimeout(() => refresh(p, true), pending ? 5000 : 30000);
  }

  async function refresh(p, quiet = false) {
    if (!active(p) || p.demo || p.writing || p.loading) return;
    if (quiet && (document.hidden || !p.layout.closest('.tab-content').classList.contains('active'))) return;
    const sequence = p.sequence;
    p.loading = true;
    p.refresh.disabled = true;
    try {
      const {drafts, configuration} = await request('list');
      if (!active(p) || p.sequence !== sequence) return;
      const unchanged = drafts.length === p.rows.length && drafts.every((row, i) =>
        p.rows[i].id === row.id && p.rows[i].revision === row.revision && p.rows[i].outdated === row.outdated
      );
      if (!p.rows.length && !p.selected && drafts.length) p.past = drafts.every(inHistory);
      p.rows = drafts;
      p.configuration = configuration;
      configurationView(p);
      p.layout.hidden = false;
      p.layout.classList.toggle('mj-first', !drafts.length && !p.selected);
      if (!quiet || !unchanged) renderRows(p);
      const target = p.selected || drafts.find(row => inHistory(row) === p.past)?.id;
      if (!target) {
        if (!drafts.length) emptyView(p);
        else p.detail.replaceChildren();
        feedback(p, '');
        return;
      }
      const current = drafts.find(row => row.id === target);
      if (p.draft && current && (current.revision !== p.draft.revision || Boolean(current.outdated) !== Boolean(p.draft.outdated))) {
        if (dirty(p) || p.detail.querySelector('details.mj-rewrite[open],dialog[open]')) {
          p.detail.querySelector('dialog[open]')?.close();
          if (!p.stale) conflict(p);
          feedback(p, 'Ce brouillon a changé. Copie tes modifications avant de recharger.', true);
          return;
        }
      } else if (p.draft && (quiet || dirty(p) || p.detail.querySelector('details.mj-rewrite[open],dialog[open]'))) {
        return;
      }
      await select(p, target);
    } catch (error) {
      if (active(p) && p.sequence === sequence) feedback(p, error.message, true);
    } finally {
      if (active(p)) {
        p.loading = false;
        p.refresh.disabled = p.writing;
        poll(p);
      }
    }
  }

  async function change(p, action) {
    if (!active(p) || p.writing || p.stale || !p.draft) return;
    const draft = p.draft;
    const params = {id:draft.id, revision:draft.revision};
    if (p.editor) {
      params.text = p.editor.value;
      if (!params.text.trim() || params.text.length > 2000) return;
    }
    p.sequence++;
    p.writing = true;
    p.refresh.disabled = true;
    p.detail.querySelectorAll('button,textarea').forEach(el => { el.disabled = true; });
    renderRows(p);
    feedback(p, action === 'publish' ? 'Envoi en cours…' : 'Enregistrement…');
    try {
      if (p.demo) {
        p.draft = {...draft, text:params.text, status:action === 'publish' ? 'sent' : 'ready'};
        if (action === 'publish') rememberSample(p);
      } else {
        const {draft:updated} = await request(action, params);
        if (!active(p)) return;
        p.draft = updated;
        p.rows = p.rows.map(row => row.id === updated.id ? updated : row);
        p.past = inHistory(updated);
      }
      const sent = p.draft.status === 'sent';
      let message = '';
      if (action === 'save') message = p.demo ? 'Texte conservé pour cet essai.' : 'Brouillon enregistré.';
      if (action === 'archive') message = 'Scène archivée dans l’historique.';
      if (sent) message = p.demo ? 'Simulation terminée. Le texte est resté dans le panel.' : 'Réponse envoyée dans ' + channel(p.draft) + '.';
      feedback(p, message);
      p.writing = false;
      detailView(p);
    } catch (error) {
      if (!active(p)) return;
      p.writing = false;
      p.detail.querySelectorAll('button,textarea').forEach(el => { el.disabled = false; });
      if (error.status === 409 || action !== 'save') conflict(p);
      p.controls?.();
      feedback(p, error.message, true);
    } finally {
      if (active(p)) {
        p.refresh.disabled = false;
        renderRows(p);
        poll(p);
      }
    }
  }

  function configurationView(p) {
    const {ai, discord, missing = [], models} = p.configuration;
    const incomplete = !ai || !discord;
    const admin = roleKey(CU) === 'admin';
    const key = JSON.stringify([admin, ai, discord, missing, models]);
    if (p.configKey === key) return;
    p.configKey = key;
    p.config.replaceChildren();
    if (!admin) {
      if (incomplete) p.config.append(create('p', 'Un administrateur doit terminer la connexion du panel pour préparer les scènes Discord.', 'mj-note'));
      return;
    }
    const setup = create('details', null, 'mj-setup');
    setup.append(create('summary', incomplete ? 'Terminer la configuration' : 'Réglages Discord et IA'));
    if (models) {
      const roles = create('ul');
      roles.append(create('li', models.analysis + ' · Analyse et mémoire des personnages'),
        create('li', models.narration + ' · Narration et variantes du Veilleur'));
      setup.append(roles);
    }
    if (missing.length) {
      setup.append(create('p', 'Variables de production à renseigner ou corriger dans Netlify'));
      const keys = create('ul');
      for (const name of missing) keys.append(create('li', name));
      setup.append(keys, link('Ouvrir les variables Netlify', 'https://app.netlify.com/projects/nuages-polaires/configuration/env'));
    }
    const endpoint = create('code', location.origin + '/.netlify/functions/discord-mj');
    setup.append(create('p', 'Adresse à indiquer dans « Interactions Endpoint URL » sur Discord'), endpoint);
    const actions = create('div', null, 'mj-actions');
    const register = button('Enregistrer /mj sur Discord', async () => {
      if (!active(p) || p.registering) return;
      p.registering = true;
      register.disabled = true;
      try {
        await request('register');
        if (active(p)) feedback(p, 'La commande /mj est enregistrée sur le serveur Discord.');
      } catch (error) {
        if (active(p)) feedback(p, error.message, true);
      } finally {
        p.registering = false;
        register.disabled = false;
      }
    });
    register.disabled = !discord;
    actions.append(link('Guide de configuration', 'https://github.com/AshaiiTV/NuagesPolaires/blob/main/docs/panel-mj.md'), register);
    setup.append(actions);
    p.config.append(setup);
  }

  window.npResetMjPanel = function () {
    clearTimeout(timer);
    panel = null;
    document.getElementById('p-mj-panel')?.replaceChildren();
  };

  window.renderMjPanel = function () {
    if (!window.CU || !['admin','mj'].includes(roleKey(CU))) return;
    if (panel) {
      refresh(panel);
      return;
    }
    const root = document.getElementById('p-mj-panel');
    const requested = new URLSearchParams(location.search).get('brouillon');
    const selected = /^\d{17,20}$/.test(requested) ? requested : null;
    const p = panel = {rows:[], selected, configuration:{}, sequence:0, past:false};
    const heading = create('header', null, 'mj-header');
    p.refresh = button('Actualiser', () => refresh(p));
    heading.append(create('h1', 'Panel MJ'), p.refresh, button('Mémoire des personnages', () => memoryDialog(p), 'mj-button mj-open-memory'));
    p.config = create('div', null, 'mj-config');
    p.trial = create('div', null, 'mj-trial');
    p.trial.append(create('strong', 'Scène d’essai'), create('span', 'Simulation locale, sans publication sur Discord.'), button('Quitter l’essai', () => endSample(p), 'mj-link'));
    p.trial.hidden = true;
    p.status = create('p', 'Chargement des brouillons…', 'mj-status');
    p.status.setAttribute('role','status');
    p.layout = create('div', null, 'mj-layout');
    p.layout.hidden = true;
    p.detail = create('section', null, 'mj-detail');
    p.layout.append(sidebar(p), p.detail);
    root.replaceChildren(heading, p.config, p.trial, p.status, p.layout);
    refresh(p);
  };

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && panel) poll(panel);
  });
  window.addEventListener('beforeunload', event => {
    if (!panel || panel.demo || !dirty(panel)) return;
    event.preventDefault();
    event.returnValue = true;
  });
})();
