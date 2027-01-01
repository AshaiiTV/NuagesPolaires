// L'administrateur choisit le compte et le personnage. Le pseudo ne sert qu'à l'affichage.
(() => {
  'use strict';

  window.npArrivalLink = function (playerId, accountId) {
    if (!isAdminRole(CU) || !can('manage_mjs') || ge('np-arrival-link')) return;
    const player = gpid(playerId);
    const account = getAccounts().find(a => a.id === accountId);
    if (!player || !account) return notif('Compte ou personnage introuvable.', 'err');

    const generation = _dbSessionGeneration;
    const dialog = document.createElement('dialog');
    dialog.id = 'np-arrival-link';
    dialog.setAttribute('aria-labelledby', 'arrival-title');
    dialog.innerHTML = '<form novalidate>'
      + '<h2 id="arrival-title">Lier les comptes</h2>'
      + '<section><h3>1 · Compagnon</h3><p class="arrival-pair"></p><small></small></section>'
      + '<section><h3>2 · Discord et fiche MJ</h3>'
      + '<label for="arrival-id">Identifiant du compte Discord</label>'
      + '<input id="arrival-id" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" aria-describedby="arrival-help" autofocus>'
      + '<p id="arrival-help">Avec le mode développeur de Discord, ouvre le profil du joueur et copie son identifiant utilisateur. Il contient 17 à 20 chiffres.</p>'
      + '</section><p role="status" aria-live="polite"></p>'
      + '<div class="arrival-actions"><button type="button">Annuler</button><button type="submit">Vérifier</button></div>'
      + '</form>';
    const form = dialog.querySelector('form');
    const input = form.querySelector('input');
    const status = form.querySelector('[role=status]');
    const step = form.querySelector('small');
    const cancel = form.querySelector('[type=button]');
    const submit = form.querySelector('[type=submit]');
    form.querySelector('.arrival-pair').textContent = account.pseudo + ' → ' + player.name;
    let linked = account.pid === playerId;
    let confirmedId = '', busy = false, done = false;
    const active = () => dialog.open && generation === _dbSessionGeneration && isAdminRole(CU) && can('manage_mjs');
    const options = { silent:true, recheck:true };

    function render() {
      step.textContent = linked ? 'Compte déjà lié au personnage' : 'Compte à lier au personnage';
      input.readOnly = busy || done;
      submit.hidden = done;
      submit.disabled = cancel.disabled = busy;
      cancel.textContent = done || linked ? 'Fermer' : 'Annuler';
      submit.textContent = busy ? 'En cours…' : confirmedId
        ? (linked ? 'Confirmer Discord' : 'Confirmer les deux liaisons') : 'Vérifier';
    }

    function refresh() {
      renderPendingAccounts();
      renderPendingTab();
      updatePendingBadge();
      renderSPList();
    }

    async function readAccount() {
      const result = await _dbCall({action:'get', key:'accounts'}, options);
      if (!active()) throw _dbSessionChangedError();
      if (!Array.isArray(result.value)) throw new Error('Impossible de vérifier le compte Compagnon.');
      const current = result.value.find(a => a.id === accountId);
      if (!current || (current.pid && current.pid !== playerId) ||
          result.value.some(a => a.pid === playerId && a.id !== accountId)) {
        refresh();
        throw new Error('Le compte ou le personnage est déjà lié ailleurs ou indisponible. Vérifie le registre.');
      }
      if (linked && current.pid !== playerId) {
        refresh();
        throw new Error('La liaison Compagnon a changé. Ferme cette fenêtre et vérifie le registre.');
      }
      if (!linked && current.pid === playerId) {
        linked = true;
        refresh();
      }
    }

    async function panel(params) {
      const result = await _jsonPost('/.netlify/functions/mj-panel', {playerId, ...params}, options);
      if (!active()) throw _dbSessionChangedError();
      if (!result.ok || !result.admin || result.playerId !== playerId) {
        throw new Error(result.error || 'Impossible de vérifier la fiche MJ.');
      }
      return result;
    }

    input.addEventListener('input', () => {
      confirmedId = '';
      input.removeAttribute('aria-invalid');
      status.textContent = '';
      render();
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy || done || !active()) return;
      const discordId = input.value.trim();
      if (!/^[1-9]\d{16,19}$/.test(discordId)) {
        input.setAttribute('aria-invalid', 'true');
        status.textContent = 'Colle l’identifiant numérique exact du compte Discord. Les pseudos et mentions sont refusés.';
        input.focus();
        return;
      }
      input.value = discordId;
      const committing = confirmedId === discordId;
      const wasLinked = linked;
      busy = true;
      render();
      status.textContent = 'Vérification des liaisons…';
      try {
        const check = await panel({action:'dossier', checkLink:discordId});
        if (!check.linkChecked || !check.configured) throw new Error('Vérifie la configuration Discord dans le panel MJ.');
        await readAccount();
        if (linked && check.discordId === discordId) {
          done = true;
          status.textContent = 'Les deux comptes sont déjà liés à ' + player.name + '.';
          refresh();
          return;
        }
        if (!committing || linked !== wasLinked) {
          confirmedId = discordId;
          status.textContent = 'Confirme que ' + discordId + ' est bien le compte Discord de ' + player.name
            + '. Ses prochains messages RP seront associés à cette fiche MJ.';
          return;
        }
        if (!linked) {
          status.textContent = 'Liaison du compte Compagnon…';
          const result = await _authCall({action:'admin_link_account', accountId, pid:playerId, onlyIfFree:true}, options);
          if (!active()) return;
          if (!result.ok || result.pid !== playerId) throw new Error(result.error || 'Liaison Compagnon non confirmée.');
          linked = true;
          sysLog('liaison', 'Compte ' + esc(account.pseudo) + ' lié à ' + esc(player.name), CU.name);
          await readAccount();
          refresh();
        }
        if (check.discordId !== discordId) {
          status.textContent = 'Liaison de la fiche MJ…';
          const result = await panel({action:'dossier_link', discordId, onlyIfFree:true});
          if (result.discordId !== discordId) throw new Error('Liaison Discord non confirmée.');
        }
        done = true;
        status.textContent = 'Les deux comptes sont liés à ' + player.name + '.';
      } catch (error) {
        if (!active()) return;
        confirmedId = '';
        status.textContent = (linked ? 'Discord reste à vérifier. ' : '')
          + (error instanceof TypeError || error.name === 'TimeoutError' ? 'Connexion interrompue.' : error.message)
          + ' Relance la vérification pour reprendre.';
      } finally {
        if (active()) {
          busy = false;
          render();
          (done ? cancel : submit).focus();
        }
      }
    });
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
    dialog.addEventListener('keydown', event => event.stopPropagation());
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (generation === _dbSessionGeneration && document.activeElement === document.body) {
        ge('pr-' + playerId)?.querySelector('.player-manage')?.focus();
      }
    }, {once:true});
    document.body.append(dialog);
    render();
    dialog.showModal();
  };
})();
