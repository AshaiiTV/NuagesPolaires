'use strict';

const {test, beforeEach, afterEach} = require('node:test');
const assert = require('node:assert/strict');
const {generateKeyPairSync} = require('node:crypto');
const {SignJWT} = require('jose');
const {configured, authorizationURL, exchange} = require('../netlify/functions/_shared/oauth-providers');

// Aucun accès aux services réels. Les clés et identités ne durent que le temps de ce processus.
const rsa = () => generateKeyPairSync('rsa', {modulusLength:2048});
const googleKeys = rsa();
const fake = {
  DISCORD_APPLICATION_ID:'100000000000000000', DISCORD_CLIENT_SECRET:'fixture-discord',
  DISCORD_OAUTH_PKCE_ONLY:'false', GOOGLE_CLIENT_ID:'fixture-google', GOOGLE_CLIENT_SECRET:'google-secret'
};
const flow = {
  redirectUri:'https://test.invalid/.netlify/functions/oauth',
  state:'fixture-state', nonce:'fixture-nonce', code:'test-code',
  // Vecteur public de l’annexe B de la RFC 7636.
  verifier:'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
};
const googleOrigin = 'https://accounts.google.com';
const paths = {
  google:'https://oauth2.googleapis.com/token',
  discord:'https://discord.com/api/oauth2/token'
};
const env = process.env;
beforeEach(t => {
  process.env = {...env, ...fake};
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const addr = String(url);
    if (addr === 'https://www.googleapis.com/oauth2/v3/certs') return Response.json({keys:[{
      ...googleKeys.publicKey.export({format:'jwk'}), kid:'google', alg:'RS256', use:'sig'
    }]});
    if (addr === paths.discord) return Response.json({
      token_type:'Bearer', access_token:'fixture-access', scope:'identify'
    });
    if (addr === 'https://discord.com/api/v10/users/@me') return Response.json({
      id:'100000000000000001', username:'fixture', email:'test@example.invalid'
    });
    throw new Error('URL non simulée');
  });
});
afterEach(() => {process.env = env;});

