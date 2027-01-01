/* Les scènes et les modifications locales restent en mémoire jusqu’à la déconnexion. */
(function () {
  'use strict';

  const statuses = {
    queued: 'En attente', generating: 'En préparation', ready: 'À relire',
    waiting: 'En suspens', failed: 'À relancer', sending: 'Envoi en cours', sent: 'Envoyé',
    uncertain: 'Envoi à vérifier', archived: 'Archivé'
  };
  const hints = {
    queued: 'Demande reçue. Le brouillon apparaîtra ici dès qu’il sera prêt.',
    generating: 'Le Veilleur relit la scène et prépare le prochain passage.',
    sending: 'NP prépare les souvenirs et transmet le passage à Discord.',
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

  // Les sous-pages conservent le suivi ou le registre en mémoire. Seul le
  // nom de la rubrique entre dans l’URL, jamais une fiche, un lieu ou un texte.
  const pages = window.NPMjPages = (() => {
    const stack = [];
    const current = () => stack.at(-1);
    let leaving = false, replay = false, afterReturn;
    function enter(page, section, {allow, dirty, escape, dispose}) {
      const parent = document.querySelector('#app-root > :is(#panel-mj,#joueurs).active');
      if (!parent || !panel || !active(panel)) return;
      const previous = current();
      const depth = (history.state?.npDepth || 0) + (replay ? 0 : 1);
      const entry = {parent:parent.id, page, section, allow, dirty, escape, dispose, depth,
        trigger:document.activeElement, title:document.title, y:window.scrollY};
      if (!replay) {
        history.pushState({tab:parent.id, npDepth:depth, npMjPage:section}, '', '#'+parent.id+'/'+section);
      }
      if (previous) previous.page.hidden = true;
      stack.push(entry);
      panel.root.append(page);
      const heading = page.querySelector('h1');
      document.title = heading.textContent + ' — Nuages Polaires';
      window.scrollTo({top:0,behavior:'instant'});
      heading.tabIndex = -1;
      heading.focus({preventScroll:true});
    }
    function back(callback) {
      if (!current() || leaving) return;
      leaving = true;
      afterReturn = callback;
      history.back();
    }
    function remove(restore) {
      const entry = stack.pop();
      entry.dispose?.();
      entry.page.remove();
      if (current()) current().page.hidden = false;
      if (restore) {
        document.title = entry.title;
        // Le fragment de l’onglet peut encore déplacer le focus après popstate.
        const owner = panel, parentView = current();
        requestAnimationFrame(() => {
          if (!active(owner) || current() !== parentView ||
              !document.getElementById(entry.parent)?.classList.contains('active')) return;
          entry.trigger?.focus({preventScroll:true});
          window.scrollTo({top:entry.y,behavior:'instant'});
          entry.page.dispatchEvent(new Event('mj-return'));
        });
      }
    }
    function reset(toParent = false) {
      const count = stack.length;
      while (current()) remove(toParent);
      if (count && toParent) history.go(-count);
      leaving = false;
      afterReturn = null;
    }
    function navigation(event) {
      const next = event.state || {};
      const destination = next.npMjPage;
      const depth = next.npDepth || 0;
      const view = current();
      const callback = afterReturn;
      leaving = false;
      afterReturn = null;
      if (view && (!panel || !active(panel))) { reset(); return false; }
      if (view && depth === view.depth && destination === view.section) return true;
      if (view && depth < view.depth) {
        // Le navigateur a déjà changé d’entrée. Annuler ce mouvement si le MJ
        // garde son texte ou si un enregistrement est encore en cours.
        if (stack.some(item => item.depth > depth && !item.allow())) {
          history.go(view.depth - depth);
          return true;
        }
        while (current() && current().depth > depth) remove(true);
        if (callback) callback();
        if (current() || location.hash === '#'+view.parent || callback) return true;
      }
      // Suivant ne rouvre une rubrique que pour une session encore autorisée.
      if (!destination || !panel || !active(panel) ||
          !['joueurs','panel-mj'].includes(next.tab) || !document.getElementById(next.tab)?.classList.contains('active')) return false;
      replay = true;
      try {
        if (destination === 'dossiers') {
          if (next.tab === 'joueurs') window.npOpenPlayerDossier(panel.lastDossierId);
          else panel.dossiers.click();
        } else if (destination === 'memoire') openMemories(panel, document.getElementById('mj-dossier-player')?.value);
        else if (next.tab === 'panel-mj' && destination === 'monde') openWorld(panel);
        else if (next.tab === 'panel-mj' && destination === 'pnj') openNpcs(panel);
      } finally { replay = false; }
      return current()?.section === destination;
    }
    document.addEventListener('keydown', event => {
      const view = current();
      if (!view || event.defaultPrevented || event.isComposing || event.key !== 'Escape' ||
          document.querySelector('dialog[open],.moverlay.open')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!view.escape?.()) back();
    });
    window.addEventListener('beforeunload', event => {
      if (!stack.some(item => item.dirty())) return;
      event.preventDefault();
      event.returnValue = true;
    });
    return {enter, back, navigation, reset, get active(){ return !!current(); }};
  })();

  function channel(draft) {
    return draft.channelName ? '#' + draft.channelName : 'Salon ' + draft.channelId;
  }

  const groupNames = new Intl.ListFormat('fr');

  function appendGroup(parent, draft, describe) {
    const roster = draft.group?.length ? draft.group : draft.automatic?.participants;
    if (!Array.isArray(roster)) return;
    const names = roster.filter(name => typeof name === 'string' && name.trim());
    if (!names.length) return;
    const group = create('span', null, 'mj-group');
    if (describe) {
      group.id = describe === parent ? 'mj-confirm-group' : 'mj-scene-group';
      group.append(create('span', draft.group?.length ? 'Groupe ' : 'En scène ', 'mj-group-label'));
      describe.setAttribute('aria-describedby', group.id);
    }
    group.append(create('bdi', groupNames.format(names)));
    parent.append(group);
  }

  function date(value) {
    const instant = new Date(value);
    return Number.isNaN(instant.getTime()) ? '' : instant.toLocaleString('fr-FR', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
  }

  function statusLabel(draft) {
    if (draft.id === 'essai' && draft.status === 'sent') return 'Envoi simulé';
    if (draft.world?.npcStale && draft.outdated) return 'PNJ modifié';
    if (draft.world?.stale && draft.outdated) return 'Lieu modifié';
    if (draft.outdated) return 'Scène dépassée';
    return statuses[draft.status] || draft.status;
  }

  function inHistory(draft) {
    return draft.status === 'sent' || draft.status === 'archived';
  }

  // The filters cover the whole review queue, including manual requests
  // and Serment announcements. The watch counts only concern RP channels.
  const stages = {
    review:'À relire', issue:'À vérifier', work:'En cours', wait:'En suspens'
  };
  function stage(draft) {
    if (inHistory(draft)) return 'past';
    if (draft.outdated || ['uncertain','failed'].includes(draft.status)) return 'issue';
    if (draft.status === 'ready') return 'review';
    return draft.status === 'waiting' ? 'wait' : 'work';
  }

  // Les envois incertains passent en premier. Le tri stable garde l'ordre
  // chronologique de l'API dans chaque catégorie.
  function priority(row) {
    if (inHistory(row)) return 6;
    if (row.outdated) return 5;
    return {uncertain:0,ready:1,failed:2,waiting:4}[row.status] ?? 3;
  }

  function amount(n, one, several = one + 's') {
    return n + ' ' + (n === 1 ? one : several);
  }

  function watchView(p) {
    const bar = create('div', null, 'mj-watch');
    const info = create('details');
    const summary = create('summary');
    const eye = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    eye.setAttribute('viewBox','0 0 32 32');
    eye.setAttribute('aria-hidden','true');
    eye.innerHTML = '<path d="M2 17Q16 1 30 17Q16 33 2 17ZM16 2V6M7 5L9 8M25 5L23 8"/><circle cx="16" cy="17" r="4.3"/>';
    p.watchTitle = create('strong');
    p.watchNote = create('small');
    summary.append(eye, p.watchTitle, p.watchNote);
    p.watchInfo = create('div', null, 'mj-watch-info');
    const actions = create('div', null, 'mj-actions');
    if (roleKey(CU) === 'admin') {
      p.autonomy = button('Activer le MJ autonome', () => toggleAutonomy(p));
      actions.append(p.autonomy);
    }
    p.openDossiers = button('Ouvrir les dossiers', () => p.dossiers.click(), 'mj-link');
    actions.append(p.openDossiers);
    info.append(summary, p.watchInfo, actions);
    p.stageFilters = create('div', null, 'mj-stage-filters');
    p.stageFilters.setAttribute('role','group');
    p.stageFilters.setAttribute('aria-label','Filtrer les scènes à traiter');
    for (const [key,label] of Object.entries(stages)) {
      const filter = button('', () => {
        if (p.monitor || p.writing) return;
        const next = p.stage === key ? null : key;
        p.stage = next;
        p.search.value = '';
        p.past = false;
        renderRows(p, true);
        // Filtering the list must never discard a local edit.
        if (!dirty(p) && !p.detail.querySelector('details.mj-rewrite[open]') &&
            !p.list.querySelector('[aria-pressed=true]')) {
          const first = p.list.querySelector('button');
          if (first) select(p, first.dataset.id);
        }
      }, 'mj-stage');
      filter.dataset.stage = key;
      filter.append(create('b'), create('span',label));
      p.stageFilters.append(filter);
    }
    bar.append(info, p.stageFilters);
    return bar;
  }

  async function toggleAutonomy(p) {
    if (!active(p) || roleKey(CU) !== 'admin' || p.demo || p.writing || p.autonomyBusy || !p.configuration.tracking) return;
    const enabled = p.configuration.tracking.autonomous !== true;
    if (!window.confirm(enabled
      ? 'Activer le MJ autonome pour les nouvelles scènes des salons suivis ?\n\nNP arbitrera les gestes déclarés sur Discord et appliquera leurs effets sur les fiches sans relecture. Les anciens brouillons resteront privés.'
      : 'Suspendre les réponses de NP et repasser en mode manuel ?\n\nNP continuera à lire les salons suivis et à relever les blessures. Les prochains arbitrages attendront une validation manuelle. Tu pourras réactiver NP ici.')) return;
    p.autonomyBusy = p.autonomy.disabled = true;
    try {
      const result = await request('autonomy', {enabled});
      if (!active(p)) return;
      if (result.enabled !== enabled) throw new Error('Mode du MJ non confirmé. Actualise le panel pour le vérifier.');
      // Une lecture lancée avant cette réponse peut encore contenir l’ancien mode.
      p.autonomyRevision = (p.autonomyRevision || 0) + 1;
      if (p.configuration.tracking) p.configuration.tracking.autonomous = enabled;
      setMonitor(p, enabled);
      renderRows(p);
      await refresh(p, true);
    } catch (error) {
      if (active(p)) feedback(p, error.message, true);
    } finally {
      p.autonomyBusy = false;
      p.autonomy.disabled = Boolean(p.writing);
    }
  }

  function renderWatch(p, pending) {
    const t = p.configuration.tracking;
    const hasAuto = p.rows.some(row => row.automatic);
    p.watch.hidden = Boolean(p.demo || !t && !hasAuto);
    if (p.watch.hidden) return;
    const autonomous = t?.autonomous === true;
    if (p.autonomy) {
      p.autonomy.hidden = !t || roleKey(CU) !== 'admin';
      p.autonomy.disabled = Boolean(p.autonomyBusy || p.writing);
      p.autonomy.textContent = autonomous ? 'Suspendre les réponses de NP' : 'Activer le MJ autonome';
    }
    const key = JSON.stringify(t || {});
    if (key !== p.watchKey) {
      p.watchKey = key;
      const issue = t && (!t.enabled || t.errors);
      p.watch.classList.toggle('mj-watch-issue', Boolean(issue));
      p.watchTitle.textContent = !t ? 'Veille des scènes' : !t.enabled ? 'Veille en pause' :
        t.errors ? 'Lecture à vérifier' : 'Veille des scènes';
      p.watchNote.textContent = !t ? 'Détection automatique' :
        !t.watched ? 'Aucun salon suivi' : !t.linked ? 'Aucun personnage lié' :
        t.errors ? amount(t.errors,'salon en erreur','salons en erreur') :
        amount(t.watched,'salon suivi','salons suivis') + (t.pending ? ' · ' + t.pending + ' à analyser' : '');
      if (autonomous) p.watchNote.textContent += ' · MJ autonome';
      p.watchInfo.replaceChildren();
      if (t) {
        p.watchInfo.append(create('p', amount(t.watched,'salon suivi','salons suivis') + ' · ' +
          amount(t.linked,'personnage lié','personnages liés') + ' · ' +
          (t.lastSync ? 'Dernière lecture le ' + date(t.lastSync) : 'Aucune lecture enregistrée')));
        if (t.pending) p.watchInfo.append(create('p', amount(t.pending,'salon en attente d’analyse','salons en attente d’analyse') + '.'));
        if (issue) p.watchInfo.append(create('p', t.errors ? 'Vérifie les accès du bot dans le suivi Discord.' :
          !t.linked || !t.watched ? 'Un administrateur doit lier les personnages et choisir les salons dans le suivi Discord des dossiers.' :
          'Vérifie la connexion à Discord et à l’IA avec un administrateur.', 'mj-warning'));
      }
      if (autonomous) {
        p.watchInfo.append(create('p', 'MJ autonome activé. NP arbitre les gestes déclarés sur Discord et actualise les fiches.'));
      } else {
        p.watchInfo.append(create('p', 'Après 8 secondes de calme, NP examine le RP à la lecture suivante.'),
          create('p', 'Validation manuelle en campagne. La lecture des salons et le suivi des blessures continuent.'));
      }
    }
    const counts = {review:0,issue:0,work:0,wait:0};
    for (const row of pending) counts[stage(row)]++;
    if (!counts[p.stage]) p.stage = null;
    p.stageFilters.hidden = autonomous || !pending.length;
    for (const filter of p.stageFilters.children) {
      const type = filter.dataset.stage;
      filter.hidden = !counts[type];
      filter.disabled = Boolean(p.writing);
      filter.setAttribute('aria-pressed', String(p.stage === type));
      filter.firstChild.textContent = counts[type];
    }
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

  function appendExcerpt(parent, source) {
    parent.append(create('p', source.excerpt));
    if (source.reason) parent.append(create('p', source.reason, 'mj-source-note'));
  }

  function appendMessages(list, draft, entries) {
    const byId = new Map();
    const turns = [];
    for (const source of entries) {
      const part = {source, node:create('div', null, 'mj-message')};
      if (source.id) byId.set(source.id, part);
      const last = turns.at(-1);
      const previous = last?.at(-1).source;
      // Seuls les fragments consécutifs explicitement associés partagent un auteur à l’écran.
      if (Number.isInteger(source.turn) && source.turn > 0 && previous?.turn === source.turn &&
          previous.label === source.label && previous.playerId === source.playerId) {
        last.push(part);
      } else turns.push([part]);
    }
    for (const parts of turns) {
      const item = create('li');
      const author = create('strong', parts[0].source.label);
      item.append(author);
      if (parts.length > 1) {
        item.className = 'mj-fragments';
        author.append(create('span', ' · ' + parts.length + ' messages', 'mj-note'));
      }
      for (const [index, {source, node}] of parts.entries()) {
        const reply = byId.get(source.replyTo);
        if (reply && reply.source !== source) {
          reply.node.tabIndex = -1;
          const back = button('En réponse à ' + reply.source.label, () => reply.node.focus(), 'mj-link mj-reply');
          back.title = 'Revoir le message dans le contexte';
          node.append(back);
        }
        const jump = discordLink(draft, source.id, source.label);
        if (jump) {
          jump.title = 'Ouvrir le message sur Discord';
          if (parts.length === 1) author.replaceChildren(jump);
          else {
            jump.className = 'mj-fragment-link';
            jump.textContent = '↗';
            jump.setAttribute('aria-label', source.label + ', message ' + (index + 1) + ' sur ' + parts.length + ' · ' + jump.title);
            node.append(jump);
          }
        }
        appendExcerpt(node, source);
        item.append(node);
      }
      list.append(item);
    }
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
      if (kind === 'message') appendMessages(list, draft, entries);
      else for (const source of entries) {
        const item = create('li');
        const author = create('strong');
        if (kind === 'memory' && source.playerId) {
          const dossier = String(source.id).startsWith('dossier-');
          const open = button(source.label, () => dossier ? openDossier(p, source.playerId) : openMemories(p, source.playerId), 'mj-link');
          open.setAttribute('aria-label', (dossier ? 'Voir le dossier du personnage ' : 'Voir la mémoire du personnage ') + source.label);
          author.append(open);
          if (dossier) author.append(' · Dossier');
        } else author.append(source.label);
        if (kind !== 'previous') item.append(author);
        appendExcerpt(item, source);
        list.append(item);
      }
      section.append(list);
      context.append(section);
    }
    if (!draft.automatic && !sources.some(source => source.kind === 'character')) {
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

  function openDossier(p, playerId, initialResonance = false, initialSettings = false) {
    if (!active(p) || p.demo) return;
    p.lastDossierId = playerId;
    return window.npOpenMjDossiers({
      create, button, request, channel, date, discordLink, playerId, initialResonance, initialSettings,
      autonomous:p.monitor === true,
      openRecognition(id) {
        if (p.monitor) return;
        if (!p.layout.closest('.tab-content').classList.contains('active')) {
          if (p.draft?.id !== id) {
            if (p.writing || !allowChange(p)) return;
            p.draft = null;
            p.selected = id;
            p.sequence++;
          }
          switchTab('panel-mj');
          return;
        }
        if (p.draft?.id === id && !p.stale) {
          p.detail.querySelector('h2')?.focus();
          return;
        }
        select(p, id, true);
      },
      layout:p.layout, active:() => active(p), memories:p.monitor ? undefined : id => openMemories(p, id),
      // Une source RP oubliée peut aussi avoir plusieurs observations. Relire
      // les références du serveur sans remplacer le texte en cours de rédaction.
      async onChange() {
        const draft = p.draft;
        const fromDossier = s => s.kind === 'memory' && String(s.id).startsWith('dossier-');
        if (p.monitor || !draft?.sources?.some(fromDossier)) return;
        // L’arrêt d’un salon peut invalider les sources de plusieurs personnages.
        // En cas de coupure, masquer les anciens extraits en attendant une relecture.
        let current;
        try {
          const result = await request('get', {id:draft.id});
          current = new Map(result.draft.sources.filter(fromDossier).map(s => [s.id, s]));
        } finally {
          if (active(p) && p.draft === draft) {
            draft.sources = draft.sources.flatMap(s => {
              if (!fromDossier(s)) return [s];
              const updated = current?.get(s.id);
              return updated?.playerId === s.playerId ? [updated] : [];
            });
            showSources(p, draft);
          }
        }
      }
    });
  }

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

  function openMemories(p, initialPlayerId) {
    if (!active(p) || p.monitor) return;
    const page = create('section', null, 'mj-page mj-memories');
    const heading = create('div', null, 'mj-scene-title');
    const title = create('h1', 'Mémoire des personnages');
    title.id = 'mj-memory-title';
    page.setAttribute('aria-labelledby', title.id);
    const returnButton = button('Retour', () => pages.back(), 'mj-return');
    heading.append(title, returnButton);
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
    page.append(heading, create('p', description, 'mj-note'), toolbar, status, list);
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
      if (busy || !active(p) || !page.isConnected) return;
      const playerId = entry?.playerId || picker.value || initialPlayerId;
      const params = {playerId, limit, ...changes};
      if (entry) Object.assign(params, {memoryId:entry.id, revision:entry.revision});
      const more = params.limit > limit;
      // Garder le focus dans la page pendant le remplacement des contrôles.
      returnButton.focus({preventScroll:true});
      busy = picker.disabled = list.inert = true;
      status.className = 'mj-note';
      status.textContent = action === 'memories' ? 'Chargement des souvenirs…' : 'Enregistrement…';
      if (!entry && !more) list.replaceChildren();
      try {
        const data = p.demo ? sampleMemoryRequest(p, action, params) : await request(action, params);
        if (!active(p)) return;
        syncMemorySources(p, data, action === 'forget_memory' ? entry.id : null);
        if (!page.isConnected) return;
        status.replaceChildren();
        status.className = '';
        list.inert = false;
        render(data, more ? data.memories[limit]?.id : entry?.id, more);
        limit = params.limit;
      } catch (error) {
        if (!active(p) || !page.isConnected) return;
        status.className = 'mj-warning';
        status.textContent = error.message + ' ';
        status.append(button('Recharger les souvenirs', () => {
          if (allowDiscard()) update('memories');
        }, 'mj-link'));
      } finally {
        busy = list.inert = false;
        picker.disabled = Boolean(editing);
        if (document.activeElement === returnButton && !toolbar.hidden) picker.focus({preventScroll:true});
      }
    }

    picker.addEventListener('change', () => { limit = pageSize; update('memories'); });
    pages.enter(page,'memoire',{
      allow:() => !busy && allowDiscard(),
      dirty:() => !!editing && editing.value.trim() !== editing.defaultValue
    });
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
    if (!active(p) || p.monitor || p.writing || !allowChange(p)) return;
    p.sequence++;
    clearTimeout(timer);
    p.demo = true;
    p.watch.hidden = true;
    p.sampleMemories = sampleMemories();
    p.draft = sampleScene(p.sampleMemories);
    p.selected = null;
    p.stale = false;
    p.refresh.hidden = true;
    p.dossiers.hidden = true;
    p.world.hidden = true;
    p.npcs.hidden = true;
    p.studio?.setAttribute('hidden','');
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
    p.dossiers.hidden = false;
    p.world.hidden = false;
    p.npcs.hidden = false;
    p.studio?.removeAttribute('hidden');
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
    const incomplete = (!p.configuration.discord && !p.configuration.tracking?.enabled) || !p.configuration.ai;
    const welcome = create('section', null, 'mj-welcome');
    welcome.append(create('h2', 'Aucun brouillon en attente'));
    if (!incomplete) {
      welcome.append(create('p', 'Les scènes à relire apparaissent ici. Retrouve les réponses déjà envoyées dans l’historique. Tu peux aussi guider une scène avec /mj sur Discord.'));
    }
    const sample = create('div', null, 'mj-sample');
    sample.append(create('h3', 'S’entraîner sans publier'),
      create('p', 'Modifie une réponse dans le salon fictif #' + sampleChannel + '. Cet essai reste sur ton écran.'));
    welcome.append(sample, button('Essayer une scène', () => startSample(p), 'mj-button mj-primary'));
    p.detail.replaceChildren(welcome);
  }

  // Only past publications and delivery problems belong in the log. A player
  // taking time to reply is neither a failure nor work for the administrator.
  function incident(row) {
    return row.status === 'uncertain' || (row.status === 'failed' && !row.outdated) ||
      (row.status === 'ready' && !row.outdated && Boolean(row.error)) ||
      (row.status === 'sent' && Boolean(row.error));
  }

  function visibleInLog(row) {
    return row.status === 'sent' || incident(row);
  }

  function setMonitor(p, enabled) {
    if (p.monitor === enabled) return;
    const first = p.monitor == null;
    p.monitor = enabled;
    p.root.classList.toggle('mj-monitor', enabled);
    p.tools.replaceChildren(p.dossiers, ...(enabled ? [p.follow] : [p.memories,p.world,p.npcs]), ...(p.studio ? [p.studio] : []));
    p.openDossiers.hidden = enabled;
    p.todo.hidden = false;
    p.tools.hidden = false;
    p.configKey = null;
    if (first && !enabled) return;
    p.sequence++;
    // Close any confirmation or manual screen before changing views. Keep
    // unsaved text in memory only, without saving, sending or archiving it.
    p.root.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
    if (pages.active) pages.reset(true);
    if (enabled && dirty(p) && !p.demo) p.pausedEdit = {draft:p.draft, text:p.editor.value};
    p.draft = p.editor = p.controls = p.updateVariant = null;
    p.selected = first ? p.selected : null;
    p.stage = null;
    p.stale = false;
    p.past = enabled;
    p.search.value = '';
    p.detail.replaceChildren();
    p.layout.classList.remove('mj-first');
    if (enabled) {
      p.trial.remove();
      p.stageFilters.remove();
      p.rows = p.rows.filter(visibleInLog);
    } else {
      p.watch.before(p.trial);
      p.watch.append(p.stageFilters);
    }
    if (!enabled && p.pausedEdit) {
      const {draft,text} = p.pausedEdit;
      p.pausedEdit = null;
      p.selected = draft.id;
      p.draft = draft;
      detailView(p);
      if (p.editor) {
        p.editor.value = text;
        p.editor.dispatchEvent(new Event('input'));
      }
    }
    feedback(p,'');
    configurationView(p);
  }

  function logLabel(row) {
    if (row.status === 'uncertain') return 'Envoi incertain';
    if (row.status === 'ready' && row.error) return 'Envoi refusé';
    if (row.status === 'failed') return 'Échec';
    return row.error ? 'Envoyé avec alerte' : 'Envoyé';
  }

  function logDetail(p, draft) {
    const main = create('section', null, 'mj-main mj-log');
    const title = create('h2',channel(draft));
    title.tabIndex = -1;
    const heading = create('div',null,'mj-scene-title');
    heading.append(title,create('span',logLabel(draft),'mj-state'));
    main.dataset.stage = incident(draft) ? 'issue' : 'past';
    main.append(heading);
    appendGroup(main,draft,title);
    const meta = create('div',null,'mj-meta');
    meta.append(create('time',date(draft.updatedAt || draft.createdAt)));
    const jump = discordLink(draft,draft.messageId,draft.messageId ? 'Voir la réponse sur Discord' : 'Ouvrir le salon Discord');
    if (jump) meta.append(jump);
    main.append(meta);
    if (incident(draft)) {
      const error = draft.error?.replace(/(?:[.!]\s+|,\s+)(?:puis )?(?:relance|réessaie|recharge|actualise|vérifie le brouillon|ouvre le panel)\b.*$/iu,'.');
      const note = draft.status === 'uncertain' ? hints.uncertain : error || 'NP n’a pas pu traiter ce tour.';
      main.append(create('p',note,'mj-warning'));
    }
    if (draft.status === 'sent' && draft.text) {
      main.append(create('h3','Réponse publiée'),create('p',draft.text,'mj-prose mj-preview'));
      const messages = (draft.sources || []).filter(s=>s.kind==='message');
      if (messages.length) {
        const context = create('details',null,'mj-sources');
        const list = create('ul');
        appendMessages(list,draft,messages.map(({reason,...line})=>line));
        context.append(create('summary',amount(messages.length,'message RP','messages RP')),list);
        main.append(context);
      }
    }
    p.detail.append(main);
  }

  function renderRows(p, revealSelection = false) {
    const query = p.search.value.trim().toLocaleLowerCase('fr');
    const pending = p.rows.filter(draft => !inHistory(draft));
    if (p.past) p.stage = null;
    renderWatch(p, pending);
    const errors = p.monitor ? p.rows.filter(incident).length : 0;
    p.todo.hidden = p.monitor && !errors;
    p.todo.textContent = p.monitor ? 'Incidents (' + errors + ')' : 'À traiter (' + pending.length + ')';
    p.history.textContent = 'Historique';
    p.todo.setAttribute('aria-pressed', String(!p.past));
    p.history.setAttribute('aria-pressed', String(p.past));
    p.search.hidden = p.rows.length < 5 && !query;
    const rows = p.rows.filter(draft => (p.monitor ? (p.past ? draft.status === 'sent' : incident(draft)) :
      inHistory(draft) === p.past && (!p.stage || stage(draft) === p.stage)) &&
      [channel(draft),draft.recognition?.displayName,draft.recognition?.title, ...(draft.group || []),
        ...(draft.automatic?.participants || [])].join(' ').toLocaleLowerCase('fr').includes(query));
    const focused = p.list.contains(document.activeElement) && document.activeElement.dataset.id;
    const {scrollTop, scrollLeft} = p.list;
    p.list.replaceChildren();
    if (!rows.length) {
      const message = query ? 'Aucune scène trouvée.' : p.monitor ? 'Aucune réponse publiée.' :
        p.past ? 'Aucune scène terminée.' : 'Toutes les scènes sont traitées.';
      p.list.append(create('p', message, 'mj-note'));
    }
    for (const draft of rows) {
      const item = button('', () => select(p, draft.id, true), 'mj-item');
      item.disabled = p.writing;
      item.dataset.id = draft.id;
      item.dataset.stage = p.monitor && incident(draft) ? 'issue' : stage(draft);
      item.setAttribute('aria-pressed', String(draft.id === p.selected));
      if (draft.recognition) item.append(create('span','✧ Résonance · ' + draft.recognition.displayName,'mj-award-label'));
      else if (!p.monitor) item.append(create('small',draft.automatic?.autonomous === true ? 'MJ autonome' : draft.automatic ? 'Détection auto' : 'Commande /mj','mj-origin'));
      item.append(create('strong', channel(draft)));
      appendGroup(item, draft);
      item.append(create('span', p.monitor ? logLabel(draft) : statusLabel(draft), 'mj-stage-label'),
        create('small', date((p.monitor ? draft.updatedAt : draft.automatic?.lastAt) || draft.createdAt)));
      p.list.append(item);
      if (focused === draft.id) item.focus({preventScroll:true});
    }
    p.list.scrollTop = scrollTop;
    p.list.scrollLeft = scrollLeft;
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
      if (!past && !p.past && p.stage) {
        p.stage = null;
        renderRows(p, true);
        return;
      }
      if (p.past === past || p.writing || !allowChange(p)) return;
      p.sequence++;
      p.search.value = '';
      p.stage = null;
      p.past = past;
      p.selected = null;
      p.draft = null;
      detailView(p);
      renderRows(p);
      feedback(p, '');
      const first = p.list.querySelector('button');
      if (first) select(p, first.dataset.id);
      else poll(p);
    }
    p.todo = button('À traiter', () => showGroup(false), 'mj-filter');
    p.history = button('Historique', () => showGroup(true), 'mj-filter');
    filters.append(p.todo, p.history);
    p.search = create('input');
    p.search.type = 'search';
    p.search.placeholder = 'Salon ou personnage';
    p.search.setAttribute('aria-label', p.search.placeholder);
    p.search.addEventListener('input', () => renderRows(p));
    p.list = create('div', null, 'mj-list');
    aside.append(filters, p.search, p.list);
    return aside;
  }

  function effectControls(section, {players, statuses, effects}) {
    const invalid = () => { throw new Error('Aperçu des effets incomplet. Reviens au brouillon pour réessayer.'); };
    if (!Array.isArray(players) || !players.length || !Array.isArray(statuses) || !statuses.length ||
        !Array.isArray(effects) || players.some(p => !p?.playerId || !p.name || !Array.isArray(p.blocked)) ||
        statuses.some(s => !s?.id || !s.label)) invalid();
    const actors = new Map(players.map(p => [p.playerId,p]));
    const labels = new Map(statuses.map(s => [s.id,s.label]));
    const rows = [];
    const choices = create('div', null, 'mj-effect-choices');
    const count = create('span', null, 'mj-note');
    count.setAttribute('role','status');
    function selected() {
      return rows.filter(row => row.check.checked).map(row => row.effect);
    }
    function updateCount() {
      const n = selected().length;
      count.textContent = n === 0 ? 'Aucun changement prévu' : n + (n === 1 ? ' changement' : ' changements');
    }
    function setEffect({playerId, id, active}) {
      const actor = actors.get(playerId);
      if (!actor || !labels.has(id) || actor.blocked.includes(id) || typeof active !== 'boolean') invalid();
      let row = rows.find(r => r.effect.playerId === playerId && r.effect.id === id);
      if (!row) {
        row = {check:create('input'), description:create('span')};
        row.check.type = 'checkbox';
        row.check.addEventListener('change', updateCount);
        const label = create('label');
        label.append(row.check, create('strong', actor.name), row.description);
        choices.append(label);
        rows.push(row);
      }
      row.effect = {playerId,id,active};
      row.check.checked = true;
      row.description.textContent = (active ? 'Poser' : 'Lever') + ' « ' + labels.get(id) + ' »';
      updateCount();
    }
    effects.forEach(setEffect);
    updateCount();
    const heading = create('div', null, 'mj-scene-title');
    heading.append(create('h3', 'Effets sur les fiches'), count);
    const edit = create('details');
    const fields = create('div', null, 'mj-effect-fields');
    const character = create('select');
    const status = create('select');
    for (const actor of players) character.add(new Option(actor.name, actor.playerId));
    function field(name, control) {
      const label = create('label', name);
      label.append(control);
      return label;
    }
    function apply(active) {
      if (!status.value) return;
      setEffect({playerId:character.value, id:status.value, active});
      status.value = '';
      enableActions();
    }
    const add = button('Poser', () => apply(true));
    const remove = button('Lever', () => apply(false));
    function enableActions() {
      add.disabled = remove.disabled = !status.value || actors.get(character.value).blocked.includes(status.value);
    }
    function options() {
      const actor = actors.get(character.value);
      status.replaceChildren(new Option('Choisir…', ''));
      for (const {id,label} of statuses) {
        const blocked = actor.blocked.includes(id);
        const option = new Option(label + (blocked ? ' (protégé)' : ''), id);
        option.disabled = blocked;
        status.add(option);
      }
      enableActions();
    }
    character.addEventListener('change', options);
    status.addEventListener('change', enableActions);
    options();
    fields.append(field('Personnage', character), field('Statut', status), add, remove);
    edit.append(create('summary', 'Ajouter ou modifier un effet'), fields);
    if (players.some(actor => actor.blocked.length)) {
      edit.append(create('p', 'Les statuts posés manuellement sont protégés.', 'mj-note'));
    }
    section.replaceChildren(heading, choices, edit);
    return selected;
  }

  // Seul le MJ décide des écritures. Les actions de joueurs et les avertissements
  // ne sont jamais validés par défaut. Aucun champ de présentation ne part au serveur.
  function gameControls(section, {ticket, players, proposals, canEditWeapon}, participants, blockSend) {
    const kinds = {
      gain:'Recevoir un objet', consume:'Utiliser ou retirer un objet', equip:'Équiper un objet', unequip:'Retirer une pièce portée',
      hp:'Points de vie (PV)', ep:'Énergie physique (EP)', em:'Énergie magique (EM)', xp:'Expérience (XP)'
    };
    const slots = {helmet:'Casque', chest:'Plastron', legs:'Jambières', weapon:'Arme'};
    const signed = kind => ['hp','ep','em'].includes(kind);
    const item = kind => ['gain','consume','equip'].includes(kind);
    const max = kind => item(kind) ? 999 : 100000;
    const validName = name => typeof name === 'string' && name.length <= 100 &&
      /^[\p{L}\p{N}][\p{L}\p{N}\p{M} '’.,()\-–—]*$/u.test(name.trim());
    const weaponAccess = canEditWeapon === true;
    const invalid = () => { throw new Error('Aperçu de jeu incomplet. Reviens au brouillon et actualise la scène.'); };
    if (typeof ticket !== 'string' || !ticket.trim() || !Array.isArray(proposals) ||
        !Array.isArray(players) || players.length !== participants.length ||
        players.some(player => !participants.some(p => p.playerId === player?.playerId) ||
          !Array.isArray(player.items) || !player.equipped || typeof player.equipped !== 'object')) invalid();
    const actors = new Map(players.map(p => [p.playerId,p]));
    if (actors.size !== players.length) invalid();
    const actorName = id => participants.find(p => p.playerId === id).name;
    const rows = [];
    const head = create('div',null,'mj-scene-title');
    const count = create('span',null,'mj-game-count');
    count.setAttribute('role','status');
    head.append(create('h3','Sac, équipement et progression'),count);
    const list = create('div',null,'mj-game-list');
    const add = button('Ajouter un changement', () => edit());
    const note = create('p','Seules les cases cochées modifieront les fiches après confirmation de Discord.','mj-note');
    const editor = create('form',null,'mj-game-editor');
    editor.hidden = true;
    section.append(head,note,list,add,editor);

    function operation({playerId,kind,name,qty,slot}) {
      if (!actors.has(playerId) || !Object.hasOwn(kinds,kind)) invalid();
      const op = {playerId,kind};
      if (item(kind) || (kind === 'unequip' && name)) {
        if (!validName(name)) invalid();
        op.name = name.trim();
      }
      if (kind !== 'equip' && kind !== 'unequip') {
        if (!Number.isSafeInteger(qty) || qty === 0 || Math.abs(qty) > max(kind) || (!signed(kind) && qty < 0)) invalid();
        op.qty = qty;
      }
      if (kind === 'unequip' || (kind === 'equip' && slot)) {
        if (!Object.hasOwn(slots,slot)) invalid();
        op.slot = slot;
      }
      return op;
    }

    function describe({kind,name,qty,slot}) {
      if (kind === 'gain' || kind === 'consume') return (kind === 'gain' ? '+ ' : '− ') + qty + ' × ' + name;
      if (kind === 'equip') return 'Équiper ' + name + (slot ? ' · ' + slots[slot] : '');
      if (kind === 'unequip') return 'Retirer · ' + (name || slots[slot]);
      return (qty > 0 ? '+ ' : '− ') + Math.abs(qty) + ' ' + (kind === 'hp' ? 'PV' : kind.toUpperCase());
    }
    const selected = () => rows.filter(row => row.check.checked && !row.warning).map(row => row.op);
    function update() {
      const n = selected().length;
      const editing = !editor.hidden;
      note.hidden = !rows.length;
      count.textContent = editing ? 'Valide ou annule la saisie.' : n > 32 ? 'Choisis au maximum 32 changements.' :
        n === 0 ? 'Aucun changement retenu' : amount(n,'changement retenu','changements retenus');
      blockSend(editing || n > 32);
      add.disabled = editing || n >= 32;
      for (const row of rows) {
        row.edit.disabled = editing;
        row.check.disabled = Boolean(row.warning || editing);
      }
    }
    function setRow(op, row, proposal) {
      if (!row) {
        const card = create('div',null,'mj-game-row');
        const check = create('input');
        check.type = 'checkbox';
        check.addEventListener('change', update);
        const label = create('label');
        const name = create('strong');
        const summary = create('span');
        const source = create('small');
        const warning = create('p',null,'mj-warning');
        const change = button('Modifier', () => edit(row), 'mj-link');
        const info = create('span');
        info.append(name,summary,source);
        label.append(check,info);
        card.append(label,change,warning);
        list.append(card);
        row = {card,check,name,summary,source,issue:warning,edit:change};
        rows.push(row);
      }
      row.op = op;
      row.warning = proposal?.warning || (!weaponAccess && op.slot === 'weapon' ? 'Seul un administrateur peut changer l’arme.' : '');
      row.name.textContent = actorName(op.playerId);
      row.summary.textContent = describe(op);
      row.source.textContent = !proposal ? 'Décision du MJ' : proposal.origin === 'mj' ? 'Récit du MJ' : 'Proposé par le joueur';
      row.edit.setAttribute('aria-label','Modifier · ' + row.name.textContent + ' · ' + row.summary.textContent);
      row.issue.hidden = !row.warning;
      row.issue.textContent = row.warning;
      row.check.checked = !row.warning && (!proposal || proposal.origin === 'mj');
      return row;
    }

    function edit(row) {
      const op = row?.op;
      const fields = create('div',null,'mj-game-fields');
      const issue = create('p',null,'mj-warning');
      issue.setAttribute('role','alert');
      const save = create('button',row ? 'Appliquer la correction' : 'Ajouter à la liste','mj-button');
      save.type = 'submit';
      const cancel = button('Annuler', () => close(row?.edit || add));
      const actions = create('div',null,'mj-actions');
      actions.append(save,cancel);
      const restriction = create('p','Seul un administrateur peut changer l’arme.','mj-note');
      editor.replaceChildren(fields,restriction,issue,actions);
      (row?.card || add).after(editor);
      editor.hidden = false;
      update();

      function close(target) {
        editor.hidden = true;
        editor.replaceChildren();
        editor.onsubmit = null;
        update();
        target.focus();
      }
      function field(title, control) {
        const label = create('label',title);
        label.append(control);
        fields.append(label);
        return control;
      }
      function select(title, options, value) {
        const control = field(title,create('select'));
        for (const [id,label] of options) control.add(new Option(label,id));
        if (value !== undefined) control.value = value;
        return control;
      }
      const actor = select('Personnage concerné',players.map(p => [p.playerId,actorName(p.playerId)]),op?.playerId);
      const what = select('Changement',Object.entries(kinds),op?.kind);
      const name = field('Nom de l’objet',create('input'));
      name.maxLength = 100;
      name.autocomplete = 'off';
      name.value = op?.name || '';
      const inventory = select('Objet du sac',[]);
      const slot = select('Emplacement',[]);
      const direction = select('Sens',[['-','Perte'],['+','Gain']], op?.qty > 0 ? '+' : '-');
      const qty = field('Quantité',create('input'));
      qty.inputMode = 'numeric';
      qty.autocomplete = 'off';
      qty.value = String(Math.abs(op?.qty || 1));
      function configure(initial) {
        const kind = what.value;
        const player = actors.get(actor.value);
        const contents = new Map(player.items.filter(i => validName(i?.name) && i.qty > 0).map(i => [i.name,i.qty]));
        // Une pièce obtenue plus tôt dans cette scène peut être équipée aussitôt.
        for (const entry of rows) {
          if (entry === row) break;
          const move = entry.op;
          if (!entry.check.checked || move.playerId !== actor.value || !['gain','consume'].includes(move.kind)) continue;
          contents.set(move.name,(contents.get(move.name)||0)+(move.kind === 'gain' ? move.qty : -move.qty));
        }
        name.parentNode.hidden = kind !== 'gain';
        inventory.parentNode.hidden = !['consume','equip'].includes(kind);
        inventory.replaceChildren(new Option('Choisir un objet…',''));
        for (const [label,total] of contents) if (total > 0) {
          const option = new Option(label + ' ×' + total,label);
          option.dataset.stock = String(total);
          inventory.add(option);
        }
        if (initial && op?.name && contents.has(op.name)) inventory.value = op.name;
        slot.parentNode.hidden = !['equip','unequip'].includes(kind);
        restriction.hidden = weaponAccess || slot.parentNode.hidden;
        slot.replaceChildren(new Option(kind === 'equip' && weaponAccess ? 'Détection automatique' : 'Choisir…',''));
        for (const [key,label] of Object.entries(slots)) {
          if (!weaponAccess && key === 'weapon') continue;
          const worn = player.equipped[key];
          slot.add(new Option(worn ? label+' · '+worn : label,key));
        }
        if (initial && op?.slot) slot.value = op.slot;
        direction.parentNode.hidden = !signed(kind);
        qty.parentNode.hidden = !slot.parentNode.hidden;
        issue.hidden = true;
      }
      actor.addEventListener('change',() => configure(false));
      what.addEventListener('change',() => configure(false));
      configure(true);
      editor.onsubmit = event => {
        event.preventDefault();
        const kind = what.value;
        const label = kind === 'gain' ? name.value.trim() : kind === 'unequip'
          ? actors.get(actor.value).equipped[slot.value] : inventory.value;
        function warn(control, message) {
          issue.textContent = message;
          issue.hidden = false;
          control.focus();
        }
        if (item(kind) && !validName(label)) return kind === 'gain'
          ? warn(name,'Indique un nom simple pour l’objet.') : warn(inventory,'Choisis un objet disponible dans le sac.');
        if (!slot.value && (kind === 'unequip' || (kind === 'equip' && !weaponAccess))) return warn(slot,'Choisis un emplacement.');
        if (kind === 'unequip' && label && !validName(label)) return warn(slot,'Le nom de la pièce est à vérifier sur la fiche.');
        if (!qty.parentNode.hidden && (!/^[1-9]\d*$/.test(qty.value) || Number(qty.value) > max(kind))) {
          return warn(qty,'Saisis un nombre entier entre 1 et ' + max(kind).toLocaleString('fr-FR') + '.');
        }
        if (kind === 'consume' && Number(qty.value) > Number(inventory.selectedOptions[0].dataset.stock)) {
          return warn(qty,'La quantité dépasse le stock disponible dans le sac.');
        }
        const amount = Number(qty.value) * (signed(kind) && direction.value === '-' ? -1 : 1);
        close(setRow(operation({playerId:actor.value,kind,name:label,qty:amount,slot:slot.value}),row).check);
      };
      actor.focus();
    }

    for (const proposal of proposals) {
      if (!['mj','rp'].includes(proposal?.origin)) invalid();
      setRow(operation(proposal),null,proposal);
    }
    update();
    return () => ({ticket,operations:selected()});
  }

  function topicKey(value) {
    return value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  }

  const npcKinds = {
    create:'Création de fiche', memory:'Souvenir', promise:'Engagement', relation:'Relation',
    move:'Déplacement', life:'État', goal:'Nouvel objectif', reveal:'Révélation'
  };

  // Le serveur fixe l’identité, la cible, la preuve et l’effet. Seul le résumé
  // peut être corrigé ici. Une correction retire l’accord donné précédemment.
  function npcReview(section, scene, preview, update) {
    const {npcItems, npcWarnings = []} = preview;
    if (npcItems === undefined && !scene.npcs?.length && !npcWarnings.length && !scene.npcWarnings?.length) return;
    const invalid = () => { throw new Error('Aperçu des PNJ incomplet. Reviens au brouillon et vérifie à nouveau le passage.'); };
    const valid = (value, limit) => typeof value === 'string' && value.length <= limit && topicKey(value);
    if (!Array.isArray(npcItems) || npcItems.length > 3 || !Array.isArray(npcWarnings) ||
        npcWarnings.some(w => typeof w !== 'string' || !w.trim())) invalid();
    const warnings = [...new Set([...(scene.npcWarnings || []), ...npcWarnings])];
    if (!npcItems.length && !warnings.length) return;
    const title = create('div', null, 'mj-scene-title');
    title.append(create('h3','Conséquences pour les PNJ'));
    const list = create('div', null, 'mj-fact-list mj-npc-list');
    section.append(title);
    if (warnings.length) section.append(worldWarnings(warnings, 'PNJ à vérifier · privé'));
    section.append(list);

    const rows = npcItems.map((item, index) => {
      if (!item || !Object.hasOwn(npcKinds,item.kind) || typeof item.important !== 'boolean' ||
          !valid(item.name,100) || !valid(item.text,320) || !valid(item.quote,320)) invalid();
      const {kind, npcId, name, playerId, value} = item;
      const npc = scene.npcs?.find(n => n.id === npcId);
      const player = scene.npcPlayers?.find(p => p.id === playerId);
      if ((kind === 'create' ? npcId || !valid(value,80) : !npc || npc.locked || npc.name !== name) ||
          (playerId && !player)) invalid();
      const important = item.important || !['relation','memory'].includes(kind);
      const card = create('div', null, 'mj-fact mj-npc-fact');
      card.setAttribute('role','group');
      const head = create('div', null, 'mj-fact-head');
      const flag = create('span');
      const identity = create('div', null, 'mj-npc-identity');
      const names = [name,player?.name].filter(Boolean).join(' → ');
      const kindLabel = npcKinds[kind];
      card.setAttribute('aria-label', names + ' · ' + kindLabel);
      identity.append(create('strong', names), create('span',kindLabel));
      const transition = create('p',null,'mj-npc-transition');
      let before, after;
      if (kind === 'move') {
        before = scene.name;
        after = window.NPAtlasLieux?.places.find(p=>p.key === value)?.name;
        if (!after) invalid();
      } else if (kind === 'life') {
        if (!Object.hasOwn(npcLife,value)) invalid();
        before = npcLife[npc.life];
        after = npcLife[value];
      } else if (kind === 'relation') {
        if (!player || !valid(value,80)) invalid();
        before = npc.relations?.find(rel=>rel.targetId === playerId)?.stance || 'Premier lien';
        after = value;
      } else if (kind === 'create') {
        after = value;
      } else if (kind === 'goal' && npc.goal) before = 'Objectif actuel · ' + npc.goal;
      if (before) transition.append(create('span',before));
      if (before && after) transition.append(' → ');
      if (after) transition.append(create('strong',after));
      const summary = create('p',item.text);
      const fields = create('div', null, 'mj-fact-fields');
      const label = create('label',kind === 'goal' ? 'Objectif à retenir' : 'Résumé à retenir');
      const text = create('textarea');
      text.rows = 3;
      text.maxLength = 320;
      text.value = item.text;
      label.append(text);
      fields.append(label, create('p', 'Pour changer le PNJ ou la nature de la conséquence, reviens au passage et corrige la narration.', 'mj-note'));
      fields.hidden = true;
      const edit = button('Corriger', () => {
        fields.hidden = !fields.hidden;
        summary.hidden = !fields.hidden;
        edit.textContent = fields.hidden ? 'Corriger' : 'Voir le résultat';
        edit.setAttribute('aria-expanded', String(!fields.hidden));
        if (!fields.hidden) text.focus();
      }, 'mj-link');
      edit.setAttribute('aria-expanded','false');
      head.append(flag, edit);
      const proof = create('details');
      proof.append(create('summary','Extrait de la narration'), create('p','« ' + item.quote + ' »'));
      const choices = create('div', null, 'mj-fact-choices');
      function choice(label) {
        const radio = create('input');
        radio.type = 'radio';
        radio.name = 'mj-npc-choice-' + index;
        radio.addEventListener('change', update);
        const field = create('label');
        field.append(radio, create('span',label));
        choices.append(field);
        return radio;
      }
      const accept = choice(important ? 'Confirmer' : 'Retenir');
      const dismiss = choice('Écarter');
      accept.checked = !important;
      const issue = create('p',null,'mj-warning');
      let edited = false;
      text.addEventListener('input', () => {
        edited = true;
        accept.checked = dismiss.checked = false;
        update();
      });
      card.append(head, identity);
      if (transition.childNodes.length) card.append(transition);
        card.append(summary, fields, proof);
        let share;
        if (['memory','promise','reveal','create'].includes(kind)) {
          const permission = create('label',null,'mj-npc-permission');
          share = create('input');
          share.type = 'checkbox';
          share.checked = kind !== 'reveal';
          const label = create('span', player ? 'Rappel en tête-à-tête avec ' + player.name : 'Rappel possible en public');
          const privacy = create('small','Privé MJ');
          share.setAttribute('aria-label',label.textContent);
          permission.append(share, label, privacy);
          share.addEventListener('change', update);
          card.append(permission);
        }
        card.append(choices, issue);
      list.append(card);
      return used => {
        const value = text.value.trim();
        const ignore = dismiss.checked;
        const key = [topicKey(name),kind,playerId || '', ['memory','promise'].includes(kind) ? topicKey(value) : ''].join('/');
        const duplicate = accept.checked && used.has(key);
        if (accept.checked) used.add(key);
        accept.disabled = !valid(value,320);
        accept.nextSibling.textContent = important || edited ? 'Confirmer' : 'Retenir';
        const pending = !ignore && (!accept.checked || accept.disabled || duplicate);
        card.dataset.state = ignore ? 'dismiss' : pending ? 'pending' : 'accept';
        flag.textContent = ignore ? 'Écarté' : !pending ? 'Retenu' : edited ? 'Correction à valider' : 'Décision importante';
        summary.textContent = value;
        issue.hidden = ignore || !(accept.disabled || duplicate);
        issue.textContent = duplicate ? 'Cette conséquence apparaît déjà. Corrige ou écarte le doublon.' :
          'Renseigne le texte à retenir avant de confirmer.';
          if (share) {
            share.disabled = ignore;
            share.parentElement.hidden = ignore;
            share.parentElement.lastElementChild.hidden = share.checked;
          }
          const decision = ignore ? {choice:'dismiss'} : {choice:'accept',text:value,important:important || edited,
            ...(share && {shared:share.checked})};
        return {decision,pending,dismissed:ignore && card};
      };
    });
    return {warnings,read:() => {
      const used = new Set();
      return rows.map(get=>get(used));
    }};
  }

  // Ces arbitrages restent dans le dialogue et sont liés à l'aperçu du texte.
  // Fermer la fenêtre ou corriger la narration impose un nouvel aperçu.
  function worldControls(section, scene, preview, blockSend, confirm) {
    const {ticket, items, unavailable} = preview || {};
    const {facts = [], warnings = []} = scene;
    const valid = (s, limit) => typeof s === 'string' && s.length <= limit && topicKey(s);
    if (typeof ticket !== 'string' || !ticket.trim() || typeof unavailable !== 'boolean' ||
        !Array.isArray(items) || items.length > 5 || items.some(item =>
          !valid(item?.topic, 64) || !valid(item.text, 320) || typeof item.important !== 'boolean' ||
          (item.previousId && !facts.some(fact => fact.id === item.previousId)))) {
      throw new Error('Aperçu du monde incomplet. Reviens au brouillon et actualise la scène avant de réessayer.');
    }

    const title = create('div', null, 'mj-scene-title');
    title.append(create('h3', 'Conséquences sur le monde'), create('span', scene.name));
    const list = create('div', null, 'mj-fact-list');
    const rows = [];
    const fields = create('div', null, 'mj-fact-tools');
    const add = button('Ajouter un fait', () => {
      if (add.disabled) return;
      const row = addRow();
      update();
      row.topic.focus();
    });
    const day = create('input');
    day.inputMode = 'numeric';
    day.placeholder = 'Facultatif';
    day.autocomplete = 'off';
    day.addEventListener('input', update);
    const date = create('label','Jour RP');
    date.append(day);
    fields.append(add, date);
    const reviewed = create('input');
    reviewed.type = 'checkbox';
    reviewed.addEventListener('change', update);
    const review = create('label', null, 'mj-fact-check');
    const count = create('p', null, 'mj-fact-count');
    count.setAttribute('role','status');
    const reminder = create('p', 'La phrase reste dans le message Discord. Pour la retirer, choisis « Retour » et corrige la narration.', 'mj-note');
    reminder.setAttribute('role','status');

    const npcs = npcReview(section, scene, preview, update);
    // Sur une longue confirmation, le prochain choix requis peut se trouver
    // plusieurs écrans plus bas, dans les conséquences du lieu ou des PNJ.
    const next = button('', () => {
      const card = section.querySelector('.mj-fact[data-state=pending]');
      const field = card?.querySelector('.mj-fact-fields:not([hidden]) :is(input,textarea)') ||
        card?.querySelector('.mj-fact-choices input:not(:disabled)') ||
        (day.getAttribute('aria-invalid') === 'true' ? day : reviewed);
      field.focus({preventScroll:true});
      (card || field).scrollIntoView({block:'center',behavior:'instant'});
    }, 'mj-link mj-next-decision');
    if (npcs) confirm.parentElement.prepend(next);
    review.append(reviewed, unavailable ? 'J’ai vérifié moi-même les conséquences et la cohérence du passage.' :
      npcs?.warnings.length ? 'J’ai vérifié la cohérence du passage avec les PNJ et les faits du lieu.' :
      'J’ai vérifié la cohérence de la narration avec les faits du lieu.');
    review.hidden = !warnings.length && !unavailable && !npcs?.warnings.length;
    if (npcs) section.prepend(create('p',
      'Ces décisions restent privées. Les changements prendront effet après confirmation de l’envoi par Discord.', 'mj-note'));
    section.append(title);
    if (!npcs) section.append(create('p',
      'Après confirmation de l’envoi par Discord, le Veilleur pourra réutiliser ces faits dans les prochaines scènes.', 'mj-note'));
    if (warnings.length) section.append(worldWarnings(warnings));
    if (unavailable) section.append(create('p', scene.npcs?.length
      ? 'Analyse indisponible. Relis le passage et ajoute les faits du lieu. Vérifie les PNJ dans le registre après l’envoi.'
      : 'Analyse indisponible. Relis le passage et ajoute les faits à retenir.', 'mj-warning'));
    else if (!items.length) section.append(create('p', npcs ? 'Aucun changement proposé pour le lieu.' : 'Le Veilleur ne propose aucun changement.', 'mj-note'));
    section.append(list, fields, review, count);

    function addRow(item) {
      const card = create('div', null, 'mj-fact');
      card.setAttribute('role','group');
      const head = create('div', null, 'mj-fact-head');
      const flag = create('span');
      const details = create('div', null, 'mj-fact-details');
      const name = create('strong');
      const description = create('p');
      const before = create('p', null, 'mj-fact-before');
      const issue = create('p', null, 'mj-warning');
      const inputs = create('div', null, 'mj-fact-fields');
      const choices = create('div', null, 'mj-fact-choices');
      const row = {card, flag, before, issue, item, name, description, edited:false};
      function field(label, value, max, control) {
        const wrapper = create('label',label);
        control.maxLength = max;
        control.value = value || '';
        control.addEventListener('input', () => {
          row.edited = true;
          row.accept.checked = false;
          if (row.dismiss) row.dismiss.checked = false;
          update();
        });
        wrapper.append(control);
        inputs.append(wrapper);
        return control;
      }
      row.topic = field('Sujet', item?.topic, 64, create('input'));
      row.text = field('Fait à retenir', item?.text, 320, create('textarea'));
      row.text.rows = 3;
      function choice(label) {
        const control = create('input');
        control.type = item ? 'radio' : 'checkbox';
        control.name = 'mj-fact-' + rows.length;
        control.addEventListener('change', update);
        const wrapper = create('label');
        const caption = create('span',label);
        wrapper.append(control, caption);
        choices.append(wrapper);
        return control;
      }
      row.accept = choice('');
      if (item) {
        row.dismiss = choice('Écarter');
        const toggle = button('Corriger', () => {
          inputs.hidden = !inputs.hidden;
          details.hidden = !inputs.hidden;
          toggle.textContent = inputs.hidden ? 'Corriger' : 'Voir le résultat';
          toggle.setAttribute('aria-label', toggle.textContent + ' · ' + item.topic);
          toggle.setAttribute('aria-expanded', String(!inputs.hidden));
          if (!inputs.hidden) row.topic.focus();
        }, 'mj-link');
        toggle.setAttribute('aria-expanded','false');
        toggle.setAttribute('aria-label','Corriger · ' + item.topic);
        head.append(flag, toggle);
        inputs.hidden = true;
        details.append(name, description);
      } else {
        const remove = button('Retirer', () => {
          rows.splice(rows.indexOf(row), 1);
          card.remove();
          update();
          add.focus();
        }, 'mj-link');
        head.append(flag, remove);
        details.hidden = true;
      }
      card.append(head, before, details, inputs);
      if (item?.quote) {
        const quote = create('details');
        quote.append(create('summary','Extrait de la narration'), create('p','« ' + item.quote + ' »'));
        card.append(quote);
      }
      card.append(choices, issue);
      list.append(card);
      rows.push(row);
      return row;
    }

    function update() {
      const decisions = [];
      const additions = [];
      const topics = new Set();
      const npcRows = npcs?.read() || [];
      let firstDismissed = npcRows.find(row=>row.dismissed)?.dismissed;
      let pending = npcRows.filter(row=>row.pending).length;
      for (const row of rows) {
        const {item, card, flag, before, issue, accept, dismiss} = row;
        const topic = row.topic.value.trim();
        const text = row.text.value.trim();
        const key = topicKey(topic);
        const previous = !row.edited && item?.previousId ? facts.find(f => f.id === item.previousId) :
          facts.find(f => topicKey(f.topic) === key);
        const important = !item || item.important || row.edited || Boolean(previous);
        if (!important && !dismiss.checked) accept.checked = true;
        const ignore = dismiss?.checked;
        const invalid = !key || !topicKey(text) || topic.length > 64 || text.length > 320;
        const duplicate = accept.checked && topics.has(key);
        accept.disabled = invalid;
        accept.nextSibling.textContent = previous ? 'Remplacer' : important ? 'Confirmer' : 'Retenir';
        before.hidden = !previous;
        if (previous) before.replaceChildren(create('strong','Fait actuel · ' + previous.topic), previous.text);
        row.name.textContent = topic;
        row.description.textContent = text;
        card.setAttribute('aria-label', topic || 'Nouveau fait');
        const unresolved = !ignore && (!accept.checked || invalid || duplicate);
        card.dataset.state = ignore ? 'dismiss' : unresolved ? 'pending' : 'accept';
        flag.textContent = ignore ? 'Écarté' : !unresolved ? 'Retenu' : previous ? 'Remplacement à valider' :
          !item ? 'Ajout manuel' : row.edited ? 'Correction à valider' : 'Décision importante';
        issue.hidden = ignore || !(invalid || duplicate);
        issue.textContent = duplicate ? 'Un autre fait retenu porte ce sujet. Corrige ou écarte l’un des deux.' :
          'Renseigne le sujet et le fait pour le confirmer.';
        if (unresolved) pending++;
        if (ignore) {
          decisions.push({choice:'dismiss'});
          firstDismissed ||= card;
        } else {
          const fact = {topic, text, important, ...(previous && {previousId:previous.id})};
          if (item) decisions.push({choice:'accept', ...fact});
          else additions.push(fact);
          if (accept.checked) topics.add(key);
        }
      }
      if (!firstDismissed) reminder.remove();
      else if (reminder.parentElement !== firstDismissed) firstDismissed.append(reminder);
      const total = additions.length + decisions.filter(d => d.choice === 'accept').length;
      add.disabled = total >= 5;
      add.textContent = add.disabled ? 'Limite de 5 faits' : 'Ajouter un fait';
      const badDay = day.value !== '' && (!/^\d{1,5}$/.test(day.value) || Number(day.value) < 1);
      day.setAttribute('aria-invalid', String(badDay));
      const needReview = !review.hidden && !reviewed.checked;
      const kept = npcRows.filter(row=>row.decision.choice === 'accept').length;
      next.hidden = !pending && !badDay && !needReview;
      next.textContent = pending ? amount(pending,'décision en attente','décisions en attente') + ' · Voir' :
        badDay ? 'Vérifier le jour RP' : 'Confirmer la relecture';
      blockSend(Boolean(total > 5 || badDay || pending || needReview));
      count.textContent = total > 5 ? 'Tu peux retenir jusqu’à 5 faits. Écarte une proposition ou retire un ajout.' :
        badDay ? 'Choisis un jour RP entier de 1 à 99 999 ou laisse le champ vide.' :
        pending ? amount(pending, 'décision à prendre', 'décisions à prendre') + ' avant l’envoi.' :
        needReview ? 'Confirme ta relecture avant l’envoi.' :
        kept ? amount(kept, 'changement pour les PNJ', 'changements pour les PNJ') + ' · ' + amount(topics.size, 'fait pour le lieu', 'faits pour le lieu') :
        topics.size ? amount(topics.size, 'fait retenu', 'faits retenus') + ' pour ce lieu.' : 'Aucun fait ne sera ajouté.';
      return {ticket, decisions, additions, day:day.value ? Number(day.value) : null,
        ...(preview.npcItems && {npcDecisions:npcRows.map(row=>row.decision)}), ...(reviewed.checked && {reviewed:true})};
    }
    items.forEach(addRow);
    update();
    return update;
  }

  function awardSummary(draft, preview = false) {
    const { displayName, kind, from, title, style } = draft.recognition;
    const evolution = kind === 'evolution';
    const area = create('section', null, 'mj-award-summary');
    const label = evolution ? 'Évolution' : 'Éveil du style';
    area.append(create('span', '✧ Résonance du Serment · ' + label, 'mj-award-label'),
      create('h3', displayName + ' · ' + from + ' → ' + title));
    if (evolution) area.append(create('p', 'Technique héritée · ' + style.replace(/^Branche [AB] [—-] /u, '')));
    if (draft.status === 'ready') area.append(create('p', preview
      ? 'La fiche changera uniquement si Discord confirme cet envoi.'
      : 'Garde le nom du personnage et « ' + title + ' » dans le texte. La fiche changera après confirmation de Discord.'));
    return area;
  }

  function reviewDialog(p, action) {
    if (p.monitor || p.writing || p.stale || !active(p)) return;
    const publish = action === 'publish';
    const dialog = create('dialog', null, 'mj-confirm');
    dialog.setAttribute('aria-labelledby', 'mj-confirm-title');
    const title = publish ? (p.demo ? 'Simuler l’envoi dans ' : 'Envoyer dans ') : 'Archiver la scène de ';
    const heading = create('h2', title + channel(p.draft) + ' ?');
    heading.id = 'mj-confirm-title';
    const draft = p.draft;
    const text = p.editor ? p.editor.value : draft.text;
    const withEffects = publish && !p.demo && draft.hasLinkedActors === true;
    const withWorld = publish && !p.demo && draft.world;
    let selectedEffects, selectedWorld, selectedGame;
    if (withWorld || withEffects) {
      if (draft.world?.stale) return;
      dialog.classList.add('mj-world-confirm');
      heading.tabIndex = -1;
      heading.autofocus = true;
    }
    const note = publish ? (p.demo ? 'Cette simulation reste sur ton écran.' : 'Seul ce texte sera publié par le bot.') :
      p.draft.status === 'waiting' ? 'La scène restera dans l’historique du panel.' :
      'Le texte et ses sources resteront dans l’historique du panel.';
    dialog.append(heading);
    appendGroup(dialog, p.draft, dialog);
    dialog.append(create('p', note, 'mj-note'));
    if (publish && draft.recognition) dialog.append(awardSummary(draft, true));
    if (text && p.draft.status !== 'waiting') {
      const preview = create('p', null, 'mj-prose mj-preview');
      if (publish && draft.recognition) {
        // Only the emphasis used by the announcement template. Never interpret HTML.
        text.split(/\*\*([^*\n]+)\*\*/g).forEach((part, i) => preview.append(i % 2 ? create('strong',part) : part));
      } else preview.textContent = text;
      dialog.append(preview);
    }
    const actions = create('div', null, 'mj-actions');
    const cancel = button('Retour', () => dialog.close());
    cancel.autofocus = !withWorld && !withEffects;
    const label = publish ? (p.demo ? 'Simuler l’envoi' : 'Valider et envoyer sur Discord') : 'Confirmer l’archivage';
    const confirm = button(label, () => {
      if ((withEffects && !selectedEffects) || (withWorld && !selectedWorld)) return;
      const world = selectedWorld?.();
      if (confirm.disabled) return;
      dialog.close();
      if (!active(p) || p.draft !== draft || !p.detail.contains(dialog)) return;
      if (publish && p.editor && p.editor.value !== text) {
        feedback(p, 'Le texte a changé. Vérifie à nouveau le message avant l’envoi.', true);
        return;
      }
      change(p, action, selectedEffects?.(), world, selectedGame?.());
    }, 'mj-button mj-primary');
    if (withEffects || withWorld) {
      confirm.disabled = true;
      const pending = create('p', withWorld ? 'Le Veilleur vérifie les conséquences du passage…' : 'Vérification des effets sur les fiches…', 'mj-note');
      pending.setAttribute('role','status');
      dialog.append(pending);
      request('preview_effects', {id:draft.id,revision:draft.revision,text}).then(result => {
        if (!dialog.open || !active(p) || p.draft !== draft) return;
        const sections = [];
        const blocks = new Set();
        function gate(key) {
          return blocked => {
            if (blocked) blocks.add(key);
            else blocks.delete(key);
            confirm.disabled = blocks.size > 0;
          };
        }
        if (withEffects) {
          const section = create('section', null, 'mj-effects');
          selectedEffects = effectControls(section, result);
          sections.push(section);
          if (result.game !== undefined) {
            const game = create('section', null, 'mj-game');
            selectedGame = gameControls(game,result.game,result.players,gate('game'));
            sections.push(game);
          }
        }
        if (withWorld) {
          const section = create('section', null, 'mj-world-review');
          selectedWorld = worldControls(section, draft.world, result.world, gate('world'), confirm);
          sections.push(section);
        }
        confirm.disabled = blocks.size > 0;
        pending.replaceWith(...sections);
      }).catch(error => {
        if (!dialog.open || !active(p) || p.draft !== draft) return;
        const warning = create('p', error.message, 'mj-warning');
        warning.setAttribute('role', 'alert');
        confirm.disabled = true;
        pending.replaceWith(warning);
      });
    }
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
          poll(p);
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
      const missing = p.draft.recognition && (!editor.value.includes(p.draft.recognition.displayName) ||
        !editor.value.includes(p.draft.recognition.title));
      const connected = p.configuration.discord || (p.draft.automatic && p.configuration.tracking?.enabled);
      publish.disabled = invalid || missing || p.writing || p.stale || (!p.demo && !connected);
      archive.disabled = p.writing || p.stale || (dirty(p) && invalid);
      state.textContent = missing ? 'Le nom du personnage et celui de la reconnaissance sont requis.' :
        dirty(p) ? 'Modifications non enregistrées' : '';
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
    if (p.configuration.ai && !p.demo && !p.draft.recognition) main.append(rewriteTools(p, updateControls));
    updateControls();
  }

  function openWorld(p, placeKey) {
    if (!active(p) || p.monitor || p.demo || p.writing) return;
    if (!window.npOpenMjWorld) return feedback(p, 'La Mémoire du monde est indisponible. Recharge la page.', true);
    window.npOpenMjWorld({request, ...(placeKey ? {placeKey} : {}), active:() => active(p), onChange:() => refresh(p, true)});
  }

  function openNpcs(p, npcId, placeKey) {
    if (!active(p) || p.monitor || p.demo || p.writing) return;
    if (!window.npOpenMjNpcs) return feedback(p, 'Le registre des PNJ est indisponible. Recharge la page.', true);
    window.npOpenMjNpcs({request, npcId, placeKey, active:() => active(p), onChange:() => refresh(p, true)});
  }

  function worldWarnings(warnings, title = 'Cohérence à vérifier · privé') {
    const alert = create('div', null, 'mj-place-alert');
    alert.append(create('strong', title));
    for (const warning of warnings) alert.append(create('p', warning));
    return alert;
  }

  function sceneWorld(p, main, world) {
    const {facts = [], name, placeKey, warnings = [], note, stale} = world;
    const details = create('details', null, 'mj-scene-world');
    details.open = Boolean(stale);
    const summary = create('summary');
    summary.append(create('span','Monde'), create('strong', name),
      create('small', facts.length ? amount(facts.length, 'fait en contexte', 'faits en contexte') : 'Aucun fait en contexte'));
    details.append(summary);
    if (note) details.append(create('p', note, 'mj-prose'));
    if (facts.length) {
      const list = create('ul');
      list.tabIndex = 0;
      list.setAttribute('aria-label','Faits du lieu liés à cette scène · ' + name);
      for (const fact of facts) {
        const row = create('li');
        row.append(create('strong', fact.topic), create('p', fact.text));
        list.append(row);
      }
      details.append(list);
    }
    const links = create('div', null, 'mj-place-links');
    links.append(button('Ouvrir la fiche du lieu', () => openWorld(p, placeKey), 'mj-link'));
    if (world.npcs) links.append(button('PNJ du lieu', () => openNpcs(p, null, placeKey), 'mj-link'));
    details.append(links);
    main.append(details);
    if (world.npcs?.length) sceneNpcs(p, main, world);
    if (warnings.length) main.append(worldWarnings(warnings));
    if (world.npcWarnings?.length) main.append(worldWarnings(world.npcWarnings, 'PNJ à vérifier · privé'));
  }

  const npcLife = {alive:'En vie',wounded:'Blessure',missing:'Disparition',dead:'Décès'};
  const npcKnowledge = {observed:'Observation', reported:'Récit reçu', belief:'Croyance', lie:'Mensonge', promise:'Engagement'};
  function sceneNpcs(p, main, {npcs, npcStale, placeKey}) {
    const details = create('details', null, 'mj-scene-npcs');
    details.open = Boolean(npcStale);
    const summary = create('summary');
    const first = npcs[0];
    const label = npcs.length > 1 ? first.name + ' et ' + amount(npcs.length - 1,'autre','autres') : first.name;
    summary.append(create('span','PNJ'), create('strong', label),
      create('small', npcStale ? 'À réexaminer' : (npcs.length === 1 && first.role) || 'En scène'));
    const list = create('ul');
    list.tabIndex = 0;
    list.setAttribute('aria-label','PNJ retenus par le Veilleur');
    for (const npc of npcs) {
      const row = create('li');
      const profile = [npc.role, npc.life !== 'alive' && npcLife[npc.life], npc.locked && 'Fiche verrouillée'];
      if (npcs.length > 1) row.append(create('h3', npc.name));
      if (npcs.length === 1) profile.shift();
      if (profile.some(Boolean)) row.append(create('p', profile.filter(Boolean).join(' · '), 'mj-note'));
      function line(title, text) {
        if (!text) return;
        const paragraph = create('p');
        paragraph.append(create('strong',title), document.createTextNode(text));
        row.append(paragraph);
      }
      for (const rel of npc.relations || []) {
        if (rel.reason) line(rel.name + ' · ' + rel.stance, rel.reason);
        else line(rel.name,rel.stance);
      }
      for (const m of npc.memories || []) line(npcKnowledge[m.kind] || 'Souvenir', m.text);
      line('Voix', npc.voice);
      line('Objectif', npc.goal);
      line('Indice autorisé', npc.hint);
      row.append(button('Ouvrir la fiche de ' + npc.name, () => openNpcs(p, npc.id, placeKey), 'mj-link'));
      list.append(row);
    }
    details.append(summary, list);
    main.append(details);
  }

  function detailView(p) {
    const {detail, draft} = p;
    detail.replaceChildren();
    p.editor = p.controls = p.updateVariant = null;
    if (!draft) return;
    if (p.monitor) {
      if (visibleInLog(draft)) logDetail(p,draft);
      return;
    }
    const main = create('section', null, 'mj-main');
    const heading = create('div', null, 'mj-scene-title');
    const name = create('h2', channel(draft));
    name.tabIndex = -1;
    heading.append(name, create('span', statusLabel(draft), 'mj-state'));
    main.append(heading);
    appendGroup(main, draft, name);
    const meta = create('div', null, 'mj-meta');
    if (draft.automatic) {
      meta.append(create('span', draft.automatic.autonomous === true ? 'MJ autonome' : 'Détection automatique','mj-origin'),
        create('span',amount(draft.automatic.messageCount,'message RP','messages RP')),
        create('time','Dernier RP le ' + date(draft.automatic.lastAt || draft.createdAt)));
    } else meta.append(create('time', date(draft.createdAt)));
    const jump = discordLink(draft, draft.messageId, draft.messageId ? 'Voir la réponse sur Discord' : 'Ouvrir le salon Discord');
    if (jump) meta.append(jump);
    main.append(meta);
    if (!p.demo && draft.world) sceneWorld(p, main, draft.world);
    if (draft.automatic) {
      main.dataset.stage = stage(draft);
      if (draft.status === 'ready' && !draft.outdated) {
        const note = create('div',null,'mj-instruction mj-advice');
        note.append(create('h3',draft.automatic.reason ? 'Repère du Veilleur · privé' : 'À relire avant envoi'),
          create('p',draft.automatic.reason || 'Ce brouillon reste privé. Vérifie le passage et ses effets avant de le publier sur Discord.'));
        main.append(note);
      }
    }
    if (draft.recognition) {
      const summary = awardSummary(draft);
      summary.append(button('Voir le dossier · ' + draft.recognition.displayName,
        () => openDossier(p, draft.recognition.playerId, true), 'mj-link'));
      main.append(summary);
      main.classList.add('mj-award-draft');
    }
    if (draft.instruction) {
      const instruction = create('div', null, 'mj-instruction');
      instruction.append(create('h3', 'Consigne de l’admin'), create('p', draft.instruction, 'mj-prose'));
      main.append(instruction);
    }
    const waiting = draft.status === 'waiting';
    if (waiting && draft.error) {
      const advice = create('div', null, 'mj-instruction mj-advice');
      advice.append(create('h3', 'Conseil du MJ'), create('p', draft.error, 'mj-prose'));
      main.append(advice);
    } else if (draft.error) main.append(create('p', draft.error, 'mj-warning'));
    if (!draft.error && hints[draft.status]) main.append(create('p', hints[draft.status], 'mj-prose'));
    if (draft.outdated && draft.world?.stale && ['ready','failed'].includes(draft.status)) {
      const retry = button('Réexaminer la scène', () => {
        if (p.draft !== draft || p.stale) return;
        if (draft.text && !window.confirm('Le Veilleur va remplacer ce brouillon en tenant compte du lieu et des PNJ. As-tu conservé le texte que tu souhaites garder ?')) return;
        change(p, 'retry');
      });
      retry.disabled = !p.configuration.ai || !(p.configuration.discord || (draft.automatic && p.configuration.tracking?.enabled));
      const info = create('div', null, 'mj-place-alert');
      info.append(create('strong', draft.world.npcStale ? 'Les PNJ de cette scène ont changé' : 'Le lieu a changé depuis la préparation'),
        create('p', 'L’envoi est bloqué. Copie les passages à conserver avant de demander au Veilleur un nouveau brouillon.'), retry);
      main.append(info);
    } else if (draft.outdated && draft.world?.stale) {
      main.append(create('p', draft.world.npcStale ? 'Les PNJ ont changé depuis la mise en suspens de cette scène.' :
        'Les faits du lieu ont changé depuis la mise en suspens de cette scène.', 'mj-warning'));
    } else if (draft.outdated) main.append(create('p', draft.automatic
      ? 'Cette scène a changé ou son suivi a été interrompu. Consulte les derniers messages et la file des scènes avant de poursuivre.'
      : 'Une autre réponse a été envoyée ou reste à vérifier dans ce salon. Consulte Discord avant de relancer /mj.', 'mj-warning'));
    if (draft.status === 'ready' && !draft.outdated) {
      editorView(p, main);
    } else {
      if (!waiting && draft.text) main.append(create('h3', 'Réponse du MJ'), create('p', draft.text, 'mj-prose mj-preview'));
      if (draft.status === 'failed' && !draft.outdated) {
        const retry = button('Relancer la préparation', () => change(p, 'retry'));
        retry.disabled = !p.configuration.ai || !(p.configuration.discord || (draft.automatic && p.configuration.tracking?.enabled));
        main.append(retry);
      }
      if (!inHistory(draft) && (waiting || draft.status === 'failed' || draft.outdated)) main.append(button('Archiver', () => reviewDialog(p, 'archive'), 'mj-link'));
    }
    detail.append(main);
    showSources(p, draft);
  }

  function conflict(p) {
    if (p.stale) return;
    p.stale = true;
    p.controls?.();
    const reload = button('Recharger le brouillon', () => select(p, p.draft.id));
    const editor = p.editor;
    if (!editor || !(p.draft.automatic || p.draft.world)) {
      p.detail.querySelector('.mj-main').append(reload);
      return;
    }
    // Le texte reste sélectionnable même après l'archivage du brouillon.
    const main = p.detail.querySelector('.mj-main');
    main.dataset.stage = 'issue';
    main.querySelector('.mj-state').textContent = 'Envoi bloqué';
    main.querySelector('.mj-advice')?.replaceChildren(create('h3','Brouillon modifié'),
      create('p','Copie ton texte avant de recharger la scène. Les changements locaux ne seront pas enregistrés.'));
    const recovery = create('div',null,'mj-actions mj-recovery');
    const result = create('span');
    result.setAttribute('role','status');
    const copy = button('Copier mon texte', async () => {
      const text = editor.value;
      try {
        await navigator.clipboard.writeText(text);
        if (editor.value === text) result.textContent = 'Texte copié';
      } catch {
        if (!active(p) || p.editor !== editor) return;
        editor.focus();
        editor.select();
        result.textContent = 'Texte sélectionné. Utilise la commande Copier de ton appareil.';
      }
    },'mj-button mj-primary');
    editor.addEventListener('input', () => { result.textContent = ''; });
    recovery.append(copy, reload, result);
    editor.after(recovery);
  }

  async function select(p, id, focus = false) {
    if (!active(p) || p.writing || !allowChange(p)) return;
    if (p.monitor && !p.rows.some(row=>row.id===id && visibleInLog(row))) return;
    const sequence = ++p.sequence;
    p.selected = id;
    p.stale = false;
    p.draft = null;
    clearTimeout(timer);
    detailView(p);
    renderRows(p);
    feedback(p, p.monitor ? 'Chargement de l’historique…' : 'Chargement du brouillon…');
    try {
      const {draft} = await request('get', {id});
      if (!active(p) || p.sequence !== sequence) return;
      if (p.monitor && !visibleInLog(draft)) {
        p.selected = null;
        feedback(p,'Cette entrée n’est plus disponible.');
        return;
      }
      p.draft = draft;
      if (!p.monitor) p.past = inHistory(draft);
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

  function canPoll(p) {
    return active(p) && !p.demo && !document.hidden && navigator.onLine !== false &&
      p.layout.closest('.tab-content')?.classList.contains('active');
  }

  function poll(p) {
    clearTimeout(timer);
    if (!canPoll(p)) return;
    const pending = p.rows.some(row => ['queued','generating','sending'].includes(row.status));
    const live = pending || p.configuration.tracking?.enabled;
    if (!live && !p.configuration.discord && !p.readFailed) return;
    timer = setTimeout(() => refresh(p, true), live && !p.readFailed ? 5000 : 30000);
  }

  function sameDraft(a, b) {
    return a.id === b.id && a.revision === b.revision && Boolean(a.outdated) === Boolean(b.outdated) &&
      a.world?.placeKey === b.world?.placeKey && a.world?.version === b.world?.version && a.world?.stale === b.world?.stale &&
      Boolean(a.world?.npcStale) === Boolean(b.world?.npcStale);
  }

  function refreshLog(p, drafts, quiet) {
    const records = drafts.filter(visibleInLog).sort((a,b)=>
      Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt));
    const current = records.find(row=>row.id === p.selected);
    p.rows = records;
    if (!current) {
      p.selected = p.draft = null;
      p.detail.replaceChildren();
    } else if (current.status !== 'sent') p.past = false;
    if (!records.some(incident)) p.past = true;
    if (!records.some(row=>row.status==='sent')) p.past = false;
    p.layout.hidden = false;
    p.layout.classList.toggle('mj-first',!records.length);
    renderRows(p, !quiet);
    if (!records.length) {
      const empty = create('section',null,'mj-log-empty');
      empty.append(create('h2','Aucune réponse publiée'),
        create('p','Les arbitrages de NP apparaîtront ici après leur envoi sur Discord.'));
      p.detail.replaceChildren(empty);
      feedback(p,'');
      return;
    }
    if (quiet && current && p.draft && sameDraft(current,p.draft)) return;
    const next = current?.id || p.list.querySelector('button')?.dataset.id;
    if (next) return select(p,next);
    feedback(p,'');
  }

  async function refresh(p, quiet = false) {
    if (!active(p) || p.demo || p.writing || p.loading) return;
    if (quiet && !canPoll(p)) return;
    const sequence = p.sequence;
    const autonomyRevision = p.autonomyRevision;
    p.loading = true;
    p.refresh.disabled = true;
    try {
      const {drafts, configuration} = await request('list');
      if (!active(p) || p.sequence !== sequence) return;
      if (autonomyRevision !== p.autonomyRevision && configuration.tracking) {
        configuration.tracking.autonomous = p.configuration.tracking?.autonomous === true;
      }
      p.readFailed = false;
      p.configuration = configuration;
      const changedMode = p.monitor !== (configuration.tracking?.autonomous === true);
      setMonitor(p,configuration.tracking?.autonomous === true);
      configurationView(p);
      if (p.monitor) {
        await refreshLog(p,drafts,quiet);
        return;
      }
      if (drafts.some(row => row.automatic)) drafts.sort((a,b) => priority(a) - priority(b));
      const unchanged = drafts.length === p.rows.length && drafts.every((row, i) => sameDraft(p.rows[i], row));
      if ((!p.rows.length || changedMode) && !p.selected && drafts.length) p.past = drafts.every(inHistory);
      const current = drafts.find(row => row.id === p.selected);
      if (p.stage && current && p.draft && stage(p.draft) === p.stage && stage(current) !== p.stage) p.stage = null;
      p.rows = drafts;
      p.layout.hidden = false;
      p.layout.classList.toggle('mj-first', !drafts.length && !p.selected);
      if (!quiet || !unchanged || changedMode) renderRows(p);
      else renderWatch(p, drafts.filter(row => !inHistory(row)));
      const target = p.selected || drafts.find(row => inHistory(row) === p.past)?.id;
      if (!target) {
        if (drafts.length) p.detail.replaceChildren();
        else if (!p.layout.querySelector('.mj-welcome')) emptyView(p);
        feedback(p, '');
        return;
      }
      if (p.draft && current && !sameDraft(current, p.draft)) {
        if (p.stale || dirty(p) || p.detail.querySelector('details.mj-rewrite[open],dialog[open]')) {
          p.detail.querySelector('dialog[open]')?.close();
          if (!p.stale) conflict(p);
          feedback(p, current.world?.npcStale ? 'Les PNJ de la scène ont changé. Copie ton texte puis recharge le brouillon pour le réexaminer.'
            : current.world?.stale ? 'La mémoire du lieu a changé. Copie ton texte puis recharge le brouillon pour le réexaminer.'
            : p.draft.automatic && (current.outdated || current.status === 'archived')
            ? 'La scène a évolué. L’envoi est bloqué. Copie ton texte avant de changer de scène.'
            : 'Ce brouillon a changé. Copie tes modifications avant de recharger.', true);
          return;
        }
        // A new RP turn can retire the selected automatic draft. Keep the
        // reviewer in the active queue and respect the current search.
        if (p.draft.automatic && !p.past && current.status === 'archived') {
          const visible = new Set(Array.from(p.list.querySelectorAll('.mj-item'), item => item.dataset.id));
          const next = drafts.find(row => visible.has(row.id) && row.channelId === current.channelId && row.automatic)
            || drafts.find(row => visible.has(row.id));
          if (next) await select(p, next.id);
          else {
            p.selected = p.draft = null;
            detailView(p);
            feedback(p,'La scène précédente a rejoint l’historique.');
          }
          return;
        }
      } else if (p.draft && (quiet || dirty(p) || p.detail.querySelector('details.mj-rewrite[open],dialog[open]'))) {
        return;
      }
      await select(p, target);
    } catch (error) {
      if (active(p) && p.sequence === sequence) {
        p.readFailed = true;
        feedback(p, error.message, true);
      }
    } finally {
      if (active(p)) {
        p.loading = false;
        p.refresh.disabled = p.writing;
        poll(p);
      }
    }
  }

  async function change(p, action, effects, world, game) {
    if (!active(p) || p.monitor || p.writing || p.stale || !p.draft) return;
    const draft = p.draft;
    const params = {id:draft.id, revision:draft.revision};
    if (action === 'publish' && !p.demo && draft.world) {
      if (draft.world.stale || !world?.ticket) return;
      params.world = world;
    }
    if (action === 'publish' && !p.demo && draft.hasLinkedActors === true) {
      if (!Array.isArray(effects)) return;
      params.effects = effects;
      if (game) params.game = game;
    }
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
      if (sent && p.draft.recognition && !p.draft.error) {
        message += ' Fiche mise à jour · ' + p.draft.recognition.displayName + ' · ' + p.draft.recognition.title + '.';
      }
      if (sent && p.draft.error) message += ' Vérifie les avertissements de la scène.';
      feedback(p, message, Boolean(sent && p.draft.error));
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
    const {ai, discord, missing = [], models, tracking, worldPending, npcPending} = p.configuration;
    for (const [shortcut, badge, pending] of [[p.world, p.worldCount, worldPending], [p.npcs, p.npcCount, npcPending]]) {
      const visible = Number.isInteger(pending) && pending > 0;
      badge.hidden = !visible;
      badge.textContent = visible ? (pending > 99 ? '99+' : pending) : '';
      badge.title = visible ? amount(pending, 'proposition en attente', 'propositions en attente') : '';
      shortcut.setAttribute('aria-description', badge.title || shortcut.title);
    }
    const incomplete = !ai || (!discord && !tracking?.enabled);
    const admin = roleKey(CU) === 'admin';
    const key = JSON.stringify([admin, ai, discord, missing, models, tracking?.enabled,p.monitor]);
    if (p.configKey === key) return;
    p.configKey = key;
    p.config.replaceChildren();
    if (!admin) {
      if (incomplete) p.config.append(create('p', 'Un administrateur doit connecter Discord et l’IA pour activer les scènes.', 'mj-note'));
      return;
    }
    const setup = create('details', null, 'mj-setup');
    setup.append(create('summary', incomplete ? 'Terminer la configuration' : 'Réglages Discord et IA'));
    if (models) {
      const roles = create('ul');
      if (p.monitor) roles.append(create('li', models.analysis + ' · Arbitrage des gestes'));
      else roles.append(create('li', models.analysis + ' · Analyse et mémoire des personnages'),
        create('li', models.narration + ' · Narration et variantes du Veilleur'));
      setup.append(roles);
    }
    if (missing.length && (!p.monitor || incomplete)) {
      setup.append(create('p', !p.monitor && !discord && tracking?.enabled ? 'Pour utiliser aussi la commande /mj, complète ces variables dans Netlify.' :
        'Variables de production à renseigner ou corriger dans Netlify'));
      const keys = create('ul');
      for (const name of missing) keys.append(create('li', name));
      setup.append(keys, link('Ouvrir les variables Netlify', 'https://app.netlify.com/projects/nuages-polaires/configuration/env'));
    }
    if (p.monitor) {
      setup.append(link('Guide de configuration', 'https://github.com/AshaiiTV/NuagesPolaires/blob/main/docs/panel-mj.md'));
      p.config.append(setup);
      return;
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
    pages.reset();
    clearTimeout(timer);
    panel = null;
    document.getElementById('p-mj-panel')?.replaceChildren();
  };

  function getPanel() {
    if (window.__logoutBusy || !window.CU || !['admin','mj'].includes(roleKey(CU))) return;
    if (panel) return panel;
    const root = document.getElementById('p-mj-panel');
    const requested = new URLSearchParams(location.search).get('brouillon');
    const selected = /^\d{17,20}$/.test(requested) ? requested : null;
    const p = panel = {root, rows:[], selected, configuration:{}, sequence:0, past:false};
    const heading = create('header', null, 'mj-header');
    p.refresh = button('Actualiser', () => refresh(p));
    // Les libellés accessibles distinguent les faits du dossier des souvenirs de narration.
    const tools = p.tools = create('div', null, 'mj-shortcuts');
    tools.hidden = true;
    tools.setAttribute('role','group');
    tools.setAttribute('aria-label','Outils de la partie');
    const dossier = settings => openDossier(p, gpid(p.lastDossierId)?.id || gpid(getViewPid())?.id,false,settings);
    p.dossiers = button('Dossiers', () => dossier(false), 'mj-button mj-open-dossiers');
    p.dossiers.setAttribute('aria-label','Dossiers des personnages');
    p.dossiers.title = 'Consulter les faits de jeu et la Résonance du Serment de chaque personnage';
    const memories = p.memories = button('Mémoire', () => openMemories(p), 'mj-button mj-open-memory');
    memories.setAttribute('aria-label','Mémoire des personnages');
    memories.title = 'Choisir les souvenirs utilisés dans les réponses du MJ';
    p.dossiers.append(create('small','Faits et résonance'));
    memories.append(create('small','Souvenirs'));
    p.world = button('Monde', () => openWorld(p), 'mj-button mj-open-world');
    p.world.setAttribute('aria-label','Mémoire du monde');
    p.world.title = 'Consulter les lieux, les faits connus et leurs conséquences';
    const globe = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    globe.setAttribute('viewBox','0 0 24 24');
    globe.setAttribute('aria-hidden','true');
    globe.innerHTML = '<g fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4" ry="9.5"/><path d="M2.5 12h19"/></g>';
    p.world.prepend(globe);
    p.worldCount = create('span', null, 'mj-world-count');
    p.worldCount.hidden = true;
    p.world.append(create('small','Lieux et faits'), p.worldCount);
    p.npcs = button('PNJ', () => openNpcs(p), 'mj-button mj-open-npcs');
    p.npcs.setAttribute('aria-label','Registre des PNJ');
    p.npcs.title = 'Retrouver les personnages non joueurs, leurs relations et leurs souvenirs';
    const people = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    people.setAttribute('viewBox','0 0 24 24');
    people.setAttribute('aria-hidden','true');
    people.innerHTML = '<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="9" cy="8" r="4"/><path d="M2 20c0-3.8 3.1-6 7-6s7 2.2 7 6M15.5 4.5a3.7 3.7 0 0 1 0 7.3M17 14.5c2.8.6 4.8 2.6 4.8 5.5"/></g>';
    p.npcs.prepend(people);
    p.npcCount = create('span', null, 'mj-npc-count');
    p.npcCount.hidden = true;
    p.npcs.append(create('small','Relations et voix'), p.npcCount);
    p.follow = button('Suivi Discord', () => dossier(true),'mj-button mj-follow-discord');
    const followIcon = document.createElementNS('http://www.w3.org/2000/svg','svg');
    followIcon.setAttribute('viewBox','0 0 24 24');
    followIcon.setAttribute('aria-hidden','true');
    followIcon.innerHTML = '<path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 4a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2"/>';
    p.follow.prepend(followIcon);
    p.follow.append(create('small','Salons et liaisons'));
    p.follow.setAttribute('aria-label','Suivi Discord');
    p.follow.title = 'Vérifier les salons suivis et les personnages liés à Discord';
    tools.append(p.dossiers,memories,p.world,p.npcs);
    heading.append(create('h1', 'Suivi NP'), p.refresh, tools);
    if (roleKey(CU) === 'admin') {
      const studio = link('Annonces', './assets/annonces/index.html');
      studio.setAttribute('aria-label', 'NP · Annonces');
      studio.title = 'Ouvrir le studio d’annonces Discord dans un nouvel onglet';
      studio.className = 'mj-button mj-horibot';
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('viewBox','0 0 24 24');
      icon.setAttribute('aria-hidden','true');
      icon.innerHTML = '<path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M3 9h6l11-5v16L9 15H3z M9 9v6l2 6H7l-2-6"/>';
      studio.prepend(icon);
      studio.append(create('small','Discord'));
      p.studio = studio;
      tools.append(studio);
    }
    p.config = create('div', null, 'mj-config');
    p.trial = create('div', null, 'mj-trial');
    p.trial.append(create('strong', 'Scène d’essai'), create('span', 'Simulation locale, sans publication sur Discord.'), button('Quitter l’essai', () => endSample(p), 'mj-link'));
    p.trial.hidden = true;
    p.status = create('p', 'Chargement du suivi…', 'mj-status');
    p.status.setAttribute('role','status');
    p.watch = watchView(p);
    p.watch.hidden = true;
    p.layout = create('div', null, 'mj-layout');
    p.layout.hidden = true;
    p.detail = create('section', null, 'mj-detail');
    p.layout.append(sidebar(p), p.detail);
    root.replaceChildren(heading, p.trial, p.watch, p.status, p.layout, p.config);
    return p;
  }

  window.renderMjPanel = function () {
    const p = getPanel();
    if (p) refresh(p);
  };

  // Le registre ouvre uniquement le dossier, sans charger les brouillons du panel.
  window.npOpenPlayerDossier = function (playerId) {
    if (!document.querySelector('#joueurs.active') || document.querySelector('dialog[open]')) return;
    const p = getPanel();
    if (!p || !gpid(playerId)) return;
    if (p.demo) return notif('Quitte la scène d’essai dans Suivi NP pour consulter les dossiers.', 'inf');
    const page = openDossier(p, playerId);
    page?.addEventListener('mj-return', () => {
      if (!active(p) || !document.querySelector('#joueurs.active')) return;
      // Une actualisation du registre peut avoir remplacé le bouton d’origine.
      const target = document.getElementById('pr-' + playerId)?.querySelector('.player-dossier');
      (target || document.getElementById('players-search-input'))?.focus({preventScroll:true});
    }, {once:true});
  };

  function resumeWatch() {
    clearTimeout(timer);
    if (panel && canPoll(panel)) refresh(panel, true);
  }
  document.addEventListener('visibilitychange', resumeWatch);
  window.addEventListener('online', resumeWatch);
  window.addEventListener('offline', resumeWatch);
  window.addEventListener('beforeunload', event => {
    if (!panel || panel.demo || (!dirty(panel) && !panel.pausedEdit)) return;
    event.preventDefault();
    event.returnValue = true;
  });
})();
