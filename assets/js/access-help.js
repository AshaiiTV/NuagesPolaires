// Two requests, one private inbox. Neither request changes account credentials.
(function () {
  'use strict';
  const dialog = document.getElementById('np-access-help');
  const field = id => dialog.querySelector('#help-' + id);
  const form = field('form'), result = field('result'), submit = field('submit');
  const pseudo = field('pseudo'), discord = field('discord');
  const forgotten = field('forgotten'), password = field('password'), account = field('account');
  let turn = 0;
  let opener = null;

  dialog.addEventListener('click', event => {
    if (submit.disabled && event.target.closest('summary')) event.preventDefault();
  });
  function syncFields() {
    pseudo.disabled = account.hidden || !password.open;
    discord.disabled = !password.open;
    if (!password.open) result.textContent = '';
  }
  password.addEventListener('toggle', syncFields);

  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-np-help]');
    if (!trigger || dialog.open) return;
    const access = trigger.dataset.npHelp === 'access';
    opener = trigger;
    window.NPPortal?.openingHelp(trigger);
    // Un retour suivi immédiatement de « Suivant » peut précéder l'événement close.
    turn++;
    form.reset();
    field('title').textContent = access ? 'Retrouver mon accès' : 'Invitation Discord';
    field('explanation').textContent = access
      ? 'Ne communique jamais ton mot de passe.'
      : 'L’équipe traite les invitations manuellement. Indique ton nom d’utilisateur Discord, même sans compte sur le Compagnon.';
    const returns = {'s-login':'Retour à la connexion','s-first-steps':'Retour au guide','s-app':'Retour au guide','s-hrp':'Retour au règlement','s-home':'Retour à l’accueil'};
    field('close').textContent = returns[trigger.closest('.screen')?.id] || 'Fermer';
    account.hidden = forgotten.hidden = !access;
    forgotten.open = false;
    pseudo.value = access ? document.getElementById('login-id').value.trim() : '';
    password.hidden = false;
    password.querySelector('summary').hidden = !access;
    password.open = !access || Boolean(pseudo.value);
    syncFields();
    form.hidden = submit.disabled = pseudo.readOnly = discord.readOnly = false;
    result.textContent = '';
    // Record the correct native return target even on browsers that don't
    // focus a tapped button. The close event can run after the next keypress.
    trigger.focus({preventScroll:true});
    dialog.showModal();
    field('title').focus();
    dialog.scrollTop = 0;
  });
  field('close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    turn++;
    form.reset();
    result.textContent = '';
    if ((document.activeElement === document.body || dialog.contains(document.activeElement)) &&
        opener?.isConnected && opener.getClientRects().length) opener.focus({preventScroll:true});
    opener = null;
  });
  function invalid(input, message) {
    result.textContent = message;
    input.focus();
  }
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled || form.hidden || !password.open) return;
    const contact = discord.value.trim().replace(/^@/, '').toLowerCase();
    if (!account.hidden && !/^[a-zA-ZÀ-ÿ0-9_ -]{2,32}$/.test(pseudo.value.trim())) {
      return invalid(pseudo, 'Indique le pseudo de ton compte, entre 2 et 32 caractères.');
    }
    if (!/^[a-z0-9._]{2,32}$/.test(contact) || contact.includes('..')) {
      return invalid(discord, 'Utilise ton nom Discord sans espaces, avec 2 à 32 lettres, chiffres, points ou tirets bas.');
    }
    const payload = { action:'request_access_help', kind:account.hidden ? 'invite' : 'access', discord:contact };
    if (!account.hidden) payload.pseudo = pseudo.value.trim();
    const request = ++turn;
    result.textContent = 'Envoi en cours…';
    submit.disabled = pseudo.readOnly = discord.readOnly = true;
    const reply = await _authCall(payload, { silent:true, signal:window.entrySignal?.() }).catch(() => null);
    if (request !== turn || !dialog.open) return;
    submit.disabled = pseudo.readOnly = discord.readOnly = false;
    if (!reply || !reply.ok) {
      result.textContent = reply && reply.status === 429
        ? 'Trop de demandes. Réessaie dans 15 minutes.'
        : 'Envoi non confirmé. Vérifie ta connexion et réessaie.';
      return;
    }
    form.reset();
    forgotten.hidden = password.hidden = form.hidden = true;
    result.textContent = 'Demande reçue. Surveille tes messages et tes demandes d’amis sur Discord.' +
      (payload.kind === 'invite' ? ' Une fois sur le serveur, consulte #modèle-fiche pour ouvrir ton ticket privé.' : '');
    result.focus();
  };

  window.renderAccessRequests = function (container) {
    const refresh = container.querySelector('[data-refresh]');
    const status = container.querySelector('[role=status]');
    const list = container.querySelector('[data-requests]');
    async function load(id,trigger) {
      if (refresh.disabled || !isAdminRole(CU)) return;
      const buttons = Array.from(list.querySelectorAll('button'));
      const index = buttons.indexOf(trigger);
      const payload = id ? { action:'admin_close_request', id } : { action:'admin_access_requests' };
      refresh.disabled = true;
      list.inert = true;
      status.textContent = id ? 'Clôture…' : 'Chargement…';
      const reply = await _authCall(payload, { silent:true, signal:window.entrySignal?.() }).catch(() => null);
      if (!container.isConnected || !isAdminRole(CU)) return;
      refresh.disabled = list.inert = false;
      if (!reply || !reply.ok || !Array.isArray(reply.requests)) {
        status.textContent = (id ? 'Clôture non confirmée. ' : '') + 'Vérifie ta connexion puis actualise les demandes.';
        if (trigger) refresh.focus();
        return;
      }
      list.replaceChildren();
      status.textContent = (id ? 'Demande clôturée. ' : '') +
        (reply.requests.length ? 'Demandes à traiter · ' + reply.requests.length : 'Aucune demande en attente.');
      for (const entry of reply.requests) {
        const row = document.createElement('article');
        const text = document.createElement('p');
        const title = entry.kind === 'access' ? 'Accès au compte ' + entry.pseudo : 'Invitation';
        text.textContent = title + ' · @' + entry.discord + ' · ' + new Date(entry.submitted).toLocaleString('fr-FR');
        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'btn btn-sm';
        close.textContent = 'Clôturer et effacer';
        close.setAttribute('aria-label', 'Clôturer et effacer la demande de @' + entry.discord);
        close.onclick = () => {
          if (confirm('Effacer définitivement cette demande de la file ?')) load(entry.id, close);
        };
        row.append(text, close);
        list.append(row);
      }
      if (trigger && container.getClientRects().length) {
        const remaining = list.querySelectorAll('button');
        const target = remaining[Math.min(index, remaining.length-1)] || refresh;
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'nearest',behavior:'instant'});
      }
    }
    refresh.onclick = () => load(null, refresh);
    load();
  };
})();
