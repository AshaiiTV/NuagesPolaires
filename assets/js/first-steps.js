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
    if (!pid) return { kind: 'pending', pseudo: account && account.pseudo || user.pseudo || user.name || '' };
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
      label: 'Compte créé · liaison à venir',
      title: 'Comment faire lier ta fiche ?',
      text: 'Ton compte est créé. Un administrateur doit maintenant le lier à ton personnage. Donne-lui ton pseudo sur Discord.',
      action: 'serments', actionLabel: 'Découvrir les serments'
    };
    if (current.kind === 'linked') return {
      label: 'Personnage lié', title: current.name + ', ta fiche est prête.',
      text: 'Retrouve ton Serment, ton équipement et ton journal sur ta fiche.',
      action: 'character', actionLabel: 'Ouvrir mon personnage'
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
      label: 'Rejoindre Nuages Polaires', title: 'Jouer sur Discord',
      text: 'Tu joues par écrit sur Discord. Ici, tu retrouves ta fiche, la carte et les règles. Tu peux demander une invitation sans compte.',
      action: 'register', actionLabel: 'Lire le règlement HRP'
    };
  }

  function statusHtml(current, compact) {
    var copy = statusCopy(current);
    var html = '<section class="np-steps-status' + (compact ? ' np-steps-home' : '') + '" data-onboarding-state="' + current.kind + '" aria-label="' + escapeText(copy.label) + '">';
    html += '<div>' + (current.kind === 'guest' ? '' : '<p class="np-steps-eyebrow">' + escapeText(copy.label) + '</p>') + '<h2>' + escapeText(copy.title) + '</h2><p>' + escapeText(copy.text) + '</p>';
    if (current.kind === 'pending' && current.pseudo) html += '<p class="np-steps-account">Pseudo à transmettre : <strong>' + escapeText(current.pseudo) + '</strong></p>';
    if (current.kind === 'pending' && !compact) html += '<p class="np-steps-note">Après la confirmation de l’administrateur, recharge la page pour retrouver ta fiche.</p>';
    html += '</div><div class="np-steps-actions">';
    if (compact) html += button('Consulter les premiers pas', 'guide', true);
    else if (current.kind === 'guest') html += inviteButton(true) + button(copy.actionLabel, copy.action);
    else html += button(copy.actionLabel, copy.action, true);
    if (current.kind === 'pending' && !compact) html += button('La liaison est faite ? Recharger', 'reload');
    return html + '</div></section>';
  }

  function inviteButton(primary) {
    return '<button type="button" class="np-steps-button' + (primary ? ' is-primary' : '') + '" data-np-help="invite" aria-haspopup="dialog">Demander une invitation Discord</button>';
  }

  function step(number, title, description, action) {
    return '<li class="np-steps-step"><span class="np-steps-number" aria-hidden="true">0' + number + '</span><div><h3>' + title + '</h3><p>' + description + '</p>' + (action || '') + '</div></li>';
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
    var html = '<div class="np-first-steps"><header class="np-steps-heading"><h1>Premiers pas</h1>';
    if (!connected) html += '<button type="button" class="np-guide-link" onclick="npFirstStepsGo(\'dashboard\')">← Retour à l’accueil</button>';
    html += '</header>';
    html += statusHtml(current, false);
    html += '<section class="np-steps-route" aria-label="Comment commencer"><div class="np-steps-section-title"><h2>Quatre étapes pour jouer</h2></div><ol class="np-steps-list">';
    if (connected) {
      html += step(1, 'Découvrir le jeu', 'Lis les règles et le système de jeu. Le synopsis et les Serments t’aident à imaginer ton personnage.', button('Lire le règlement HRP', 'rules') + button('Comprendre le système de jeu', 'system'));
      html += step(2, 'Vérifier ton compte', 'Retrouve ton pseudo dans ton compte. Il sert à relier ton personnage à ta fiche.', button('Consulter mon compte', 'account'));
    } else {
      html += step(1, 'Rejoindre le serveur', 'Ouvre le lien Discord reçu de ton parrain ou de l’équipe.');
      html += step(2, 'Créer ton compte', 'Accepte le règlement hors roleplay (HRP). Choisis ensuite ton pseudo et ton mot de passe sur le Compagnon.', button('Lire le règlement et m’inscrire', 'register', true) + button('J’ai déjà un compte', 'login'));
    }
    html += step(3, 'Relier ta fiche', 'Pas encore de personnage ? Demande à l’équipe sur Discord de t’aider à le créer. Donne ensuite ton pseudo du Compagnon à un administrateur. Recharge le site après la liaison.');
    html += step(4, 'Préparer ta partie', 'Vérifie la date dans Événements. Sur Discord, retrouve ton groupe et indique au maître du jeu ce que fait ton personnage.', connected ? button('Consulter les événements', 'events') : '');
    html += '</ol></section>';
    html += '<section class="np-steps-essentials" aria-label="Bien utiliser le compagnon"><div class="np-steps-section-title"><h2>Ta fiche et ton journal</h2></div><div class="np-steps-cards">';
    html += '<article><h3>Ta fiche de personnage</h3><p>Tu joues sur Discord. Sur ta fiche, tu peux suivre tes états de jeu, ton équipement et ton inventaire.</p></article>';
    html += '<article><h3>Ton journal</h3><p>Relis les notes de tes aventures. Les maîtres du jeu et les administrateurs peuvent aussi les lire.</p></article>';
    html += '</div></section>';
    html += '<section class="np-steps-faq" aria-label="Questions fréquentes"><div class="np-steps-section-title"><h2>Avant de partir</h2></div>';
    html += '<details><summary>Pourquoi ma fiche est-elle absente ?</summary><p>Si tu débutes, contacte l’équipe sur Discord pour créer ton personnage. Un administrateur doit ensuite le relier à ton compte. En attendant, tu peux explorer l’univers et consulter les événements. Recharge le site après la confirmation.</p></details>';
    html += '<details><summary>Comment rejoindre Discord ?</summary><p>Ton compte du Compagnon ne donne pas accès au serveur. Utilise ton invitation ou demande-en une à l’équipe.</p>' + inviteButton() + '</details>';
    html += '<details><summary>Qui peut corriger ma fiche ?</summary><p>Sur Discord, indique ton pseudo et le nom de ton personnage à l’équipe. Un maître du jeu ou un administrateur peut gérer les récompenses selon ses droits. Seul un administrateur peut modifier les statistiques ou relier ta fiche.</p></details>';
    html += '</section><footer class="np-steps-footer">' + button(connected ? 'Revenir au tableau de bord' : 'Retour à l’accueil', 'dashboard') + '</footer></div>';
    target.innerHTML = html;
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
