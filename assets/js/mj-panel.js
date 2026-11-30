/* Brouillons privés du maître de jeu. Le contenu de la scène reste en mémoire. */
(function () {
  'use strict';

  const statuses = {
    queued: 'En attente', generating: 'En préparation', ready: 'À relire',
    failed: 'Préparation interrompue', sending: 'Envoi en cours', sent: 'Envoyé', uncertain: 'Envoi à vérifier'
  };
  const hints = {
    queued: 'La commande a été reçue. Le brouillon apparaîtra ici après sa préparation.',
    generating: 'L’IA prépare une réponse pour cette scène.',
    sending: 'Le message validé est en cours de transmission à Discord.',
    uncertain: 'Vérifie le salon Discord avant toute nouvelle intervention. La réception du message reste à confirmer.'
  };
  let panel = null;
  let timer;

  function create(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function button(label, fn) {
    const el = create('button', label, 'btn');
    el.type = 'button';
    el.addEventListener('click', fn);
    return el;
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

  async function request(action, params) {
    const result = await _jsonPost('/.netlify/functions/mj-panel', {action, ...params}, {silent:true});
    if (result.ok !== true) {
      const error = new Error(result.error || 'Le serveur du compagnon est indisponible.');
      error.status = result.status;
      throw error;
    }
    return result;
  }

  function writeStatus(p, message) {
    p.status.textContent = message;
  }

  function dirty(p) {
    return p.draft && p.editor && p.editor.value !== p.draft.text;
  }

  function listView(p) {
    p.list.replaceChildren();
    if (p.rows.length === 0) {
      p.list.append(create('p', 'Aucun brouillon. Un admin peut lancer /mj dans le salon RP sur Discord.', 'mj-empty'));
    }
    for (const draft of p.rows) {
      const item = button('', () => select(p, draft.id));
      item.className = 'mj-item';
      item.disabled = p.writing;
      item.setAttribute('aria-pressed', String(draft.id === p.selected));
      item.append(create('strong', channel(draft)), create('span', statuses[draft.status] || draft.status), create('small', date(draft.createdAt)));
      p.list.append(item);
    }
  }

  function discordLink(draft, messageId, label) {
    const ids = [draft.guildId, draft.channelId];
    if (messageId) ids.push(messageId);
    if (!ids.every(id => typeof id === 'string' && /^\d{17,20}$/.test(id))) return null;
    const link = create('a', label);
    link.href = 'https://discord.com/channels/' + ids.join('/');
    link.rel = 'noopener noreferrer';
    link.target = '_blank';
    return link;
  }

  function showSources(detail, draft) {
    const sources = draft.sources || [];
    if (!sources.length) return;
    const groups = [
      ['previous', 'Continuité de la scène'], ['message', 'Messages du RP'], ['character', 'Fiches de personnage']
    ];
    for (const [kind, title] of groups) {
      const entries = sources.filter(source => source.kind === kind);
      if (!entries.length) continue;
      const section = create('details', null, 'mj-sources');
      section.append(create('summary', title + ' (' + entries.length + ')'));
      const list = create('ul');
      for (const source of entries) {
        const item = create('li');
        item.append(create('strong', source.label), create('p', source.excerpt));
        if (source.reason) item.append(create('p', source.reason, 'mj-source-note'));
        if (kind === 'message') {
          const link = discordLink(draft, source.id, 'Ouvrir le message sur Discord');
          if (link) item.append(link);
        }
        list.append(item);
      }
      section.append(list);
      detail.append(section);
    }
  }

  function detailView(p) {
    const detail = p.detail;
    const draft = p.draft;
    detail.replaceChildren();
    p.editor = null;
    if (!draft) return;
    detail.append(create('h2', channel(draft)), create('p', (statuses[draft.status] || draft.status) + ' · ' + date(draft.createdAt), 'mj-meta'));
    if (draft.instruction) detail.append(create('h3', 'Consigne de l’admin'), create('p', draft.instruction, 'mj-prose'));
    if (draft.error) detail.append(create('p', draft.error, 'mj-warning'));
    if (hints[draft.status]) detail.append(create('p', hints[draft.status], 'mj-prose'));

    if (draft.status === 'ready') {
      const label = create('label', 'Réponse du MJ');
      label.htmlFor = 'mj-response';
      const editor = create('textarea');
      editor.id = 'mj-response';
      editor.maxLength = 2000;
      editor.rows = 7;
      editor.value = draft.text || '';
      p.editor = editor;
      const count = create('small', null, 'mj-count');
      const actions = create('div', null, 'mj-actions');
      const save = button('Enregistrer le brouillon', () => change(p, 'save'));
      const publish = button('Valider et envoyer sur Discord', () => change(p, 'publish'));
      publish.classList.add('mj-publish');
      function updateControls() {
        count.textContent = editor.value.length + ' / 2 000 caractères';
        const invalid = !editor.value.trim() || editor.value.length > 2000;
        save.disabled = invalid || !dirty(p) || p.writing || p.stale;
        publish.disabled = invalid || p.writing || p.stale || p.configuration.discord === false;
      }
      editor.addEventListener('input', updateControls);
      updateControls();
      actions.append(save, publish);
      detail.append(label, editor, count, actions);
    } else {
      if (draft.text) detail.append(create('h3', 'Réponse du MJ'), create('p', draft.text, 'mj-prose'));
      if (draft.status === 'failed') {
        const retry = button('Relancer la préparation', () => change(p, 'retry'));
        retry.disabled = p.configuration.ai === false || p.configuration.discord === false;
        detail.append(retry);
      }
    }
    if (draft.status === 'sent' || draft.status === 'uncertain') {
      const link = discordLink(draft, draft.messageId, draft.messageId ? 'Voir la réponse sur Discord' : 'Ouvrir le salon Discord');
      if (link) detail.append(link);
    }
    showSources(detail, draft);
  }

  function poll(p) {
    clearTimeout(timer);
    if (!active(p) || !p.draft || !['queued','generating','sending'].includes(p.draft.status)) return;
    timer = setTimeout(() => {
      if (active(p) && document.getElementById('panel-mj').classList.contains('active') && !document.hidden) refresh(p);
    }, 5000);
  }

  async function select(p, id) {
    if (!active(p) || p.writing) return;
    if (dirty(p) && !window.confirm('Abandonner les modifications de ce brouillon et charger la version enregistrée ?')) return;
    const sequence = ++p.sequence;
    p.selected = id;
    p.stale = false;
    p.draft = null;
    clearTimeout(timer);
    detailView(p);
    listView(p);
    writeStatus(p, 'Chargement du brouillon…');
    try {
      const {draft} = await request('get', {id});
      if (!active(p) || p.sequence !== sequence) return;
      p.draft = draft;
      detailView(p);
      writeStatus(p, '');
      poll(p);
    } catch (error) {
      if (active(p) && p.sequence === sequence) writeStatus(p, error.message);
    }
  }

  function configurationView(p) {
    const missing = [];
    if (p.configuration.ai === false) missing.push('la génération IA');
    if (p.configuration.discord === false) missing.push('la connexion Discord');
    p.config.replaceChildren();
    if (missing.length) {
      p.config.append(create('p', 'Configuration à terminer pour ' + missing.join(' et ') + '.', 'mj-warning'));
    }
    if (roleKey(CU) !== 'admin') return;
    if (missing.length) {
      const guide = create('a', 'Ouvrir le guide de configuration');
      guide.href = 'https://github.com/AshaiiTV/NuagesPolaires/blob/main/docs/panel-mj.md';
      guide.target = '_blank';
      guide.rel = 'noopener noreferrer';
      p.config.append(guide);
    }
    const register = button('Enregistrer /mj sur Discord', async () => {
      if (p.registering || !active(p)) return;
      p.registering = true;
      register.disabled = true;
      try {
        await request('register');
        if (active(p)) writeStatus(p, 'La commande /mj est enregistrée sur le serveur Discord.');
      } catch (error) {
        if (active(p)) writeStatus(p, error.message);
      } finally {
        p.registering = false;
        if (active(p)) configurationView(p);
      }
    });
    register.disabled = p.configuration.discord !== true || Boolean(p.registering);
    p.config.append(register);
  }

  async function refresh(p) {
    if (!active(p) || p.writing || p.loading) return;
    const sequence = p.sequence;
    p.loading = true;
    p.refresh.disabled = true;
    try {
      const {drafts, configuration = {}} = await request('list');
      if (!active(p) || p.sequence !== sequence) return;
      p.rows = drafts;
      p.configuration = configuration;
      configurationView(p);
      listView(p);
      const target = p.selected || p.rows[0]?.id;
      if (target && !dirty(p)) await select(p, target);
      else if (!dirty(p)) writeStatus(p, '');
    } catch (error) {
      if (active(p) && p.sequence === sequence) writeStatus(p, error.message);
    } finally {
      if (active(p)) {
        p.loading = false;
        p.refresh.disabled = p.writing;
      }
    }
  }

  async function change(p, action) {
    if (!active(p) || p.writing || p.stale || !p.draft) return;
    const draft = p.draft;
    const params = {id:draft.id, revision:draft.revision};
    if (action !== 'retry') {
      params.text = p.editor.value;
      if (!params.text.trim() || params.text.length > 2000) return;
    }
    p.sequence++;
    p.writing = true;
    p.refresh.disabled = true;
    p.detail.querySelectorAll('button,textarea').forEach(el => { el.disabled = true; });
    listView(p);
    writeStatus(p, action === 'publish' ? 'Envoi sur Discord…' : 'Enregistrement…');
    try {
      const {draft:updated} = await request(action, params);
      if (!active(p)) return;
      p.draft = updated;
      p.rows = p.rows.map(row => row.id === updated.id ? updated : row);
      p.writing = false;
      detailView(p);
      writeStatus(p, action === 'save' ? 'Brouillon enregistré.' : (action === 'publish' && updated.status === 'sent' ? 'Réponse envoyée dans ' + channel(updated) + '.' : ''));
      poll(p);
    } catch (error) {
      if (!active(p)) return;
      p.writing = false;
      detailView(p);
      if (p.editor && params.text != null) {
        p.editor.value = params.text;
        p.editor.dispatchEvent(new Event('input'));
      }
      if (error.status === 409 || action === 'publish' || action === 'retry') {
        p.stale = true;
        p.detail.querySelectorAll('button').forEach(el => { el.disabled = true; });
        p.detail.append(button('Recharger le brouillon', () => select(p, draft.id)));
      }
      writeStatus(p, error.message);
    } finally {
      if (active(p)) {
        p.refresh.disabled = false;
        listView(p);
      }
    }
  }

  window.npResetMjPanel = function () {
    clearTimeout(timer);
    panel = null;
    document.getElementById('p-mj-panel')?.replaceChildren();
  };

  window.renderMjPanel = function () {
    if (!window.CU || !['admin','mj'].includes(roleKey(CU))) return;
    if (panel) {
      if (!dirty(panel)) refresh(panel);
      return;
    }
    const root = document.getElementById('p-mj-panel');
    const p = panel = {rows:[], selected:new URLSearchParams(location.search).get('brouillon'), configuration:{}, sequence:0};
    const heading = create('header', null, 'mj-header');
    const title = create('div');
    title.append(create('h1', 'Panel MJ'), create('p', 'Relis la scène, ajuste la réponse et valide son envoi dans le salon Discord.'));
    p.refresh = button('Actualiser', () => refresh(p));
    heading.append(title, p.refresh);
    p.config = create('div', null, 'mj-config');
    p.status = create('p', 'Chargement des brouillons…', 'mj-status');
    p.status.setAttribute('role','status');
    const layout = create('div', null, 'mj-layout');
    const aside = create('section');
    aside.append(create('h2', 'Brouillons'));
    p.list = create('div', null, 'mj-list');
    aside.append(p.list);
    p.detail = create('section', null, 'mj-detail');
    layout.append(aside, p.detail);
    root.replaceChildren(heading, p.config, p.status, layout);
    refresh(p);
  };

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && panel && document.getElementById('panel-mj').classList.contains('active')) poll(panel);
  });
})();