test('Configuration absente, incomplète ou inconnue, sans repli sur le bot', async () => {
  assert.ok(['discord','google'].every(configured));
  process.env.DISCORD_BOT_TOKEN = 'fixture-bot';
  delete process.env.DISCORD_CLIENT_SECRET;
  delete process.env.GOOGLE_CLIENT_ID;
  for (const provider of ['discord','google','apple','autre','constructor']) {
    assert.equal(configured(provider), false);
    assert.throws(() => authorizationURL({...flow, provider}));
    await assert.rejects(exchange({...flow, provider}));
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('Consentement minimal, état et PKCE S256, sans secrets dans le navigateur', () => {
  const authorize = {
    discord:'https://discord.com/oauth2/authorize',
    google:googleOrigin + '/o/oauth2/v2/auth'
  };
  for (const [provider, endpoint] of Object.entries(authorize)) {
    const url = new URL(authorizationURL({...flow,provider}));
    const p = url.searchParams;
    assert.equal(url.origin + url.pathname, endpoint);
    assert.equal(p.get('response_type'), 'code');
    assert.equal(p.get('redirect_uri'), flow.redirectUri);
    assert.equal(p.get('state'), flow.state);
    assert.equal(p.get('nonce'), provider === 'discord' ? null : flow.nonce);
    assert.equal(p.has('client_secret'), false);
    assert.equal(p.has('code_verifier'), false);
    assert.equal(p.get('scope'), provider === 'discord' ? 'identify' : 'openid profile');
    assert.equal(p.get('code_challenge_method'), 'S256');
    assert.equal(p.get('code_challenge'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
    assert.throws(() => authorizationURL({...flow, provider, state:''}));
    assert.throws(() => authorizationURL({...flow, provider, redirectUri:'http://test.invalid/path'}));
    assert.throws(() => authorizationURL({...flow, provider, verifier:'trop-court'}));
    if (provider === 'google') assert.throws(() => authorizationURL({...flow, provider, nonce:''}));
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('Discord renvoie seulement l’identifiant obtenu avec le jeton du joueur, avec ou sans secret', async () => {
  for (const pkceOnly of [false, true]) {
    process.env.DISCORD_OAUTH_PKCE_ONLY = String(pkceOnly);
    if (pkceOnly) delete process.env.DISCORD_CLIENT_SECRET;
    assert.ok(configured('discord'));
    assert.equal(await exchange({...flow, provider:'discord'}), '100000000000000001');
    const [[postURL,post],[getURL,get]] = fetch.mock.calls.slice(-2).map(c=>c.arguments);
    assert.equal(postURL, paths.discord);
    assert.equal(post.redirect, 'error');
    assert.equal(post.body.get('client_secret'), pkceOnly ? null : fake.DISCORD_CLIENT_SECRET);
    assert.equal(post.body.get('code_verifier'), flow.verifier);
    assert.equal(post.body.get('client_id'), fake.DISCORD_APPLICATION_ID);
    assert.equal(getURL,'https://discord.com/api/v10/users/@me');
    assert.equal(get.headers.Authorization, 'Bearer fixture-access');
    assert.equal(get.redirect, 'error');
  }
});

test('Discord refuse un compte de robot et les erreurs réseau sans en révéler le détail', async () => {
  fetch.mock.mockImplementationOnce(async () => Response.json({id:'100000000000000001', bot:true}), 1);
  await assert.rejects(exchange({...flow, provider:'discord'}));
  fetch.mock.mockImplementationOnce(async () => Response.json({error:'détail confidentiel'}, {status:400}));
  await assert.rejects(exchange({...flow, provider:'discord'}), {message:'La connexion au fournisseur a échoué.'});
  fetch.mock.mockImplementationOnce(async () => { throw new Error('détail confidentiel'); });
  await assert.rejects(exchange({...flow, provider:'discord'}), {message:'La connexion au fournisseur a échoué.'});
});

function issueGoogleToken(claims = {}, key = googleKeys.privateKey) {
  const now = Math.floor(Date.now()/1000);
  return new SignJWT({
    iss:googleOrigin, aud:fake.GOOGLE_CLIENT_ID,
    nonce:flow.nonce, sub:'subject-google', email:'other@example.invalid', iat:now, exp:now+300, ...claims
  }).setProtectedHeader({alg:'RS256', kid:'google'}).sign(key);
}

test('Google vérifie le jeton signé et renvoie seulement le sujet stable', async () => {
  const id_token = await issueGoogleToken();
  fetch.mock.mockImplementationOnce(async () => Response.json({id_token}));
  assert.equal(await exchange({...flow, provider:'google'}), 'subject-google');
  const [url, post] = fetch.mock.calls[0].arguments;
  assert.equal(url, paths.google);
  assert.equal(post.headers['Content-Type'], 'application/x-www-form-urlencoded');
  assert.equal(post.body.get('redirect_uri'), flow.redirectUri);
  assert.equal(post.body.get('code'), flow.code);
  assert.equal(post.body.get('grant_type'), 'authorization_code');
  assert.equal(post.body.get('code_verifier'), flow.verifier);
  assert.equal(post.body.get('client_secret'), fake.GOOGLE_CLIENT_SECRET);
});

test('Google exige la clé attendue, les dates, le destinataire, l’émetteur, le nonce et le sujet', async () => {
  for (const claims of [
    {iss:'https://autre.invalid'}, {aud:'ailleurs'}, {azp:'ailleurs'}, {exp:0}, {iat:1},
    {nonce:'différent'}, {nonce:undefined}, {sub:''}, {sub:undefined}, null
  ]) {
    const id_token = claims ? await issueGoogleToken(claims) : await issueGoogleToken({}, rsa().privateKey);
    fetch.mock.mockImplementationOnce(async () => Response.json({id_token}));
    await assert.rejects(exchange({...flow, provider:'google'}), {message:'La connexion au fournisseur a échoué.'});
  }
});
