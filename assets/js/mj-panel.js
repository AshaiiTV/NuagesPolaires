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
    generating: 'L’IA prépare une réponse pour cette scène.',
    sending: 'Discord reçoit la réponse validée.',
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

  function showSources(detail, draft) {
    const sources = draft.sources || [];
    if (!sources.length) return;
    const context = create('aside', null, 'mj-context');
    context.append(create('h3', 'Contexte de la scène'));
    const groups = [
      ['message', 'Messages du RP'], ['character', 'Fiches de personnage'], ['previous', 'Dernière réponse du MJ']
    ];
    for (const [kind, title] of groups) {
      const entries = sources.filter(source => source.kind === kind);
      if (!entries.length) continue;
      const section = create('details', null, 'mj-sources');
      section.open = kind === 'message' && entries.length <= 4;
      section.append(create('summary', kind === 'previous' ? title : title + ' (' + entries.length + ')'));
      const list = create('ul');
      for (const source of entries) {
        const item = create('li');
        const jump = kind === 'message' && discordLink(draft, source.id, source.label);
        const author = create('strong');
        author.append(jump || source.label);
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
    detail.append(context);
  }

  function sampleScene() {
    return {
      id:'essai', channelName:'le-phare', status:'ready', revision:1, createdAt:new Date().toISOString(),
      instruction:'Fais réagir le phare à la lanterne d’Iris. Laisse au groupe le choix de traverser.',
      text:'La lanterne d’Iris vacille. Sur l’autre rive, le phare lui répond par trois éclats brefs, avec la même hésitation entre le deuxième et le troisième.\n\nAu pied de la jetée, une corde se tend sous la glace. Un petit bac remonte lentement vers vous, vide. Sur son banc, la neige a gardé l’empreinte de deux mains.',
      sources:[
        {kind:'message', label:'Iris', excerpt:'Je lève la lanterne et j’en couvre la flamme trois fois, comme au port.', reason:'Le signal d’Iris donne son rythme aux éclats du phare.'},
        {kind:'message', label:'Nils', excerpt:'Je me penche au bord de la jetée. Est-ce qu’il reste un moyen de traverser ?'},
        {kind:'character', label:'Iris', excerpt:'Serment Mizu · Niveau 4 · 18 PV sur 24'},
        {kind:'character', label:'Nils', excerpt:'Serment Hikari · Niveau 3 · 16 PV sur 20'},
        {kind:'previous', label:'MJ', excerpt:'Depuis le départ du dernier passeur, le phare de l’autre rive est éteint.'}
      ]
    };
  }

  function startSample(p) {
    if (!active(p) || p.writing || !allowChange(p)) return;
    p.sequence++;
    clearTimeout(timer);
    p.demo = true;
    p.draft = sampleScene();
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
    welcome.append(create('h2', incomplete ? 'Préparer une première scène' : 'La prochaine scène commence sur Discord'));
    const copy = incomplete
      ? 'Découvre le travail de relecture avec une scène fictive. Tu peux modifier la réponse et simuler l’envoi sans appeler l’IA ni contacter Discord.'
      : 'Lance /mj dans un salon de jeu. Tu recevras un lien privé vers la réponse à relire ici.';
    welcome.append(create('p', copy), button('Essayer une scène', () => startSample(p), 'mj-button mj-primary'));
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
    showSources(detail, draft);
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
    const {ai, discord, missing = []} = p.configuration;
    const incomplete = !ai || !discord;
    const admin = roleKey(CU) === 'admin';
    const key = JSON.stringify([admin, ai, discord, missing]);
    if (p.configKey === key) return;
    p.configKey = key;
    p.config.replaceChildren();
    if (!admin) {
      if (incomplete) p.config.append(create('p', 'Un administrateur doit terminer la connexion du panel pour préparer les scènes Discord.', 'mj-note'));
      return;
    }
    const setup = create('details', null, 'mj-setup');
    setup.append(create('summary', incomplete ? 'Terminer la configuration' : 'Réglages Discord et IA'));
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
    heading.append(create('h1', 'Panel MJ'), p.refresh);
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
