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
    create, button, request, channel, date, discordLink, playerId, layout, active, memories, onChange,
    initialResonance = false, initialSettings = false, autonomous = false, openRecognition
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
    let data, editing, search = '', category = '', busy = false, settings = initialSettings, resonance = initialResonance, poll;
    const supervised = () => autonomous || data?.autonomous===true;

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
        const views = create('nav', null, 'mj-dossier-views');
        views.setAttribute('aria-label', 'Vues du personnage');
        for (const [label, mode] of [['Chronologie', false], ['Résonance', true]]) {
          const tab = button(label, () => {
            if (!settings && resonance === mode) return;
            resonance = mode;
            settings = false;
            status.textContent = '';
            render();
            body.querySelector('.mj-dossier-main h3').focus({preventScroll:true});
          }, 'mj-filter');
          tab.setAttribute('aria-pressed', String(!settings && resonance === mode));
          views.append(tab);
        }
        aside.append(views);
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
          if (profile.focus && !supervised()) {
            const cue = create('details');
            cue.append(create('summary', 'Repère de narration'), create('p', profile.focus));
            section.append(cue);
          }
          aside.append(section);
        }
        if (!supervised() && memories) aside.append(button('Souvenirs validés', () => memories(playerId), 'mj-link'));
      }
      const sync = create('section', null, 'mj-dossier-sync');
      const count = data.channels.length;
      const state = !data.configured ? 'Discord à configurer' : !count ? 'Aucun salon suivi'
        : count + (count > 1 ? ' salons suivis' : ' salon suivi');
      sync.append(create('strong', state, 'mj-state'));
      if (data.admin && playerId && data.configured) {
        sync.append(create('p', data.discordId ? 'Compte Discord lié' : 'Compte Discord à lier'));
      }
      if (data.pending) sync.append(create('p', data.pending + (data.pending > 1 ? ' messages à classer' : ' message à classer')));
      if (!data.ai && count) sync.append(create('p', 'Analyse IA à configurer'));
      if (data.channels.some(item => item.error)) sync.append(create('p', 'Lecture à vérifier', 'mj-warning'));
      const toggle = button(settings ? 'Revenir au dossier' : 'Suivi Discord', toggleSettings);
      sync.append(toggle);
      aside.append(sync);
      return aside;
    }

    function toggleSettings() {
      settings = !settings;
      status.textContent = '';
      render();
      body.querySelector('.mj-dossier-main h3').focus();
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
      main.append(title, create('p', supervised()
        ? 'NP vérifie les salons suivis environ toutes les 12 secondes. Il arbitre les gestes déclarés par les personnages liés et actualise leurs fiches.'
        : 'Le Compagnon vérifie les salons suivis environ toutes les 12 secondes et conserve les nouveaux messages RP des comptes liés, même sans /mj. Une blessure explicite peut mettre à jour la fiche de son auteur.'));
      if (data.admin) main.append(create('p', 'Préviens les joueurs avant d’activer le suivi. L’IA utilise les textes RP et les noms des personnages pour classer les extraits et analyser les choix qui orientent leur Serment. Les affinités restent privées dans le panel MJ.', 'mj-note'));
      if (!data.configured) main.append(create('p', 'Termine la configuration du bot et du serveur dans Suivi NP pour activer le suivi.', 'mj-warning'));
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
        if (data.standIn) {
          const form = idForm('Salon privé np-test- (identifiant)', 'Démarrer un essai', channelId => {
            if (window.confirm('Lancer un essai autonome de 15 minutes avec ' + name + ' ? Dans ce salon privé, NP répondra à cet auteur sur Discord et appliquera ses décisions en direct sur cette fiche, sans validation.')) {
              update('dossier_watch', {channelId,enabled:true,trialAuthor:author.value,autonomousTrial:true});
            }
          });
          const author = form.querySelector('input').cloneNode();
          form.insertBefore(field('Compte Discord de l’auteur lié (identifiant)', author), form.lastElementChild);
          group.append(create('p', 'Essai privé avec le MJ autonome. NP répond et met à jour cette fiche sans validation, même si la campagne est en mode manuel. Seul l’auteur choisi joue cette fiche dans le salon privé.', 'mj-note'), form);
        }
        main.append(group);
      }
      const channels = create('section');
      channels.append(create('h4', 'Salons de tous les personnages'));
      channels.append(create('p', 'La carte de chaque joueur suit les messages RP de son personnage. Le lieu est déduit du nom du salon. Sans lieu reconnu ou choisi, le personnage garde sa dernière position connue.', 'mj-note'));
      if (data.admin && data.configured) {
        channels.append(idForm('Identifiant du salon ou du fil RP', 'Suivre le salon', channelId => {
          if (window.confirm('Suivre les nouveaux messages RP des comptes liés dans ce salon pour toute la campagne ? Si le MJ autonome est activé, NP y répondra et appliquera les effets autorisés sans validation.')) {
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
        if (item.trialUntil) info.append(create('p', 'Essai privé jusqu’au ' + date(item.trialUntil), 'mj-note'));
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
      if (supervised()) return row;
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
      head.append(title, refresh);
      if (!supervised()) head.append(button('Ajouter une note', () => edit(), primary));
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

    // Rosace des dix affinités, dans l'ordre stable du catalogue. Les valeurs
    // et leurs libellés restent lisibles indépendamment du dessin.
    function rose(traits) {
      function svg(tag, attrs) {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [k,v] of Object.entries(attrs)) node.setAttribute(k, v);
        return node;
      }
      const art = svg('svg', {viewBox:'-64 -64 128 128', 'aria-hidden':'true', class:'mj-res-rose', fill:'none', stroke:'currentColor'});
      const point = (i, radius) => {
        const theta = 2 * Math.PI * i / traits.length;
        return [Math.sin(theta) * radius, -Math.cos(theta) * radius];
      };
      for (const r of [20, 34, 48, 57]) art.append(svg('circle', {r, opacity:r === 57 ? .55 : .22}));
      const perimeter = [];
      traits.forEach(({score}, i) => {
        const [x,y] = point(i, 57);
        art.append(svg('line', {x2:x, y2:y, opacity:.22}), svg('circle', {cx:x, cy:y, r:1.35, fill:'currentColor'}));
        perimeter.push(point(i, 6 + score * .42));
      });
      if (perimeter.length > 2) {
        art.append(svg('polygon', {points:perimeter.join(' '), fill:'currentColor', 'fill-opacity':'.18', 'stroke-width':1.5}));
        perimeter.forEach(([cx,cy]) => art.append(svg('circle', {cx, cy, r:1.9, fill:'var(--bg2)'})));
      }
      art.append(svg('path', {d:'M0 -13 3 -3 10 0 3 3 0 13 -3 3 -10 0 -3 -3Z', fill:'currentColor'}));
      return art;
    }

    function affinityMeter({name, score}, suffix) {
      const row = create('div', null, 'mj-res-meter');
      const track = create('div', null, 'mj-res-track');
      const fill = create('i');
      fill.style.width = Math.max(0, Math.min(100, score)) + '%';
      track.append(fill);
      row.append(create('span', name), track, create('b', score + suffix));
      return row;
    }

    function resonanceSummary(container, r) {
      const {decision, paths, traits, progress, reason, count, confidence} = r;
      const leading = paths[0]?.score > (paths[1]?.score || 0) ? paths[0] : null;
      const acquired = !decision && data.profile?.rank === 'Aguerri' ? data.profile.serment : '';
      const name = acquired || decision?.name.replace(/^Branche [AB] [—-] /, '') || leading?.name;
      const label = decision ? (decision.kind === 'style' ? 'Style reconnu' : 'Évolution reconnue')
        : acquired ? 'Évolution acquise' : leading ? 'Voie dominante' : 'Lecture du Veilleur';
      const box = create('div', null, 'mj-res-focus');
      const copy = create('div');
      const context = count + (count === 1 ? ' décision' : ' décisions') + (acquired ? ' · Rang aguerri' :
        decision?.kind === 'style' ? ' · Style de combat' : ' · Confiance ' + confidence.toLocaleLowerCase('fr'));
      copy.append(create('div', label, 'mj-res-label'), create('strong', name || 'En observation'),
        create('div', context, 'mj-res-caption'));
      box.append(rose(traits), copy);
      const note = create('div', null, 'mj-res-reason');
      note.append(create('p', decision?.reason || reason));
      if (decision) note.append(create('p', supervised()
        ? 'NP confirme les acquis du Serment sur Discord à partir des décisions RP du personnage.'
        : 'La fiche changera après ta validation et la confirmation de l’envoi sur Discord.', 'mj-res-manual'));
      if (!supervised() && r.draftId && openRecognition) {
        note.append(button('Relire l’annonce', () => {
          if (!active() || busy) return;
          dialog.close();
          openRecognition(r.draftId);
        }, primary));
      }
      box.append(note);
      container.append(box);

      if (r.styleEvidence?.length && !data.profile?.branch && !data.profile?.branchUnknown) {
        const info = create('details', null, 'mj-res-conditions mj-res-style');
        info.append(create('summary','Indices de style'),create('p',
          'Dès le niveau 2, il faut un poids de 2 et au moins 1 point d’avance. Le style acquis peut mener aux trois évolutions.'));
        for (const style of r.styleEvidence) {
          info.append(create('p', style.name + ' · ' + style.weight.toLocaleString('fr') + (style.weight >= 2 ? ' points' : ' point')));
        }
        container.append(info);
      }
      if (paths.length) {
        const evolutions = create('div', null, 'mj-res-paths');
        if (leading) evolutions.classList.add('mj-res-ranked');
        paths.forEach(p => evolutions.append(affinityMeter(p, ' %')));
        container.append(create('h4', 'Affinités d’évolution'), evolutions);
        const info = create('details', null, 'mj-res-conditions');
        info.append(create('summary', 'Conditions d’évolution'), create('p',
          'Les pourcentages indiquent la compatibilité avec chaque voie. Les décisions récentes, les traits et les actes fondateurs orientent le Serment.'));
        if (progress) {
          const {significant, min, multipleScenes, founding, scoreMin, gapMin} = progress;
          const gap = paths[0].score - (paths[1]?.score || 0);
          const criteria = [
            [progress.level >= 10, 'Niveau 10 atteint'],
            [Boolean(data.profile?.branch), 'Style acquis'],
            [significant >= min, significant + ' / ' + min + ' décisions significatives'],
            [multipleScenes, 'Plusieurs scènes jouées'],
            [founding, 'Acte fondateur pour la voie dominante'],
            [paths[0].score >= scoreMin, 'Affinité d’au moins ' + scoreMin + ' %'],
            [gap >= gapMin, 'Avance d’au moins ' + gapMin + ' points']
          ];
          const list = create('ul');
          for (const [met, text] of criteria) {
            const item = create('li', text);
            const state = create('span', met ? '✓' : '○');
            state.setAttribute('aria-label', met ? 'Rempli' : 'En attente');
            item.prepend(state);
            list.append(item);
          }
          info.append(list);
        }
        container.append(info);
      }
      const meters = create('div', null, 'mj-res-traits');
      for (const t of traits) meters.append(affinityMeter(t, ''));
      const labelTraits = create('h4', 'Traits du personnage');
      labelTraits.append(create('span', 'Sur 100', 'mj-res-caption'));
      if (traits.length) container.append(labelTraits, meters);
    }

    function resonanceLog(container, r, change, restore) {
      const log = create('section', null, 'mj-res-log');
      const head = create('div', null, 'mj-res-log-head');
      const filter = create('select');
      filter.setAttribute('aria-label', 'Filtrer les décisions');
      filter.add(new Option('Toutes les décisions', ''));
      filter.add(new Option('Actes fondateurs', 'founding'));
      filter.add(new Option('Décisions écartées', 'excluded'));
      for (const [key,label] of [['paths','Voies'], ['traits','Traits']]) {
        const group = create('optgroup');
        group.label = label;
        for (const {name} of r[key]) group.append(new Option(name, key + '/' + name));
        filter.append(group);
      }
      filter.value = restore?.filter || '';
      head.append(create('h4', 'Décisions récentes'), filter);
      const history = create('div');
      const feedback = create('div', null, 'mj-res-caption');
      feedback.setAttribute('role', 'status');
      log.append(head, feedback, history);
      container.append(log);

      function show() {
        const key = filter.value;
        const events = r.events.filter(e => !key || (key === 'excluded' ? e.excluded : key === 'founding' ? e.founding :
          key === 'paths/' + e.path || e.traits.some(t => key === 'traits/' + t)));
        feedback.textContent = events.length ? (key ? events.length + ' sur ' : '') + r.events.length +
          (r.events.length === 1 ? ' décision récente' : ' décisions récentes') : 'Aucune décision pour ce filtre.';
        history.replaceChildren();
        for (const e of events) {
          const row = create('details', null, 'mj-res-entry');
          row.dataset.event = e.id;
          const summary = create('summary');
          const line = create('span');
          const meta = create('span', null, 'mj-res-caption');
          if (e.excluded) meta.append(create('strong','Écartée'));
          else if (e.founding) meta.append(create('strong','Acte fondateur'));
          if (e.path) meta.append(create('span',e.path));
          const style = r.styleEvidence?.find(s => s.key === e.style);
          if (style && (!e.serment || e.serment === data.profile?.serment)) meta.append(create('span',style.name));
          meta.append(create('time',date(e.createdAt)));
          line.append(meta, create('span', e.summary));
          summary.append(line);
          row.append(summary);
          if (e.quote) row.append(create('blockquote', e.quote));
          const influence = [e.traits.join(' · '), e.weight ? 'Poids ' + e.weight + '/4' : ''].filter(Boolean).join(' · ');
          if (influence) row.append(create('p', influence, 'mj-res-caption'));
          const actions = create('div', null, 'mj-res-actions');
          const link = e.messageId && discordLink({...e,guildId:data.guildId}, e.messageId, 'Voir le RP sur Discord');
          if (link) actions.append(link);
          const toggle = button(e.excluded ? 'Réintégrer au calcul' : 'Écarter du calcul', () => change(e, filter.value), 'mj-link');
          toggle.title = 'Le message RP restera dans le dossier.';
          if (!supervised()) actions.append(toggle);
          row.append(actions);
          if (restore?.open.has(String(e.id))) row.open = true;
          history.append(row);
        }
      }
      filter.addEventListener('change', show);
      show();
    }

    function resonanceView(main) {
      const title = create('h3', 'Résonance du Serment');
      title.tabIndex = -1;
      const head = create('div', null, 'mj-scene-title');
      const refresh = button('Actualiser', () => load(), 'mj-link mj-dossier-refresh');
      refresh.setAttribute('aria-label', 'Actualiser la résonance');
      refresh.title = 'Actualiser la résonance';
      head.append(title, refresh);
      const feedback = create('div', null, 'mj-res-feedback');
      feedback.setAttribute('role', 'status');
      const content = create('div', null, 'mj-res-content');
      main.append(head, feedback, content);
      const owner = playerId;
      const current = () => active() && dialog.open && owner === playerId && main.isConnected;
      let previous;
      async function load(edit, selected, quiet = false) {
        if (!current() || refresh.disabled) return;
        if (quiet && (busy || document.hidden || content.contains(document.activeElement))) return;
        const stylesOpen = content.querySelector('.mj-res-style')?.open;
        const restore = {
          filter:selected ?? content.querySelector('select')?.value,
          open:new Set(Array.from(content.querySelectorAll('details.mj-res-entry[open]'), item => item.dataset.event))
        };
        const expanded = content.querySelector('.mj-res-conditions:not(.mj-res-style)')?.open;
        const offset = body.scrollTop;
        if (edit) busy = body.inert = true;
        refresh.disabled = true;
        content.setAttribute('aria-busy','true');
        if (!quiet) {
          feedback.classList.remove('mj-warning');
          feedback.textContent = edit ? 'Recalcul des affinités…' : 'Lecture des affinités…';
        }
        try {
          const result = await request(edit ? 'resonance_exclude' : 'resonance', {
            playerId:owner, ...(edit ? {eventId:edit.id,excluded:!edit.excluded} : {})
          });
          if (!current()) return;
          const r = result.resonance;
          if (!r || r.playerId !== owner) throw new Error('Dossier indisponible.');
          const version = JSON.stringify([r.revision,r.draftId,r.pending,r.active,r.linked,r.profile,result.ai]);
          if (quiet && (previous === version || content.contains(document.activeElement))) return;
          if (r.profile && JSON.stringify(data.profile) !== JSON.stringify(r.profile)) {
            data.profile = r.profile;
            const profile = body.querySelector('.mj-dossier-profile');
            if (profile) profile.replaceWith(sidebar().querySelector('.mj-dossier-profile'));
          }
          previous = version;
          const next = document.createDocumentFragment();
          const waiting = !data.configured ? 'Discord à configurer.' : !r.linked ? 'Compte Discord à lier.'
            : !r.active ? 'Aucun salon RP suivi.' : !result.ai ? 'Analyse IA à configurer.' : '';
          if (waiting) {
            const alert = create('div', waiting + ' ', 'mj-res-alert');
            alert.append(button('Suivi Discord', toggleSettings, 'mj-link'));
            next.append(alert);
          }
          const meta = create('div', null, 'mj-res-state mj-res-caption');
          if (!waiting) meta.append(create('strong', 'Suivi automatique'));
          if (r.pending) meta.append(create('span', r.pending + (r.pending > 1 ? ' messages en attente' : ' message en attente')));
          if (r.updatedAt) meta.append(create('time', 'Mis à jour le ' + date(r.updatedAt)));
          if (meta.childElementCount) next.append(meta);
          resonanceSummary(next, r);
          if (r.events.length) resonanceLog(next, r, load, restore);
          else next.append(create('p', 'Les prochaines décisions RP de ce personnage apparaîtront ici avec leurs extraits d’origine.', 'mj-res-empty'));
          content.replaceChildren(next);
          const conditions = content.querySelector('.mj-res-conditions:not(.mj-res-style)');
          if (expanded && conditions) conditions.open = true;
          if (stylesOpen && content.querySelector('.mj-res-style')) content.querySelector('.mj-res-style').open = true;
          if (quiet) body.scrollTop = offset;
          feedback.textContent = edit ? (edit.excluded ? 'Décision réintégrée. ' : 'Décision écartée. ') + 'Affinités recalculées.' : '';
          if (edit) {
            busy = body.inert = false;
            body.scrollTop = offset;
            const row = [...content.querySelectorAll('.mj-res-entry')].find(item => item.dataset.event === String(edit.id));
            (row?.querySelector('button') || content.querySelector('select') || title).focus();
            try { await onChange(); }
            catch { if (current()) feedback.textContent += ' Actualise le brouillon pour revoir ses sources.'; }
          }
        } catch (error) {
          if (!current()) return;
          if (quiet) {
            previous = null;
            feedback.textContent = 'Affinités à actualiser. Nouvelle tentative automatique.';
            return;
          }
          feedback.classList.add('mj-warning');
          feedback.textContent = error.message + ' ';
          feedback.append(button('Réessayer', () => load(edit, selected), 'mj-link'));
          if (edit) feedback.scrollIntoView({block:'nearest'});
        } finally {
          if (edit) busy = body.inert = false;
          refresh.disabled = false;
          content.setAttribute('aria-busy','false');
        }
      }
      load();
      poll = setInterval(() => {
        if (current()) load(null, undefined, true);
        else clearInterval(poll);
      }, 30000);
    }

    function render() {
      clearInterval(poll);
      const main = create('section', null, 'mj-dossier-main');
      body.replaceChildren(sidebar(), main);
      body.classList.toggle('mj-show-resonance', Boolean(playerId && resonance && !settings));
      if (settings) discordSettings(main);
      else if (resonance && playerId) resonanceView(main);
      else chronicle(main);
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
          catch { feedback += ' Actualise le suivi pour voir les changements.'; }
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
        if (data?.playerId && !settings && !resonance) body.querySelector('.mj-dossier-controls select').value = category;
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
    dialog.addEventListener('close', () => { clearInterval(poll); dialog.remove(); }, {once:true});
    dialog.addEventListener('keydown', event => event.stopPropagation());
    layout.before(dialog);
    dialog.showModal();
    update();
    return dialog;
  };
})();
