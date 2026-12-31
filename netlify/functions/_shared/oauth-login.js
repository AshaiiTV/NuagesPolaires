'use strict';
// L'identité de connexion ne dépend ni du personnage, ni des liaisons RP du MJ.
// Seul le serveur utilise les identifiants stables, sous forme d'empreintes.
const crypto = require('node:crypto');
const supported = ['discord', 'google', 'apple'];
const issuers = {
  discord: 'https://discord.com', google: 'https://accounts.google.com', apple: 'https://appleid.apple.com'
};
const random = () => crypto.randomBytes(32).toString('base64url');
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const cookieName = '__Host-np_oauth';
const cookie = (value,age) => `${cookieName}=${value}; Max-Age=${age}; Path=/; HttpOnly; Secure; SameSite=Strict`;

function createOAuth({ sql, siteOrigin, getCallerAccount, loadAccounts, verifyPassword,
  validHash, checkLimit, sessionResponse, audit, providers }) {
  // La page de retour lance son POST depuis le site. Aucun assouplissement
  // de SameSite ni exception de provenance sur la fonction d'authentification.
  const allowed = siteOrigin && /^(https:\/\/|http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$)/.test(siteOrigin);
  const redirect = provider => siteOrigin + '/connexion/' + provider + '/';
  const available = provider => allowed && supported.includes(provider) && providers.configured(provider);
  let init;
  async function prepare() {
    if (!init) init = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS np_login_links (
        provider TEXT NOT NULL, subject_hash TEXT NOT NULL, account_id TEXT NOT NULL,
        account_created BIGINT NOT NULL,
        PRIMARY KEY (provider,subject_hash), UNIQUE (provider,account_id)
      )`;
      await sql`CREATE TABLE IF NOT EXISTS np_login_flows (
        proof TEXT PRIMARY KEY, expires_at TIMESTAMPTZ NOT NULL, flow JSONB NOT NULL
      )`;
    })().catch(error => { init = null; throw error; });
    await init;
  }

  async function forget(accountId) {
    // Nettoyage avant suppression ou récupération administrative d'un compte.
    if (!(await sql`SELECT to_regclass('np_login_links') AS existing`)[0]?.existing) return;
    await sql`DELETE FROM np_login_links WHERE account_id = ${accountId}`;
  }
  async function run(event,headers,body,ip) {
    const {action,provider,mode} = body;
    const finish = action === 'oauth_finish';
    const response = (statusCode,data,extra={}) => ({
      statusCode, headers:{...headers,...extra}, body:JSON.stringify({ok:statusCode===200,...data})
    });
    const deny = (status,error) => response(status,{error});
    if (!allowed || event.headers?.origin !== siteOrigin && event.headers?.Origin !== siteOrigin)
      return deny(403,'Origine non autorisée.');
    try {
      if (action === 'oauth_status') {
        const caller = await getCallerAccount(event);
        let linked = [];
        if (caller && (await sql`SELECT to_regclass('np_login_links') AS existing`)[0]?.existing) {
          const rows = await sql`SELECT provider FROM np_login_links WHERE account_id=${caller.account.id}
            AND account_created=${caller.account.createdAt}`;
          linked = rows.map(r=>r.provider).filter(p=>supported.includes(p));
        }
        return response(200,{providers:supported.filter(available),linked});
      }
      if (!supported.includes(provider)) return deny(400,'Service inconnu.');
      if (action !== 'oauth_unlink' && !available(provider)) return deny(503,'Ce service est indisponible.');
      if (finish) {
        const back = result => response(200,{result},{'Set-Cookie':cookie('',0)});
        const saved = String(event.headers.cookie || event.headers.Cookie || '')
          .match(/(?:^|;\s*)__Host-np_oauth=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1];
        if (!saved || typeof body.state !== 'string' || !/^[\w-]{43}$/.test(body.state))
          return deny(400,'Connexion expirée. Réessaie.');
        const proof = digest([saved,body.state,provider].join('.'));
        await prepare();
        // La preuve n'est utilisable que dans le même navigateur, une seule fois.
        const [{flow}={}] = await sql`DELETE FROM np_login_flows WHERE proof=${proof}
          AND expires_at>now() RETURNING flow`;
        if (!flow) return deny(400,'Connexion expirée. Réessaie.');
        if (body.iss !== undefined && body.iss !== issuers[provider]) return back('error');
        if (body.error) return back(body.error==='access_denied' ? 'cancel' : 'error');
        if (typeof body.code !== 'string' || !body.code || body.code.length>4096) return back('error');
        const caller = await getCallerAccount(event);
        if (flow.mode==='link') {
          if (!caller || flow.account!==caller.account.id || flow.session!==caller.payload.logoutRef ||
              flow.version!==caller.account.sessionVersion) return back('error');
        } else if (caller) return back('conflict');
        const subject = await providers.exchange({provider,redirectUri:redirect(provider),
          nonce:flow.nonce,verifier:flow.verifier,code:body.code});
        if (typeof subject!=='string' || !subject || subject.length>255) return back('error');
        const key = digest(provider+'\0'+subject);
        if (flow.mode==='link') {
          const fresh = await getCallerAccount(event);
          if (!fresh || fresh.payload.logoutRef!==flow.session || fresh.account.id!==flow.account)
            return back('error');
          const a = fresh.account;
          const linked = await sql`INSERT INTO np_login_links (provider,subject_hash,account_id,account_created)
            VALUES (${provider},${key},${a.id},${a.createdAt}) ON CONFLICT DO NOTHING RETURNING provider`;
          if (!linked.length) return back('conflict');
          await audit(event,a,'oauth_link',{provider});
          return back('linked');
        }
        const [link] = await sql`SELECT account_id,account_created FROM np_login_links
          WHERE provider=${provider} AND subject_hash=${key}`;
        if (!link) return back('unlinked');
        const a = (await loadAccounts()).find(v=>v.id===link.account_id && v.createdAt===Number(link.account_created));
        if (!a || a.forcePasswordReset) return back('unlinked');
        await audit(event,a,'oauth_login',{provider});
        // L'ancienne preuve est déjà consommée. Son cookie expire seul.
        return sessionResponse(headers,a,200,{remember:flow.remember,result:'ok'});
      }
      if (action!=='oauth_unlink' && (action!=='oauth_start' || !['login','link'].includes(mode)))
        return deny(400,'Choix invalide.');
      const caller = await getCallerAccount(event,true);
      if (mode==='link' || action==='oauth_unlink') {
        if (!caller || caller.account.forcePasswordReset) return deny(401,'Reconnecte-toi avec ton mot de passe.');
        if (!await checkLimit('oauth:confirm:'+caller.account.id)) return deny(429,'Réessaie dans 15 minutes.');
        if (!validHash(body.passHash) || !await verifyPassword(body.passHash,caller.account.pass))
          return deny(403,'Mot de passe incorrect.');
        if (action==='oauth_unlink') {
          await prepare();
          await sql`DELETE FROM np_login_links WHERE account_id=${caller.account.id} AND provider=${provider}`;
          await audit(event,caller.account,'oauth_unlink',{provider});
          return response(200,{});
        }
      } else if (caller) return deny(409,'Déconnecte-toi avant de changer de compte.');
      if (!await checkLimit('oauth:start:'+ip)) return deny(429,'Réessaie dans 15 minutes.');
      const verifier=random(), nonce=random(), state=random(), binding=random();
      const proof=digest([binding,state,provider].join('.'));
      const url=providers.authorizationURL({provider,redirectUri:redirect(provider),state,nonce,verifier});
      const flow={nonce,verifier,mode,remember:body.remember===true,
        ...(caller ? {account:caller.account.id,session:caller.payload.logoutRef,version:caller.account.sessionVersion} : {})};
      await prepare();
      await sql`WITH expired AS (DELETE FROM np_login_flows WHERE expires_at<=now())
        INSERT INTO np_login_flows(proof,expires_at,flow) VALUES(${proof},now()+interval '10 minutes',${JSON.stringify(flow)}::jsonb)`;
      return response(200,{url:String(url)},{'Set-Cookie':cookie(binding,600)});
    } catch {
      // Ne jamais inclure les erreurs brutes du fournisseur, même dans les logs.
      return deny(503,'Connexion indisponible. Réessaie ou utilise ton mot de passe.');
    }
  }
  return {run,forget};
}
module.exports={createOAuth};
