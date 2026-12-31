// Seul le serveur vérifie l'identité et crée la session. Le retour dans
// l'URL sert uniquement à guider la personne vers l'écran approprié.
window.NPOAuth = (() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const providers = {
    discord: {
      label: 'Discord', auth: 'https://discord.com/oauth2/authorize',
      icon: '<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.211.375-.445.864-.608 1.249a18.27 18.27 0 0 0-5.487 0 12.62 12.62 0 0 0-.617-1.249.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057c.002.022.014.043.031.056a19.897 19.897 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.04 13.04 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.099.246.197.373.291a.077.077 0 0 1-.006.128 12.347 12.347 0 0 1-1.874.891.077.077 0 0 0-.041.107c.36.698.772 1.363 1.225 1.993a.076.076 0 0 0 .084.029 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.055c.5-5.177-.838-9.674-3.549-13.66a.06.06 0 0 0-.031-.03ZM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419s.955-2.419 2.157-2.419c1.212 0 2.176 1.095 2.157 2.419 0 1.334-.955 2.419-2.157 2.419Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419s.955-2.419 2.157-2.419c1.212 0 2.176 1.095 2.157 2.419 0 1.334-.946 2.419-2.157 2.419Z"/></svg>'
    },
    google: {
      label: 'Google', auth: 'https://accounts.google.com/o/oauth2/v2/auth',
      icon: '<svg aria-hidden="true" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94a11.07 11.07 0 0 1-4.8 7.19l7.73 5.99c4.51-4.18 7.11-10.36 7.11-17.65Z"/><path fill="#FBBC05" d="M10.53 28.59a14.39 14.39 0 0 1 0-9.18l-7.98-6.19A23.99 23.99 0 0 0 0 24c0 3.88.93 7.54 2.56 10.78l7.97-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-5.99c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>'
    },
    apple: {
      label: 'Apple', auth: 'https://appleid.apple.com/auth/authorize',
      icon: '<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="M17.05 12.54c-.03-3.04 2.48-4.52 2.6-4.59a5.59 5.59 0 0 0-4.4-2.38c-1.86-.2-3.65 1.11-4.6 1.11-.96 0-2.41-1.09-3.96-1.05a5.85 5.85 0 0 0-4.95 3.02c-2.14 3.71-.54 9.16 1.51 12.16 1.03 1.46 2.23 3.1 3.8 3.04 1.52-.06 2.09-.98 3.93-.98 1.82 0 2.36.98 3.96.94 1.65-.02 2.69-1.47 3.68-2.94a12.1 12.1 0 0 0 1.68-3.4 5.26 5.26 0 0 1-3.25-4.93ZM14.02 3.6A5.31 5.31 0 0 0 15.24 0a5.45 5.45 0 0 0-3.53 1.7 5.07 5.07 0 0 0-1.27 3.53 4.51 4.51 0 0 0 3.58-1.63Z" transform="translate(1 0)"/></svg>'
    }
  };
  const names = Object.keys(providers);
  const current = new URL(location.href);
  let result = current.searchParams.get('np_connexion');
  if (result !== null) {
    current.searchParams.delete('np_connexion');
    history.replaceState(history.state, '', current.href);
  }
  const login = byId('np-oauth-login');
  const help = byId('np-oauth-unavailable');
  const notice = byId('np-oauth-login-message');
  const network = 'Connexion au serveur impossible. Réessaie dans un instant.';
  const messages = {
    cancel: 'Connexion annulée. Tu peux réessayer ou utiliser ton mot de passe.',
    unlinked: 'Ce compte n’est pas encore associé. Connecte-toi avec ton pseudo, puis ouvre « Mon compte » et « Autres modes de connexion ».',
    error: 'La connexion n’a pas abouti. Réessaie ou utilise ton mot de passe.',
    conflict: 'Cette association est déjà utilisée. Vérifie le compte choisi.'
  };
  const call = payload => _authCall(payload, { silent:true, signal:entrySignal() });
  function providerButton(provider, mode) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.provider = provider;
    button.dataset.mode = mode;
    const prefix = {login:'Continuer avec',link:'Associer',unlink:'Dissocier'}[mode];
    button.innerHTML = providers[provider].icon;
    button.append(prefix + ' ' + providers[provider].label);
    return button;
  }
  function redirect(provider, destination) {
    const url = new URL(destination);
    if (url.username || url.password || url.origin + url.pathname !== providers[provider].auth) throw Error();
    location.assign(url.href);
  }
  async function getStatus() {
    const data = await call({action:'oauth_status'});
    if (!data.ok || !Array.isArray(data.providers) || !Array.isArray(data.linked)) throw Error();
    return {
      enabled: names.filter(key => data.providers.includes(key)),
      linked: names.filter(key => data.linked.includes(key))
    };
  }

  let pendingLogin = false;
  async function startLogin(provider) {
    if (window.CU || window.__logoutBusy || window._authEntryPending || pendingLogin) return;
    pendingLogin = true;
    cancelAutomaticLogin();
    notice.textContent = '';
    byId('err-login').textContent = '';
    loginBusy('Connexion en cours…');
    try {
      const data = await call({action:'oauth_start', provider, mode:'login', remember:byId('login-remember').checked});
      if (!data.ok) notice.textContent = data.error || messages.error;
      else if (byId('s-login').classList.contains('active') && !window.CU) {
        byId('login-pass').value = '';
        redirect(provider, data.url);
        return;
      }
    } catch { notice.textContent = messages.error; }
    pendingLogin = false;
    loginBusy('');
    notice.focus();
  }
  let view = 0;
  async function showLogin() {
    if (typeof window._authCall !== 'function') return;
    const id = ++view;
    notice.textContent = '';
    help.open = false;
    let enabled;
    try { enabled = (await getStatus()).enabled; } catch {}
    if (id !== view || !byId('s-login').classList.contains('active') || window.CU) return;
    login.hidden = !enabled?.length;
    help.hidden = !login.hidden;
    if (login.hidden) {
      help.querySelector('p').textContent = enabled
        ? 'Ces connexions sont en attente d’activation. Utilise ton pseudo et ton mot de passe.'
        : 'Ces connexions sont momentanément indisponibles. Utilise ton pseudo et ton mot de passe.';
    }
    const buttons = (enabled || []).map(provider => {
      const button = providerButton(provider, 'login');
      button.disabled = !!window._authEntryPending;
      button.addEventListener('click', () => startLogin(provider));
      return button;
    });
    login.querySelector('.np-oauth-list').replaceChildren(...buttons);
  }
  document.addEventListener('np:login-visible', showLogin);
  document.addEventListener('DOMContentLoaded', () => {
    if (!view && byId('s-login').classList.contains('active')) showLogin();
  }, {once:true});

  function dismissAccount() {
    const panel = byId('np-oauth-account');
    if (panel) panel.open = false;
    byId('np-oauth-confirmation')?.remove();
  }
  function mountAccount(section) {
    if (!section) return;
    const panel = document.createElement('details');
    panel.className = 'np-account-password-card';
    panel.id = 'np-oauth-account';
    panel.innerHTML = '<summary>Autres modes de connexion</summary>' +
      '<p id="np-oauth-account-message" class="np-oauth-message" role="status" tabindex="-1"></p>' +
      '<p class="np-oauth-info"></p><div class="np-oauth-list"></div>';
    section.append(panel);
    const message = panel.querySelector('#np-oauth-account-message');
    const info = panel.querySelector('.np-oauth-info');
    const list = panel.querySelector('.np-oauth-list');
    let revision = 0;
    const confirm = (button, provider, mode) => {
      const unlink = mode === 'unlink';
      message.textContent = '';
      panel.querySelector('form')?.remove();
      const form = document.createElement('form');
      form.id = 'np-oauth-confirmation';
      form.method = 'post';
      form.innerHTML = '<label for="np-oauth-password">Mot de passe du Compagnon</label>' +
        '<input type="password" id="np-oauth-password" autocomplete="current-password" required>' +
        '<div><button id="np-oauth-confirm" class="btn np-account-primary" type="submit"></button>' +
        '<button id="np-oauth-cancel" class="btn np-account-secondary" type="button">Annuler</button></div>';
      const submit = form.querySelector('button');
      submit.textContent = (unlink ? 'Dissocier ' : 'Continuer avec ') + providers[provider].label;
      const password = form.querySelector('input');
      function cancel() {
        form.remove();
        button.focus();
        message.textContent = '';
      }
      form.querySelector('#np-oauth-cancel').onclick = cancel;
      form.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !form.hasAttribute('aria-busy')) {
          e.preventDefault();
          e.stopPropagation();
          cancel();
        }
      });
      form.onsubmit = async event => {
        event.preventDefault();
        if (!password.value || !panel.open || !form.isConnected || form.hasAttribute('aria-busy')) return;
        form.setAttribute('aria-busy','true');
        message.textContent = '';
        const controls = panel.querySelectorAll('button,input');
        controls.forEach(el => {el.disabled = true;});
        const generation = _dbSessionGeneration;
        try {
          const passHash = await hashPass(password.value);
          password.value = '';
          if (generation !== _dbSessionGeneration || !form.isConnected || !panel.open) return;
          const data = await call(unlink
            ? {action:'oauth_unlink', provider, passHash}
            : {action:'oauth_start', provider, mode, passHash});
          if (!form.isConnected || !panel.open) return;
          if (!data.ok) message.textContent = data.error || 'Vérifie ton mot de passe et réessaie.';
          else if (unlink) {
            form.remove();
            message.textContent = providers[provider].label + ' a été dissocié. Tu peux toujours utiliser ton mot de passe.';
            message.focus();
            await refresh();
          } else {
            redirect(provider,data.url);
          }
        } catch { message.textContent = network; }
        finally {
          controls.forEach(el => {el.disabled = false;});
          form.removeAttribute('aria-busy');
          if (message.textContent && form.isConnected) password.focus();
        }
      };
      panel.append(form);
      password.focus();
    };
    async function refresh() {
      const request = ++revision;
      info.textContent = 'Chargement des modes de connexion…';
      list.replaceChildren();
      try {
        const {enabled,linked} = await getStatus();
        if (request !== revision || !panel.isConnected || !panel.open) return;
        const available = names.filter(provider => enabled.includes(provider) || linked.includes(provider));
        if (panel.dataset.returned === 'linked') {
          delete panel.dataset.returned;
          message.textContent = linked.length
            ? 'Comptes associés · ' + linked.map(provider => providers[provider].label).join(', ')
            : 'Aucun compte associé. Réessaie dans un instant.';
        }
        info.textContent = available.length
          ? 'Associe un compte pour te connecter plus vite. Ton mot de passe reste utilisable.'
          : 'Les connexions Discord, Google et Apple sont en attente d’activation.';
        for (const provider of available) {
          const mode = linked.includes(provider) ? 'unlink' : 'link';
          const button = providerButton(provider, mode);
          button.addEventListener('click', () => confirm(button,provider,mode));
          list.append(button);
        }
      } catch { if (request === revision) info.textContent = network; }
    }
    panel.addEventListener('toggle', () => {
      if (panel.open) refresh();
      else {
        revision++;
        delete panel.dataset.returned;
        panel.querySelector('form')?.remove();
        message.textContent = '';
      }
    });
  }

  function finish(loggedIn) {
    const code = result;
    result = null;
    if (!code || window.NPPortal?.used) return;
    const feedback = Object.hasOwn(messages, code) ? messages[code] : messages.error;
    if (!loggedIn) {
      showScreen('s-login');
      notice.textContent = feedback;
      if (code === 'unlinked') {
        const register = document.createElement('button');
        register.type = 'button';
        register.className = 'np-help-link';
        register.textContent = 'Première visite ? Lire les règles et s’inscrire';
        register.onclick = () => showScreen('s-hrp');
        notice.append(register);
      }
      notice.focus();
    } else if (code !== 'ok') {
      if (!byId('profil')?.classList.contains('active')) switchTab('profil',null);
      const panel = byId('np-oauth-account');
      if (!panel) return;
      panel.open = true;
      if (code === 'linked') panel.dataset.returned = 'linked';
      const text = byId('np-oauth-account-message');
      text.textContent = code === 'linked' ? 'Vérifie tes connexions associées ci-dessous.' :
        code === 'cancel' ? 'Association annulée.' : feedback;
      text.focus();
    }
  }
  window.addEventListener('pagehide', dismissAccount);
  window.addEventListener('pageshow', event => {
    if (event.persisted && pendingLogin) {
      pendingLogin = false;
      loginBusy('');
    }
  });
  return Object.freeze({mountAccount,dismissAccount,finish});
})();
