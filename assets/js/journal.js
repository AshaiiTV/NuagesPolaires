// Brouillons limités à cet onglet. Aucune note dans le stockage permanent.
window.npJournal = (function(){
  'use strict';
  const prefix = 'np:journal:';
  const limit = 25000; // MAX_STRING_LENGTH, netlify/functions/db.js
  const editors = new Map();
  let active;

  function accountId(){
    const account = getCurrentAccount();
    return account && account.id;
  }
  function clearSession(keep){
    active = null;
    editors.clear();
    try {
      for(let i = sessionStorage.length - 1; i >= 0; --i){
        const key = sessionStorage.key(i);
        if(key.startsWith(prefix) && (!keep || !key.startsWith(keep))) sessionStorage.removeItem(key);
      }
    } catch { /* La navigation interne reste possible sans stockage du navigateur. */ }
  }
  function startSession(){
    const id = accountId();
    clearSession(id && prefix + encodeURIComponent(id) + ':');
  }
  function hasDraft(){
    if(Array.from(editors.values()).some(state => state.text !== state.base)) return true;
    try { return Object.keys(sessionStorage).some(key => key.startsWith(prefix)); }
    catch { return false; }
  }
  function current(state){
    return !window.__logoutBusy && state.generation === _dbSessionGeneration &&
      editors.get(state.key) === state && accountId() === state.account;
  }
  function saveLocal(state){
    if(!current(state)) return;
    const {key, text, base} = state;
    try {
      if(text === base && !state.pending) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify({text, base}));
      state.memoryOnly = false;
    } catch {
      // Ne pas ressusciter une ancienne version après un échec d'écriture.
      try { sessionStorage.removeItem(key); } catch {}
      state.memoryOnly = true;
    }
  }
  function getEditor(player){
    const account = accountId();
    const key = prefix + encodeURIComponent(account) + ':' + encodeURIComponent(player.id);
    const remote = player.journal || '';
    let state = editors.get(key);
    if(!state){
      state = {key, account, pid: player.id, generation: _dbSessionGeneration,
        base: remote, text: remote, remote, pending: false, retry: false, message: ''};
      editors.set(key, state);
      try {
        const draft = JSON.parse(sessionStorage.getItem(key));
        if(draft && typeof draft.text === 'string' && typeof draft.base === 'string'){
          state.text = draft.text;
          state.base = draft.base;
        }
      } catch {}
    }
    if(!state.pending) applyRemote(state, remote);
    return state;
  }
  // Never advance the draft's base on a background refresh or a stale tab write.
  function applyRemote(state, remote){
    state.remote = remote;
    if(state.text === state.base || state.text === remote){
      state.base = state.text = remote;
      state.retry = false;
      state.message = '';
      saveLocal(state);
    }
  }
  function update(state){
    if(active !== state || !state.field.isConnected) return;
    const {field, saveButton, text, pending, message, retry} = state;
    const conflict = state.remote !== state.base;
    const dirty = state.base !== text;
    const tooLong = text.length > limit;
    if(field.value !== text) field.value = text;
    field.setAttribute('aria-invalid', String(tooLong));
    ge('journal-length').textContent = text.length.toLocaleString('fr-FR') + ' / 25 000 caractères';
    const status = ge('journal-status');
    let info = pending ? 'Vérification en cours…' :
      conflict ? 'Une autre version a été enregistrée. Ton brouillon est conservé.' :
      tooLong ? 'Limite de 25 000 caractères dépassée. Raccourcis ton texte.' :
      message || (dirty ? 'Brouillon non enregistré.' : '');
    if(dirty && state.memoryOnly) info += ' Stockage indisponible. Copie ton texte avant de recharger.';
    if(status.textContent !== info) status.textContent = info;
    status.dataset.kind = conflict ? 'conflict' : retry || tooLong || state.memoryOnly ? 'warning' : 'draft';
    ge('journal-actions').hidden = !dirty && !conflict;
    ge('journal-discard').disabled = pending;
    const comparison = ge('journal-compare');
    comparison.hidden = !conflict;
    if(!conflict) comparison.open = false;
    ge('journal-remote').textContent = conflict ? state.remote || 'Journal vide.' : '';
    saveButton.disabled = pending || conflict || tooLong || !state.account;
    saveButton.hidden = conflict;
    saveButton.classList.toggle('journal-retry', retry);
    saveButton.setAttribute('aria-busy', String(pending));
    saveButton.firstElementChild.textContent = pending ? 'En cours…' : retry ? 'Réessayer' : 'Sauvegarder';
  }

  function render(player, content, owner){
    const state = getEditor(player);
    if(active === state && content.contains(state.field)){
      update(state);
      return;
    }
    active = state;
    content.innerHTML = [
      '<textarea id="journal-fiche-text" aria-label="Journal de bord" aria-describedby="journal-length journal-status journal-privacy" placeholder="Notes personnelles, lore, secrets…" style="width:100%;resize:vertical"></textarea>',
      '<div id="journal-length" class="journal-meta"></div>',
      '<div id="journal-feedback"><p id="journal-status" role="status" aria-live="polite"></p>',
      '<div id="p-journal-fiche-btns"><button type="button" class="btn btn-sm btn-grn"><span>Sauvegarder</span></button></div></div>',
      '<details id="journal-compare" hidden>',
      '<summary>Comparer les versions</summary>',
      '<p>Version enregistrée sur le serveur</p>',
      '<div id="journal-remote" tabindex="0"></div>',
      '<p>Vérifie le résultat avant de sauvegarder.</p>',
      '<div class="fx">',
      '<button type="button" class="btn btn-sm" id="journal-merge"><span>Réunir les textes</span></button>',
      '<button type="button" class="btn btn-sm" id="journal-keep"><span>Garder mon texte</span></button>',
      '</div></details>',
      '<div id="journal-actions" hidden><div class="fx">',
      '<button type="button" class="btn btn-sm" id="journal-copy"><span>Copier mon texte</span></button>',
      '<button type="button" class="btn btn-sm" id="journal-discard"><span>Abandonner</span></button>',
      '</div></div>',
      '<p id="journal-privacy" class="journal-meta"></p>'
    ].join('');
    ge('journal-privacy').textContent = owner ? 'Visible par toi, les maîtres du jeu et les administrateurs.' :
      'Tu modifies le journal de ' + player.name + ' en tant qu’administrateur.';
    const field = state.field = ge('journal-fiche-text');
    field.oninput = () => {
      state.text = field.value;
      if(!state.retry) state.message = '';
      saveLocal(state);
      update(state);
    };
    state.saveButton = ge('p-journal-fiche-btns').firstElementChild;
    state.saveButton.onclick = () => save(state.pid);
    ge('journal-copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(field.value);
        notif('Texte copié.', 'ok');
      } catch {
        field.focus();
        field.select();
        notif('Texte sélectionné. Utilise la commande Copier.', 'inf');
      }
    };
    ge('journal-discard').onclick = () => {
      if(!confirm('Abandonner ce brouillon et revenir à la dernière version enregistrée ?')) return;
      state.base = state.text = state.remote;
      state.retry = false;
      state.message = '';
      saveLocal(state);
      update(state);
      field.focus();
    };
    function resolve(merge){
      // Only a deliberate choice can use the new remote text as the base.
      // Append-only edits share the original entry, so keep that prefix once.
      if(merge){
        const shared = state.remote.startsWith(state.base) && state.text.startsWith(state.base);
        const addition = shared ? state.text.slice(state.base.length) : state.text;
        const join = !state.remote || !addition || /\n$/.test(state.remote) || /^\n/.test(addition) ? '' : '\n\n';
        state.text = state.remote + join + addition;
      }
      state.base = state.remote;
      state.message = 'Vérifie ton texte puis sauvegarde cette version.';
      saveLocal(state);
      update(state);
      field.focus();
    }
    ge('journal-merge').onclick = () => resolve(true);
    ge('journal-keep').onclick = () => resolve(false);
    update(state);
  }

  async function refresh(state){
    const response = await _dbCall({action:'get', key:'players', journalAccount:state.account}, {silent:true});
    _assertDbSessionGeneration(state.generation);
    if(response.skipped || !Array.isArray(response.value) || !response.version) throw new Error();
    const player = response.value.find(p => p.id === state.pid);
    if(!player) throw new Error();
    _dbOffline = false;
    state.retry = false;
    applyRemote(state, player.journal || '');
  }

  async function save(pid){
    const state = active;
    if(!state || !current(state) || state.pid !== pid || state.pending || !state.account) return;
    if(state.text !== state.field.value) state.field.oninput();
    const submitted = state.text;
    if(submitted.length > limit || state.remote !== state.base) return;
    state.pending = true;
    update(state);
    try {
      // A lost response may have already committed the note. Read before
      // retrying, even if the network indicator has turned green again.
      if(state.retry || _dbOffline || _DB_WRITE_QUEUE.players?._failed) await refresh(state);
      const cached = gpid(pid);
      if(!cached) throw new Error();
      applyRemote(state, cached.journal || '');
      if(state.base !== state.remote || state.text !== submitted) return;
      if(submitted !== state.base){
        const response = await _enqueueDbMutation('players', {
          action:'patch_own_player', journalAccount: state.account, journalPid: pid, patch:{journal:submitted}
        });
        _assertDbSessionGeneration(state.generation);
        const saved = response.value?.find(p => p.id === pid);
        if(!saved || typeof saved.journal !== 'string') throw new Error();
        _dbCache.players = gp().map(p => p.id === pid ? _normalizePlayerRecord(saved) : p);
        state.base = state.remote = saved.journal;
        if(state.text === submitted) state.text = saved.journal;
      }
      state.message = '';
      if(active === state && state.text === state.base) notif('Journal sauvegardé.', 'ok');
    } catch(error){
      if(!current(state)) return;
      state.retry = true;
      state.message = 'Impossible de confirmer la sauvegarde. Vérifie ta connexion puis réessaie.';
      if(error.code === 'VERSION_CONFLICT'){
        try {
          await refresh(state);
          if(state.base === state.remote) state.message = 'Fiche actualisée. Tu peux enregistrer ton brouillon.';
        } catch { /* Un nouvel essai relira la version distante. */ }
      } else if(error.status === 400){
        state.retry = false;
        state.message = 'Texte refusé. Vérifie ton brouillon avant de le renvoyer.';
      } else if(error.status === 401 || error.status === 403){
        state.message = 'Le compte actif a changé. Copie ton texte avant de te reconnecter.';
      }
    } finally {
      state.pending = false;
      if(current(state)){
        saveLocal(state);
        update(state);
      }
    }
  }
  return {render, save, clearSession, startSession, hasDraft, saving:() => !!active?.pending,
    editing:() => !!active?.field.getClientRects().length && active.text !== active.base};
})();
