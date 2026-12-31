// Page isolée, sans la moindre ressource externe. Le navigateur a regagné
// l'origine du Compagnon avant de présenter les cookies SameSite=Strict.
(async () => {
  'use strict';
  const params = new URLSearchParams(location.search);
  const provider = location.pathname.match(/^\/connexion\/(discord|google|apple)\/(?:index\.html)?$/)?.[1];
  history.replaceState(null, '', location.pathname);
  const back = result => location.replace('/?np_connexion=' + result +
    (result === 'linked' ? '#profil' : result === 'ok' ? '#accueil' : ''));
  if (!provider || !params.has('state')) {
    document.querySelector('[role=status]').textContent = 'Cette demande a expiré. Reviens au Compagnon pour te reconnecter.';
    return;
  }
  try {
    const body = {action:'oauth_finish', provider};
    for (const key of ['state','code','error','iss']) {
      if (params.getAll(key).length>1) return back('error');
      if (params.has(key)) body[key] = params.get(key);
    }
    const response = await fetch('/.netlify/functions/auth',{
      method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
      headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)
    });
    const data = await response.json();
    if (response.ok && ['ok','linked','unlinked','cancel','conflict'].includes(data.result))
      return back(data.result);
  } catch { /* Le retour ne contient jamais le détail d'une erreur fournisseur. */ }
  back('error');
})();
