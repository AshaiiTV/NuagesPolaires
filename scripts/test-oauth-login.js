'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {createLocalApp,hashPassword}=require('./helpers/local-app');
const alien='111222333444555666';
const passHash=hashPassword('Alice-audit-123!');

async function fixture(t) {
  let profile=alien, hits=0;
  const app=await createLocalApp({fetchImpl:async (url,options)=>{
    hits++;
    if (url==='https://discord.com/api/oauth2/token') {
      assert.equal(options.body.get('code'),'valid');
      assert.equal(options.body.get('redirect_uri'),app.origin+'/connexion/discord/');
      assert.equal(options.body.get('code_verifier').length,43);
      return Response.json({token_type:'Bearer',scope:'identify',access_token:'FICTION'});
    }
    assert.equal(url,'https://discord.com/api/v10/users/@me');
    assert.equal(options.headers.Authorization,'Bearer FICTION');
    return Response.json({id:profile,username:'Admin'});
  }});
  t.after(async()=>{ await app.close(); assert.deepEqual(app.errors,[]); });
  Object.assign(app.env,{DISCORD_APPLICATION_ID:'111111111111111111',DISCORD_OAUTH_PKCE_ONLY:'true'});
  const alice=await app.cookie('alice'),bob=await app.cookie('bob');
  const call=(action,body={},session)=>app.call('auth',{action,...body},session);
  async function begin(session, opts={}) {
    const provider=opts.provider || 'discord';
    const start=await call('oauth_start',{provider,mode:session?'link':'login',...(session?{passHash}:{}),...opts},session);
    assert.equal(start.status,200,JSON.stringify(start.data));
    const u=new URL(start.data.url);
    assert.equal(u.searchParams.get('redirect_uri'),app.origin+'/connexion/'+provider+'/');
    assert.match(start.headers['Set-Cookie'],/^__Host-np_oauth=.+HttpOnly; Secure; SameSite=Strict$/);
    const binding=start.headers['Set-Cookie'].split(';')[0];
    const cookie=[binding,session].filter(Boolean).join('; ');
    return (args={}, override=cookie)=>call('oauth_finish',{...(args.error?{}:{code:'valid'}),provider,state:u.searchParams.get('state'),...args},override);
  }
  return {app,call,begin,alice,bob,hits:()=>hits,change:()=>{profile='999888777666555444';}};
}

test('Association explicite, connexion, rôle local, déliaison et absence de données externes dans les comptes',async t=>{
  const {app,call,begin,alice,bob,change}=await fixture(t);
  const snapshot=(await app.read('accounts')).value;
  assert.deepEqual((await call('oauth_status')).data,{ok:true,providers:['discord'],linked:[]});
  assert.equal((await call('oauth_start',{provider:'google',mode:'login'})).status,503);
  assert.equal((await call('oauth_start',{provider:'discord',mode:'link',passHash})).status,401);
  assert.equal((await call('oauth_start',{provider:'discord',mode:'link',passHash:hashPassword('faux')},alice)).status,403);
  assert.equal((await (await begin())()).data.result,'unlinked');
  assert.equal((await (await begin(alice))()).data.result,'linked');
  assert.deepEqual((await call('oauth_status',{},alice)).data.linked,['discord']);
  assert.deepEqual((await call('oauth_status',{},bob)).data.linked,[]);
  assert.equal((await (await begin(bob,{passHash:hashPassword('Bob-audit-123!')}))()).data.result,'conflict');
  const answer=await (await begin(null,{remember:true}))();
  assert.equal(answer.data.result,'ok');
  assert.equal(answer.data.role,'joueur');
  assert.equal(answer.data.pid,'p_alice');
  assert.match(answer.headers['Set-Cookie'],/^np_session=.+HttpOnly; Secure; SameSite=Strict; Max-Age=/);
  const session=answer.headers['Set-Cookie'].split(';')[0];
  assert.deepEqual((await app.read('accounts')).value,snapshot);
  assert.equal((await call('verify',{},session)).data.name,'Alice');
  const table=(await app.database.query('SELECT * FROM np_login_links')).rows;
  assert.equal(table.length,1);
  assert.doesNotMatch(JSON.stringify([table,(await app.read('np_audit_log')).value,answer.data]),/FICTION|111222333444555666/);
  change();
  assert.equal((await (await begin(alice))()).data.result,'conflict');
  assert.equal((await call('oauth_unlink',{provider:'discord',passHash:hashPassword('faux')},alice)).status,403);
  assert.equal((await call('oauth_unlink',{provider:'discord',passHash},alice)).status,200);
  assert.deepEqual((await call('oauth_status',{},alice)).data.linked,[]);
});

test('Le navigateur, la session, le fournisseur et la durée sont vérifiés avant tout échange',async t=>{
  const {app,call,begin,alice,bob,hits}=await fixture(t);
  const own=await begin(alice);
  assert.equal((await own({},bob)).status,400);
  assert.equal((await own({state:'F'.repeat(43)})).status,400);
  assert.equal((await own({iss:'https://accounts.google.com'})).data.result,'error');
  assert.equal((await own()).status,400);
  assert.equal((await (await begin())({error:'access_denied'})).data.result,'cancel');
  const expired=await begin();
  await app.database.exec("UPDATE np_login_flows SET expires_at=now()-interval '1 minute'");
  assert.equal((await expired()).status,400);
  const out=await begin(alice);
  await call('logout',{},alice);
  assert.equal((await out()).data.result,'error');
  assert.equal(hits(),0);
  assert.equal((await app.database.query('SELECT * FROM np_login_links')).rows.length,0);
});

test('Seuls Discord et Google sont proposés, une ancienne association Apple reste inactive et intacte', async t=>{
  const {app,call,begin,alice,hits}=await fixture(t);
  Object.assign(app.env,{GOOGLE_CLIENT_ID:'fixture-google',GOOGLE_CLIENT_SECRET:'fixture-secret'});
  const finish=await begin(null,{provider:'google'});
  assert.equal((await finish({error:'access_denied'})).data.result,'cancel');
  const created=app.accounts.find(a=>a.id==='alice').createdAt;
  await app.database.query("INSERT INTO np_login_links (provider,subject_hash,account_id,account_created) VALUES ('apple','ancienne','alice',$1)",[created]);
  assert.deepEqual((await call('oauth_status',{},alice)).data,{ok:true,providers:['discord','google'],linked:[]});
  for (const action of ['oauth_start','oauth_finish','oauth_unlink']) {
    const response=await call(action,{provider:'apple',mode:'link',passHash},alice);
    assert.equal(response.status,400);
    assert.equal(response.data.error,'Service inconnu.');
  }
  assert.equal(hits(),0);
  assert.equal((await app.database.query("SELECT * FROM np_login_links WHERE provider='apple' AND subject_hash='ancienne'")).rows.length,1);
});

test('La récupération administrative retire la connexion externe et bloque la réutilisation', async t=>{
  const {app,call,begin,alice}=await fixture(t);
  assert.equal((await (await begin(alice))()).data.result,'linked');
  const login=await begin();
  assert.equal((await login()).data.result,'ok');
  assert.equal((await login()).status,400);
  assert.equal((await call('admin_reset_password',{accountId:'alice'},await app.cookie('admin'))).status,200);
  assert.equal((await (await begin())()).data.result,'unlinked');
  assert.equal((await app.database.query('SELECT * FROM np_login_links')).rows.length,0);
});
