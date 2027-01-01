/* Nuages Polaires — Premiers pas.
   This guide reads the current session on every render. It stores no progress,
   changes no account data and uses the application's existing navigation. */
(function () {
  'use strict';

  function escapeText(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  function state() {
    var user = window.CU;
    if (!user) return { kind: 'guest' };
    var role = typeof window.roleKey === 'function' ? window.roleKey(user) : String(user.role || 'joueur').toLowerCase();
    // Staff may consult someone else's character through CU.pid. Their guide
    // must never mistake that selection for their own account's progression.
    if (role !== 'joueur') return { kind: 'staff', role: role };
    var account = null;
    try { account = typeof window.getCurrentAccount === 'function' ? window.getCurrentAccount() : null; } catch (_error) {}
    var pid = account && Object.prototype.hasOwnProperty.call(account, 'pid') ? account.pid : user.pid;
    if (!pid) return { kind: 'pending', pseudo: account && account.pseudo || user.pseudo || '' };
    var character = null;
    try { character = typeof window.gpid === 'function' ? window.gpid(pid) : null; } catch (_error) {}
    if (!character) return { kind: 'unavailable' };
    return { kind: 'linked', name: character.name || 'Ton personnage' };
  }

  function button(label, action, primary) {
    return '<button type="button" class="np-steps-button' + (primary ? ' is-primary' : '') + '" onclick="npFirstStepsGo(\'' + action + '\')">' + escapeText(label) + '</button>';
  }

  function statusCopy(current) {
    if (current.kind === 'pending') return {
      label: 'Compte créé · sans fiche',
      title: 'Prépare ton ticket',
      text: 'Sur Discord, ouvre un ticket privé via #modèle-fiche. Joins ta fiche et ton pseudo. Garde ton mot de passe secret.',
      action: 'reload', actionLabel: 'Fiche reliée ? Actualiser'
    };
    if (current.kind === 'linked') return {
      label: 'Fiche disponible', title: current.name + ', ta fiche est prête.',
      text: 'Vérifie ton Serment et ton équipement. Demande au maître du jeu (MJ) de confirmer la liaison Discord et de t’indiquer où jouer.',
      action: 'character', actionLabel: 'Ouvrir ma fiche'
    };
    if (current.kind === 'unavailable') return {
      label: 'Fiche indisponible', title: 'Retrouvons ton personnage.',
      text: 'Ton personnage est lié à ton compte. Recharge la page pour voir ta fiche. Si le problème persiste, donne ton pseudo à un administrateur sur Discord.',
      action: 'reload', actionLabel: 'Recharger la page'
    };
    if (current.kind === 'staff') return {
      label: 'Repères pour l’équipe', title: 'Accompagner les premiers pas.',
      text: 'Ce parcours explique l’arrivée d’un joueur. Un administrateur relie le compte au personnage. Tu retrouves tes outils avec le bouton Équipe en haut de page.',
      action: 'dashboard', actionLabel: 'Revenir au tableau de bord'
    };
    return {
      label: 'Rejoindre Nuages Polaires', title: 'Rejoins le serveur Discord',
      text: 'Tu joues par écrit sur Discord. Ici, tu retrouves ta fiche, la carte et les règles. Tu peux demander une invitation sans compte. L’équipe traite chaque demande manuellement.',
      action: 'register', actionLabel: 'Lire le règlement HRP'
    };
  }

  function statusHtml(current, compact) {
    var copy = statusCopy(current);
    var html = '<section class="np-steps-status' + (compact ? ' np-steps-home' : '') + '" data-onboarding-state="' + current.kind + '" aria-label="' + escapeText(copy.label) + '">';
    html += '<div>' + (current.kind === 'guest' ? '' : '<p class="np-steps-eyebrow">' + escapeText(copy.label) + '</p>') + '<h2>' + escapeText(copy.title) + '</h2><p>' + escapeText(copy.text) + '</p>';
    if (current.kind === 'pending' && current.pseudo) html += '<p class="np-steps-account">Pseudo à transmettre : <strong dir="auto">' + escapeText(current.pseudo) + '</strong></p>';
    html += '</div><div class="np-steps-actions">';
    if (compact) html += button('Consulter les premiers pas', 'guide', true);
    else if (current.kind === 'guest') html += inviteButton(true) + button(copy.actionLabel, copy.action);
    else if (current.kind === 'pending') {
      html += '<details class="np-steps-ticket"><summary class="np-steps-button is-primary">Exemple de ticket</summary>' +
        '<p>Bonjour, je joins ma fiche pour validation. Mon pseudo sur le Compagnon est ' +
        escapeText(current.pseudo || '[mon pseudo]') + '. Pouvez-vous m’indiquer où commencer à jouer ?</p>' +
        '<button type="button" class="np-steps-button" data-copy-ticket>Copier le message</button>' +
        '<span role="status"></span></details>';
      html += button(copy.actionLabel, copy.action);
    } else html += button(copy.actionLabel, copy.action, true);
    return html + '</div></section>';
  }

  function inviteButton(primary) {
    return '<button type="button" class="np-steps-button' + (primary ? ' is-primary' : '') + '" data-np-help="invite" aria-haspopup="dialog">Demander une invitation Discord</button>';
  }

  function step(number, title, description, action) {
    return '<li class="np-steps-step"><span class="np-steps-number" aria-hidden="true">0' + number + '</span><div><h3>' + title + '</h3><p>' + description + '</p>' + (action || '') + '</div></li>';
  }

  function routeHtml(connected) {
    var html = '<section class="np-steps-route" aria-label="Comment commencer"><div class="np-steps-section-title"><h2>De l’invitation au premier RP</h2></div><ol class="np-steps-list">';
    html += step(1, 'Ouvrir un ticket privé', 'Utilise le lien reçu pour rejoindre le serveur Discord. Dans <strong>#modèle-fiche</strong>, consulte le modèle et ouvre un ticket privé pour présenter ton personnage.',
      connected ? button('Découvrir les Serments', 'serments') :
        '<button type="button" class="np-steps-button" data-open-oath-tree="public" aria-haspopup="dialog">Découvrir les Serments</button>');
    html += step(2, connected ? 'Retrouver ton pseudo' : 'Créer ton compte ici',
      (connected ? 'Ton pseudo du Compagnon figure dans Mon compte. Ton mot de passe reste privé. ' : 'Lis et accepte le règlement hors jeu (HRP). Choisis un <strong>pseudo et un mot de passe</strong>. ') +
      'Ensuite, les connexions Discord ou Google sont facultatives. Tu peux les ajouter dans Mon compte si elles sont disponibles.',
      connected ? button('Consulter mon compte', 'account') + button('Lire le règlement HRP', 'rules')
        : button('Lire le règlement et m’inscrire', 'register') + button('J’ai déjà un compte', 'login'));
    html += step(3, 'Faire valider ta fiche', 'Ajoute ton pseudo du Compagnon au ticket. Le staff valide ta fiche, puis un administrateur la relie à ton compte. Actualise la page après sa confirmation.');
    html += step(4, 'Retrouver ton groupe', 'Un administrateur relie aussi le compte Discord que tu utilises pour jouer à ta fiche. Le <strong>maître du jeu (MJ)</strong> te montre ensuite le fil RP de ton groupe.',
      connected ? button('Consulter les événements', 'events') : '');
    return html + '</ol></section>';
  }

  function sceneHtml() {
    return '<section class="np-steps-essentials" aria-label="Ton premier RP"><div class="np-steps-section-title"><h2>Ton premier message de jeu</h2></div><div class="np-steps-cards">' +
      '<article><h3>Avant d’écrire</h3><p>Dans les salons RP suivis, le bot peut lire tes messages de jeu et mettre à jour ta fiche sans commande <strong>/mj</strong>. Une IA peut traiter des extraits. Évite les informations personnelles.</p>' +
      '<a href="/confidentialite/" target="_blank" rel="noopener">Comprendre le suivi et tes droits <span aria-hidden="true">↗</span><span class="np-steps-sr"> (nouvel onglet)</span></a></article>' +
      '<article><h3>Entre dans la scène</h3><p>Sur Discord, retrouve ton groupe et indique au maître du jeu ce que fait ton personnage. Laisse les autres réagir.</p>' +
      '<blockquote>« Je m’accroupis près des traces dans la neige. Quelqu’un a vu où elles mènent ? »</blockquote></article></div></section>';
  }

  window.renderFirstStepsHome = function () {
    var current = state();
    // Keep staff dashboards focused on their work, with the guide in navigation.
    return current.kind === 'staff' ? '' : statusHtml(current, true);
  };

  window.renderFirstSteps = function (targetId) {
    var target = document.getElementById(targetId);
    if (!target) return false;
    var current = state();
    var connected = current.kind !== 'guest';
    var html = '<div class="np-first-steps"><header class="np-steps-heading"><h1><svg aria-hidden="true" focusable="false" width="56" height="56" viewBox="0 0 256 256"><use href="#np-rose"/></svg>Premiers pas</h1>';
    if (!connected) html += '<button type="button" class="np-guide-link" onclick="npFirstStepsGo(\'dashboard\')">← Retour à l’accueil</button>';
    html += '</header>';
    html += statusHtml(current, false);
    html += current.kind === 'linked' ? sceneHtml() + routeHtml(connected) : routeHtml(connected) + sceneHtml();
    html += '<section class="np-steps-faq" aria-label="Questions fréquentes"><div class="np-steps-section-title"><h2>Besoin d’aide ?</h2></div>';
    html += '<details><summary>La connexion Discord suffit-elle pour jouer ?</summary><p>Non. Dans Mon compte → Connexion → Autres modes de connexion, Discord et Google servent à te reconnecter. Un administrateur doit aussi relier ta fiche au compte Discord utilisé pour jouer.</p></details>';
    html += '<details><summary>Comment obtenir une invitation ?</summary><p>L’équipe traite chaque demande manuellement. Surveille tes messages et tes demandes d’amis sur Discord. Créer un compte ici ne donne pas accès au serveur.</p>' + inviteButton() + '</details>';
    html += '<details><summary>Comment proposer mon Serment au MJ ?</summary><p>' +
      (connected ? 'Dans <strong>Univers</strong>, sélectionne <strong>Serments</strong>' : 'Sur l’accueil public, sélectionne <strong>Les Serments</strong>') +
      ' pour ouvrir directement l’arbre. Choisis une arme puis un sceau. Utilise <strong>Copier le lien</strong> pour partager la branche dans ton ticket. Le MJ valide ton choix sur Discord.</p></details>';
    html += '<details><summary>Ma fiche manque ou contient une erreur</summary><p>Après confirmation, actualise la page. Si besoin, indique ton pseudo et le nom de ton personnage à l’équipe dans ton ticket privé. Pour faire vérifier un effet de jeu, précise le message concerné.</p></details>';
    html += '<details><summary>Que puis-je faire sur le Compagnon ?</summary><p>Tu joues sur Discord. Ici, tu consultes ta fiche, ton inventaire et ton journal en lecture seule. Les MJ et les administrateurs peuvent aussi lire ton journal.</p>' + (connected ? button('Comprendre le système de jeu', 'system') : '') + '</details>';
    html += '</section><footer class="np-steps-footer">' + button(connected ? 'Revenir au tableau de bord' : 'Retour à l’accueil', 'dashboard') + '</footer></div>';
    target.innerHTML = html;
    var copy = target.querySelector?.('[data-copy-ticket]');
    if (copy) copy.addEventListener('click', async function () {
      var message = copy.previousElementSibling;
      var status = copy.nextElementSibling;
      try {
        await navigator.clipboard.writeText(message.textContent);
        status.textContent = 'Message copié. Colle-le dans ton ticket Discord et joins ta fiche.';
      } catch (_error) {
        status.textContent = 'Sélectionne le message ci-dessus et copie-le dans ton ticket Discord.';
      }
    });
    return true;
  };

  function closeMenus() {
    if (typeof window.closeMobileDrawer === 'function') window.closeMobileDrawer();
  }

  window.openFirstSteps = function () {
    closeMenus();
    if (!window.CU) {
      var ready = window.renderFirstSteps('public-first-steps-c');
      window.showScreen('s-first-steps');
      return ready;
    }
    window.showScreen('s-app');
    window.switchDropTab('premiers-pas', null, 'dd-joueurs');
    return window.renderFirstSteps('p-first-steps-c');
  };

  window.npFirstStepsGo = function (action) {
    closeMenus();
    if (action === 'guide') return window.openFirstSteps();
    if (action === 'reload') { window.location.reload(); return; }
    if (action === 'login') { window.showScreen('s-login'); return; }
    if (action === 'register') { window.showScreen('s-hrp'); return; }
    if (!window.CU) {
      if (action === 'rules') window.showScreen('s-hrp');
      else if (action === 'dashboard') window.NPPortal.home();
      return;
    }
    if (action === 'character') { window.forceOpenOwnProfile(); return; }
    if (action === 'account') { window.openSettings('compte'); return; }
    var tabs = { rules: 'reglement', system: 'combat', events: 'evenements', serments: 'serments', dashboard: 'accueil' };
    if (!Object.prototype.hasOwnProperty.call(tabs, action)) return;
    window.showScreen('s-app');
    window.switchDropTab(tabs[action], null, action === 'events' ? '' : action === 'dashboard' ? 'dd-aventure' : 'dd-joueurs');
  };
})();
