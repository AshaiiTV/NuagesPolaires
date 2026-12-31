/* Dossiers privés du Panel MJ. Aucun contenu n'est placé dans le stockage du navigateur. */
(function () {
  'use strict';

  const categories = {
    appearance:'Apparence', ability:'Capacités', knowledge:'Connaissances', speech:'Paroles',
    thought:'Pensées', emotion:'Émotions', relationship:'Liens', action:'Actions', other:'Autres faits',
    rp:'Messages RP'
  };
  const primary = 'mj-button mj-primary';

  window.npOpenMjDossiers = function ({
    create, button, request, channel, date, discordLink, playerId, layout, active, memories, onChange
  }) {
    if (!active()) return;
    const dialog = create('dialog', null, 'mj-confirm mj-dossiers');
    const heading = create('header', null, 'mj-scene-title');
    const title = create('h2', 'Dossiers des personnages');
    title.id = 'mj-dossiers-title';
    dialog.setAttribute('aria-labelledby', title.id);
    const close = button('Fermer', () => { if (canLeave()) dialog.close(); }, 'mj-link');
    heading.append(title, close);
    const status = create('div', null, 'mj-dossier-feedback');
    status.setAttribute('role', 'status');
    const body = create('div', null, 'mj-dossier-body');
    dialog.append(heading, status, body);
    let data, editing, search = '', category = '', busy = false, settings = false;

    function canLeave() {
      return !busy && (!editing?.dirty() || window.confirm('Abandonner la modification de cette note ?'));
    }

    function field(label, el) {
      const wrapper = create('label', label);
      wrapper.append(el);
      return wrapper;
    }

    function categorySelect(filter, current) {
      const select = create('select');
      if (filter) select.add(new Option('Toutes les rubriques', ''));
      for (const [type, name] of Object.entries(categories)) {
        if (!filter && type === 'rp') continue;
        select.add(new Option(filter ? name + ' (' + (data.counts[type] || 0) + ')' : name, type));
      }
      select.value = current;
      return select;
    }

    function portrait(name) {
      const frame = create('div', Array.from(name)[0]?.toLocaleUpperCase('fr'), 'mj-dossier-portrait');
      const src = data.avatar;
      if (src && /^(?:data:image\/(?:jpe?g|png|webp|gif|avif);base64,|https:\/\/i\.imgur\.com\/|\/?assets\/)/i.test(src)) {
        const img = create('img');
        img.alt = 'Portrait du personnage';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', () => img.remove(), {once:true});
        img.src = src;
        frame.append(img);
      }
      return frame;
    }

    function sidebar() {
      const aside = create('aside', null, 'mj-dossier-side');
      const picker = create('select');
      picker.id = 'mj-dossier-player';
      for (const c of data.characters) picker.add(new Option(c.name, c.id));
      picker.value = playerId || '';
      picker.addEventListener('change', () => {
        const next = picker.value;
        picker.value = playerId;
        update('dossier', {playerId:next, search:'', category:''});
      });
      if (data.characters.length) {
        const identity = create('div', null, 'mj-dossier-id');
        identity.append(portrait(picker.selectedOptions[0].textContent), field('Personnage', picker));
        aside.append(identity);
        const profile = data.profile;
        if (profile) {
          const section = create('section', null, 'mj-dossier-profile');
          section.append(create('strong', [profile.serment || 'Serment non renseigné', profile.rank].filter(Boolean).join(' · ')),
            create('p', NPMJProfile.progress(profile), 'mj-count'));
          const progress = create('progress');
          progress.setAttribute('aria-label', 'Expérience du personnage');
          progress.max = profile.xpMax;
          progress.value = profile.xp;
          section.append(progress, create('p', NPMJProfile.training(profile)));
          if (profile.focus) {
            const cue = create('details');
            cue.append(create('summary', 'Repère de narration'), create('p', profile.focus));
            section.append(cue);
          }
          aside.append(section);
        }
        aside.append(button('Souvenirs validés', () => memories(playerId), 'mj-link'));
      }
      const sync = create('section', null, 'mj-dossier-sync');
      const count = data.channels.length;
      const state = !data.configured ? 'Discord à configurer' : !count ? 'Aucun salon suivi'
        : count + (count > 1 ? ' salons suivis' : ' salon suivi');
      sync.append(create('strong', state, 'mj-state'));
      if (data.admin && playerId && data.configured) {
        sync.append(create('p', data.discordId ? 'Compte Discord lié' : 'Compte Discord à lier'));
      }
      if (data.pending) sync.append(create('p', data.pending + (data.pending > 1 ? ' messages à analyser' : ' message à analyser')));
      if (!data.ai && count) sync.append(create('p', 'Analyse IA à configurer'));
      if (data.channels.some(item => item.error)) sync.append(create('p', 'Lecture à vérifier', 'mj-warning'));
      const toggle = button(settings ? 'Revenir au dossier' : 'Suivi Discord', () => {
        settings = !settings;
        render();
        body.querySelector('.mj-dossier-main h3').focus();
      });
      sync.append(toggle);
      aside.append(sync);
      return aside;
    }

    function idForm(label, submit, send) {
      const form = create('form', null, 'mj-dossier-controls');
      const input = create('input');
      input.type = 'text';
      input.inputMode = 'numeric';
      input.pattern = '[1-9][0-9]{16,19}';
      input.maxLength = 20;
      input.required = true;
      input.autocomplete = 'off';
      input.placeholder = '17 à 20 chiffres';
      const action = create('button', submit, primary);
      action.type = 'submit';
      form.append(field(label, input), action);
      form.addEventListener('submit', event => { event.preventDefault(); send(input.value); });
      return form;
    }

    function channelPlace(item) {
      const atlas = window.NPAtlasLieux;
      const place = atlas?.places.find(p => p.key === (item.placeKey || item.autoPlaceKey));
      const label = place
        ? place.name + (item.placeKey ? ' · Lieu choisi' : ' · Détection automatique')
        : 'Aucun lieu reconnu';
      if (!data.admin || !atlas) return create('p', label, 'mj-dossier-location mj-note');

      const details = create('details', null, 'mj-dossier-location');
      const summary = create('summary', label + (place ? ' · Modifier' : ' · Associer un lieu'));
      summary.dataset.channel = item.channelId;
      const form = create('form', null, 'mj-dossier-controls');
      const select = create('select');
      const automatic = atlas.places.find(p => p.key === item.autoPlaceKey);
      select.add(new Option('Automatique' + (automatic ? ' · ' + automatic.name : ' · Aucun lieu reconnu'), ''));
      for (const [region, {name}] of Object.entries(atlas.regions)) {
        const group = create('optgroup');
        group.label = name;
        for (const point of atlas.places) {
          if (point.region === region) group.append(new Option(point.name, point.key));
        }
        select.append(group);
      }
      const initial = item.placeKey || '';
      select.value = initial;
      const submit = create('button', 'Enregistrer', primary);
      submit.type = 'submit';
      submit.disabled = true;
      select.addEventListener('change', () => {
        submit.disabled = select.value === initial;
        if (!status.classList.contains('mj-warning')) status.textContent = '';
      });
      form.append(field('Lieu sur la carte', select), submit);
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (select.value !== initial) update('dossier_place', {channelId:item.channelId, placeKey:select.value || null});
      });
      details.append(summary, form);
      return details;
    }

    function discordSettings(main) {
      const title = create('h3', 'Suivi Discord');
      title.tabIndex = -1;
      main.append(title, create('p', 'Le Compagnon vérifie les salons sélectionnés environ toutes les 30 secondes et conserve les nouveaux messages RP des comptes liés, même sans /mj. Une blessure explicite de son propre personnage peut mettre à jour sa fiche. Le suivi ne publie rien sur Discord.'));
      if (data.admin) main.append(create('p', 'Préviens les joueurs avant d’activer le suivi. Quand l’analyse IA est configurée, elle reçoit les textes RP et les noms des personnages pour en classer les extraits.', 'mj-note'));
      if (!data.configured) main.append(create('p', 'Termine la configuration du bot et du serveur dans le Panel MJ pour activer le suivi.', 'mj-warning'));
      if (!data.admin) main.append(create('p', 'Seul un administrateur peut gérer les comptes et les salons.', 'mj-note'));
      else if (data.configured) main.append(create('p', 'Avec le mode développeur de Discord, fais un clic droit sur le compte ou le salon pour copier son identifiant.', 'mj-note'));
      if (data.admin && playerId && (data.configured || data.discordId)) {
        const name = data.characters.find(c => c.id === playerId).name;
        const group = create('section');
        group.append(create('h4', 'Compte de ' + name));
        if (data.discordId) {
          group.append(create('p', data.discordId), button('Délier le compte', () => {
            if (window.confirm('Arrêter le suivi de ' + name + ' et conserver les entrées existantes ?')) update('dossier_link', {discordId:''});
          }, 'mj-link'));
        } else if (data.configured) {
          group.append(idForm('Identifiant du compte Discord', 'Lier le compte', discordId => {
            if (window.confirm('Associer le compte ' + discordId + ' à ' + name + ' pour les prochains messages RP ?')) {
              update('dossier_link', {discordId});
            }
          }));
        }
        main.append(group);
      }
      const channels = create('section');
      channels.append(create('h4', 'Salons de tous les personnages'));
      channels.append(create('p', 'La carte de chaque joueur suit les messages RP de son personnage. Le lieu est déduit du nom du salon. Sans lieu reconnu ou choisi, le personnage garde sa dernière position connue.', 'mj-note'));
      if (data.admin && data.configured) {
        channels.append(idForm('Identifiant du salon ou du fil RP', 'Suivre le salon', channelId => {
          if (window.confirm('Collecter les nouveaux messages RP des comptes liés dans ce salon pour toute la campagne ?')) {
            update('dossier_watch', {channelId,enabled:true});
          }
        }));
      }
      if (!data.channels.length) channels.append(create('p', 'Aucun salon suivi pour le moment.', 'mj-note'));
      for (const item of data.channels) {
        const line = create('div', null, 'mj-dossier-channel');
        line.setAttribute('role', 'group');
        line.setAttribute('aria-label', channel(item));
        const address = discordLink({...item, guildId:data.guildId}, null, channel(item));
        const info = create('div');
        info.append(address || create('strong', channel(item)), create('p', item.lastSync ? 'Dernière lecture le ' + date(item.lastSync) : 'Première lecture en attente', 'mj-note'));
        if (item.error) info.append(create('p', item.error, 'mj-warning'));
        line.append(info);
        if (data.admin) line.append(button('Arrêter le suivi', () => {
          if (window.confirm('Arrêter le suivi de ' + channel(item) + ' pour tous les personnages ? Les dossiers conserveront les messages déjà lus.')) {
            update('dossier_watch', {channelId:item.channelId, enabled:false});
          }
        }, 'mj-link'));
        line.append(channelPlace(item));
        channels.append(line);
      }
      main.append(channels);
    }

    function edit(entry) {
      const form = create('form', null, 'mj-dossier-editor');
      const initial = entry?.type || (category && category !== 'rp' ? category : 'other');
      const select = categorySelect(false, initial);
      const text = create('textarea');
      text.rows = 5;
      text.maxLength = 2000;
      text.defaultValue = entry?.text || '';
      const count = create('small', '', 'mj-count');
      const actions = create('div', null, 'mj-memory-actions');
      const save = create('button', 'Enregistrer', primary);
      save.type = 'submit';
      const dirty = () => text.value !== text.defaultValue || select.value !== initial;
      const hint = create('p', 'Note uniquement ce que le joueur a écrit à propos de son personnage. Ces éléments restent privés.', 'mj-note');
      function validate() {
        hint.hidden = !['emotion', 'thought'].includes(select.value);
        save.disabled = !text.value.trim() || !dirty();
        count.textContent = text.value.length + ' / 2 000';
      }
      select.addEventListener('change', validate);
      text.addEventListener('input', validate);
      validate();
      actions.append(count, button('Annuler', cancelEditor, 'mj-link'), save);
      form.append(create('h3', entry ? 'Modifier la note' : 'Ajouter une note'), field('Rubrique', select), hint);
      if (entry?.quote) form.append(create('blockquote', entry.quote));
      form.append(field('Note du MJ', text), actions);
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (save.disabled) return;
        const params = {type:select.value, text:text.value.trim()};
        if (entry) update('dossier_edit', {...params, entryId:entry.id, revision:entry.revision});
        else update('dossier_add', {...params, category:'', search:''});
      });
      editing = {form,dirty,origin:document.activeElement};
      body.inert = true;
      body.hidden = true;
      status.textContent = '';
      dialog.append(form);
      text.focus();
    }

    function cancelEditor() {
      if (!canLeave()) return;
      const origin = editing.origin;
      removeEditor();
      status.textContent = '';
      origin.focus();
    }

    function removeEditor() {
      editing?.form.remove();
      editing = null;
      body.inert = false;
      body.hidden = false;
    }

    function article(entry) {
      const row = create('article');
      row.tabIndex = -1;
      const meta = create('div', null, 'mj-meta');
      const address = entry.messageId && discordLink({...entry, guildId:data.guildId}, entry.messageId, channel(entry));
      if (address) address.title = 'Ouvrir le message sur Discord';
      const time = create('time', date(entry.createdAt));
      time.title = new Date(entry.createdAt).toLocaleString('fr-FR');
      meta.append(create('strong', categories[entry.type], 'mj-state'), address || create('span', entry.messageId ? channel(entry) : 'Note MJ'), time);
      row.append(meta, create('p', entry.text, 'mj-prose'));
      const actions = create('div', null, 'mj-memory-actions');
      if (entry.quote && entry.quote !== entry.text) {
        const quote = create('details');
        quote.append(create('summary', 'Extrait d’origine'), create('blockquote', entry.quote, 'mj-prose'));
        row.append(quote);
      }
      if (entry.type !== 'rp') actions.append(button('Modifier', () => edit(entry), 'mj-link'));
      actions.append(button('Supprimer', () => {
        const message = entry.type === 'rp'
          ? 'Supprimer ce message et toutes ses observations de ce dossier ? Le message restera sur Discord.'
          : 'Supprimer cette note du dossier ?';
        if (window.confirm(message)) update('dossier_delete', {entryId:entry.id, revision:entry.revision});
      }, 'mj-link'));
      row.append(actions);
      return row;
    }

    function chronicle(main) {
      const title = create('h3', 'Chronologie');
      title.tabIndex = -1;
      if (!playerId) {
        main.append(title, create('p', 'Crée une fiche dans Joueurs pour ouvrir son dossier.'));
        return;
      }
      const head = create('div', null, 'mj-scene-title');
      const refresh = button('Actualiser', () => update(), 'mj-link mj-dossier-refresh');
      refresh.setAttribute('aria-label', 'Actualiser');
      refresh.title = 'Actualiser';
      head.append(title, refresh, button('Ajouter une note', () => edit(), primary));
      const filters = create('form', null, 'mj-dossier-controls');
      const select = categorySelect(true, category);
      const input = create('input');
      input.type = 'search';
      input.maxLength = 100;
      input.placeholder = 'Un nom, un lieu…';
      input.value = search;
      const submit = create('button', 'Rechercher', 'mj-button');
      submit.type = 'submit';
      filters.append(field('Rubrique', select), field('Dans ce dossier', input), submit);
      filters.addEventListener('submit', event => {
        event.preventDefault();
        update('dossier', {category:select.value, search:input.value.trim()});
      });
      select.addEventListener('change', () => filters.requestSubmit());
      main.append(head, filters);
      if (category || search) main.append(button('Effacer les filtres', () => update('dossier', {category:'', search:''}), 'mj-link'));
      if (!data.entries.length) {
        main.append(create('p', category || search ? 'Aucune entrée pour ces filtres.' :
          'Aucune entrée pour ce personnage. Ajoute une note ou ouvre le suivi Discord pour retrouver ici ses prochaines scènes.', 'mj-dossier-empty'));
      }
      for (const entry of data.entries) main.append(article(entry));
      if (data.hasMore) main.append(button('Voir les entrées précédentes', () => update('dossier', {before:data.entries.at(-1).id}), 'mj-button mj-more'));
    }

    function render() {
      const main = create('section', null, 'mj-dossier-main');
      if (settings) discordSettings(main);
      else chronicle(main);
      body.replaceChildren(sidebar(), main);
      body.scrollTop = 0;
    }

    async function update(action = 'dossier', changes = {}) {
      if (busy || !active() || !dialog.open) return;
      const params = {playerId, category, search, ...changes};
      const first = !data;
      const more = Boolean(params.before);
      const n = data?.entries.length || 0;
      const offset = body.scrollTop;
      const focused = document.activeElement;
      const wasFilter = focused.closest('.mj-dossier-controls') && !settings;
      const select = focused.tagName === 'SELECT';
      close.focus({preventScroll:true});
      busy = body.inert = true;
      if (editing) editing.form.inert = true;
      status.classList.remove('mj-warning');
      status.textContent = action === 'dossier' ? 'Lecture du dossier…' : 'Enregistrement…';
      try {
        const response = await request(action, params);
        if (!active() || !dialog.open) return;
        // Wait for the open draft before enabling the next edit. A second
        // submission would otherwise be ignored while this request is busy.
        let feedback = action === 'dossier' ? '' : action === 'dossier_delete' ? 'Entrée supprimée.' : 'Modification enregistrée.';
        if (['dossier_delete', 'dossier_edit', 'dossier_link', 'dossier_watch'].includes(action)) {
          try { await onChange(); }
          catch { feedback += ' Actualise le brouillon pour revoir ses sources.'; }
          if (!active() || !dialog.open) return;
        }
        if (more) response.entries = [...data.entries, ...response.entries];
        data = response;
        playerId = data.playerId;
        category = params.category;
        search = params.search;
        removeEditor();
        render();
        status.textContent = feedback;
        let target = body.querySelector('.mj-dossier-main h3');
        if (action === 'dossier_place') {
          body.scrollTop = offset;
          target = Array.from(body.querySelectorAll('.mj-dossier-location summary')).find(el => el.dataset.channel === params.channelId) || target;
        } else if (more) {
          body.scrollTop = offset;
          target = body.querySelectorAll('article')[n] || target;
        } else if (first || focused.id === 'mj-dossier-player') {
          target = body.querySelector('#mj-dossier-player') || target;
        } else if (wasFilter && !settings) {
          target = body.querySelector('.mj-dossier-controls ' + (select ? 'select' : 'input')) || target;
        }
        target.focus({preventScroll:more});
      } catch (error) {
        if (!active() || !dialog.open) return;
        status.classList.add('mj-warning');
        status.textContent = error.message + ' ';
        status.append(button('Recharger le dossier', () => { if (canLeave()) update(); }, 'mj-link'));
        if (data?.playerId && !settings) body.querySelector('.mj-dossier-controls select').value = category;
        if (editing) editing.form.inert = false;
        else body.inert = false;
        if (focused.isConnected) focused.focus({preventScroll:true});
      } finally {
        busy = false;
      }
    }

    dialog.addEventListener('cancel', event => {
      if (editing) { event.preventDefault(); cancelEditor(); }
      else if (busy) event.preventDefault();
    });
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    dialog.addEventListener('keydown', event => event.stopPropagation());
    layout.before(dialog);
    dialog.showModal();
    update();
    return dialog;
  };
})();
