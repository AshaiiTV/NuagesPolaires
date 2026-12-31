'use strict';

// Le contrôleur lie state, nonce, verifier et fournisseur au navigateur.
// Les secrets et les jetons ne sortent jamais de ce module.
const { createHash, createPrivateKey } = require('node:crypto');
const { createRemoteJWKSet, jwtVerify, SignJWT } = require('jose');

const APPLE = 'https://appleid.apple.com';
const GOOGLE = 'https://accounts.google.com';
const discordAgent = 'DiscordBot (https://github.com/AshaiiTV/NuagesPolaires, 1.0)';
const keysets = {
  google: createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs')),
  apple: createRemoteJWKSet(new URL(APPLE + '/auth/keys'))
};

function settings(provider) {
  const env = name => (process.env[name] || '').trim();
  if (provider === 'discord') {
    const id = env('DISCORD_APPLICATION_ID');
    const pkceOnly = env('DISCORD_OAUTH_PKCE_ONLY') === 'true';
    const secret = pkceOnly ? '' : env('DISCORD_CLIENT_SECRET');
    if (id && (secret || pkceOnly)) return {
      id, secret, authorize: 'https://discord.com/oauth2/authorize',
      token: 'https://discord.com/api/oauth2/token'
    };
  }
  if (provider === 'google') {
    const id = env('GOOGLE_CLIENT_ID'), secret = env('GOOGLE_CLIENT_SECRET');
    if (id && secret) return {
      id, secret, authorize: GOOGLE + '/o/oauth2/v2/auth',
      token: 'https://oauth2.googleapis.com/token', issuer: [GOOGLE, 'accounts.google.com']
    };
  }
  if (provider === 'apple') {
    const id = env('APPLE_SERVICE_ID'), team = env('APPLE_TEAM_ID'), kid = env('APPLE_KEY_ID');
    const pem = env('APPLE_PRIVATE_KEY').replace(/\\n/g, '\n');
    if (!id || !team || !kid || !pem) return;
    try {
      const key = createPrivateKey(pem);
      if (key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') return;
      return {id, team, kid, key, authorize: APPLE + '/auth/authorize', token: APPLE + '/auth/token', issuer: APPLE};
    } catch { return; }
  }
}

function configured(provider) {
  return Boolean(settings(provider));
}

function checkFlow({provider, redirectUri, nonce, verifier}) {
  const client = settings(provider);
  const local = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\//.test(redirectUri);
  if (!client || typeof redirectUri !== 'string' || (!local && !redirectUri.startsWith('https://')) ||
      (provider !== 'discord' && (typeof nonce !== 'string' || !nonce)) ||
      (provider !== 'apple' && (typeof verifier !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)))) {
    throw new Error('Connexion indisponible.');
  }
  return client;
}

function authorizationURL(flow) {
  const {provider, redirectUri, state, nonce, verifier} = flow;
  const {authorize, id} = checkFlow(flow);
  if (typeof state !== 'string' || !state) throw new Error('Autorisation incomplète.');
  const url = new URL(authorize);
  const params = new URLSearchParams({response_type:'code', client_id:id, redirect_uri:redirectUri, state});
  if (provider !== 'discord') params.set('nonce', nonce);
  if (provider === 'apple') {
    // Une demande sans nom ni e-mail autorise le retour GET en mode query.
    params.set('response_mode', 'query');
  } else {
    // Google exige profile ou email avec openid. Seul sub est utilisé.
    params.set('scope', provider === 'google' ? 'openid profile' : 'identify');
    params.set('prompt', provider === 'google' ? 'select_account' : 'consent');
    params.set('code_challenge', createHash('sha256').update(verifier).digest('base64url'));
    params.set('code_challenge_method', 'S256');
  }
  url.search = params.toString();
  return url.href;
}

function appleSecret({id, team, kid, key}) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({}).setProtectedHeader({alg:'ES256', kid})
    .setIssuer(team).setAudience(APPLE).setSubject(id)
    .setIssuedAt(now).setExpirationTime(now + 300).sign(key);
}

async function request(url, options) {
  const response = await fetch(url, {...options, redirect:'error', signal:AbortSignal.timeout(6000)});
  if (!response.ok) throw new Error('Service indisponible.');
  const body = await response.json();
  if (!body || body.error) throw new Error('Réponse refusée.');
  return body;
}

async function discordSubject(tokens) {
  const token = tokens.access_token;
  if (typeof token !== 'string' || !token || !/^bearer$/i.test(tokens.token_type) ||
      !String(tokens.scope || '').split(' ').includes('identify')) throw new Error('Accès Discord refusé.');
  const profile = await request('https://discord.com/api/v10/users/@me', {
    headers:{Authorization:'Bearer ' + token, 'User-Agent':discordAgent, Accept:'application/json'}
  });
  if (profile.bot || profile.system || typeof profile.id !== 'string' || !/^[1-9]\d{16,19}$/.test(profile.id)) {
    throw new Error('Compte Discord invalide.');
  }
  return profile.id;
}

async function exchange(flow) {
  try {
    const {provider, redirectUri, code, nonce, verifier} = flow;
    const client = checkFlow(flow);
    if (typeof code !== 'string' || !code) throw new Error('Code manquant.');
    const body = new URLSearchParams({
      grant_type:'authorization_code', client_id:client.id, code, redirect_uri:redirectUri
    });
    if (client.secret) body.set('client_secret', client.secret);
    if (provider === 'apple') body.set('client_secret', await appleSecret(client));
    else body.set('code_verifier', verifier);
    const headers = {'Content-Type':'application/x-www-form-urlencoded', Accept:'application/json'};
    if (provider === 'discord') headers['User-Agent'] = discordAgent;
    const tokens = await request(client.token, {method:'POST', headers, body});
    if (provider === 'discord') return await discordSubject(tokens);

    const {payload} = await jwtVerify(tokens.id_token, keysets[provider], {
      algorithms:['RS256'], issuer:client.issuer, audience:client.id,
      requiredClaims:['sub', 'exp', 'iat', 'nonce'], maxTokenAge:600
    });
    // Les seuls destinataires acceptés sont les clients web du Compagnon.
    if (payload.nonce !== nonce || (payload.azp !== undefined && payload.azp !== client.id) ||
        (Array.isArray(payload.aud) && payload.aud.length !== 1) ||
        typeof payload.sub !== 'string' || !/^[\x21-\x7e]{1,255}$/.test(payload.sub)) {
      throw new Error('Identité invalide.');
    }
    return payload.sub;
  } catch {
    // Ne jamais relayer d’erreur du fournisseur, de jeton ou de contenu de clé.
    throw new Error('La connexion au fournisseur a échoué.');
  }
}

module.exports = {configured, authorizationURL, exchange};
