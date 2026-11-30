'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createLocalApp } = require('./helpers/local-app');
process.env.NP_JWT_SECRET = require('node:crypto').randomBytes(32).toString('hex');
const { createStore, signedJob, validJob } = require('../netlify/functions/_shared/mj-store');

const guildId = '800000000000000001';
const channelId = '800000000000000002';
const id = '800000000000000100';
const nextId = '800000000000000300';

test('La commande génère un seul brouillon. Seule une validation du MJ publie sa version relue.', async t => {
  const app = await createLocalApp();
  t.after(() => app.close());
  app.env.DISCORD_GUILD_ID = guildId;
  const calls = { dispatch: [], scene: [], ai: [], send: [] };
  const draft = { id, guildId, channelId, channelName: 'refuge', requestedBy: 'admin-discord', instruction: 'Iris ouvre la porte.' };
  const store = createStore({
    sql: app.sql, guild: () => guildId,
    readPlayers: async () => app.players,
    readScene: async input => {
      calls.scene.push(input);
      return [{ id: '800000000000000099', author: 'Alice', content: 'Je pousse la porte.' }];
    },
    dispatch: async id => { calls.dispatch.push(id); },
    generateDraft: async input => {
      calls.ai.push(input);
      return {text: 'Le battant grince.', sources: [{kind: 'message', id: 'm1', label: 'Alice', excerpt: 'Je pousse la porte.'}]};
    },
    sendApproved: async input => {
      calls.send.push(input);
      if (input.id === nextId) throw Object.assign(new Error(), {definitelyNotSent:false});
      return {id: '800000000000000200'};
    }
  });
  await store.enqueue(draft);
  await store.enqueue(draft);
  assert.deepEqual(calls.dispatch, [id]);
  await Promise.all([store.generate(id), store.generate(id)]);
  assert.equal(calls.ai.length, 1);
  assert.deepEqual(calls.scene[0], {guildId, channelId, before:id, after:undefined});
  assert.equal(calls.ai[0].instruction, draft.instruction);
  assert.equal(calls.ai[0].players[1].name, 'Alice');
  assert.equal(calls.send.length, 0);
  const initial = await store.get(id);
  assert.equal(initial.status, 'ready');
  assert.equal((await store.list())[0].sources, undefined);

  const call = (action, cookie, extra={}) => app.call('mj-panel',{action,id,...extra},cookie);
  assert.equal((await call('get')).status, 401);
  for (const role of ['alice','designer']) assert.equal((await call('get',await app.cookie(role))).status,403);
  const cookie = await app.cookie('mj');
  const adminCookie = await app.cookie('admin');
  assert.equal((await call('get',cookie)).data.draft.sources[0].label,'Alice');
  assert.equal((await call('list',adminCookie)).data.drafts.length,1);
  assert.equal((await call('register',cookie)).status,403);
  const wrongOrigin = await app.panel.module.exports.handler({httpMethod:'POST',headers:{origin:'https://example.org','content-type':'application/json',cookie},body:'{"action":"list"}'});
  assert.equal(wrongOrigin.statusCode, 403);
  const saved = await call('save',cookie,{text:'Le loquet cède.',revision:initial.revision});
  assert.equal(saved.data.draft.text,'Le loquet cède.');
  assert.equal(calls.send.length,0);
  const approve = {id,action:'publish',revision:saved.data.draft.revision,text:'Le loquet cède sous ta main.'};
  const outcomes = await Promise.allSettled([store.review(approve,'mj'),store.review(approve,'admin')]);
  assert.equal(outcomes.filter(r=>r.status==='rejected' && r.reason.panelStatus===409).length,1);
  assert.deepEqual(calls.send,[{id,guildId,channelId,content:approve.text}]);
  assert.equal((await store.get(id)).status,'sent');

  await store.enqueue({...draft,id:nextId});
  await store.generate(nextId);
  assert.equal(calls.scene[1].after,id);
  assert.equal(calls.ai[1].previous,approve.text);
  const second = await store.get(nextId);
  const uncertain = await store.review({id:nextId,action:'publish',text:second.text,revision:second.revision},'mj');
  assert.equal(uncertain.status,'uncertain');
  await assert.rejects(store.review({id:nextId,action:'publish',text:second.text,revision:uncertain.revision},'mj'),{panelStatus:409});
  assert.equal(calls.send.length,2);

  const accounts = (await app.read('accounts')).value;
  accounts.find(a=>a.id==='mj').role='joueur';
  await app.seed('accounts',accounts);
  assert.equal((await call('get',cookie)).status,403);
});

test('Les erreurs de génération et les refus explicites de Discord restent récupérables', async t => {
  const app=await createLocalApp();
  t.after(()=>app.close());
  let messages=[];
  let reject=true;
  const store=createStore({
    sql:app.sql, guild:()=>guildId, dispatch:async()=>{}, readPlayers:async()=>[],
    readScene:async()=>messages, generateDraft:async()=>({text:'La cloche sonne.',sources:[]}),
    sendApproved:async()=>{if(reject)throw Object.assign(new Error(),{definitelyNotSent:true});return {id:nextId};}
  });
  await store.enqueue({id,guildId,channelId,requestedBy:'admin'});
  await store.generate(id);
  const failed=await store.get(id);
  assert.equal(failed.status,'failed');
  assert.match(failed.error,/RP lisible/);
  const queued=await store.review({action:'retry',id,revision:failed.revision},'mj');
  assert.equal(queued.status,'queued');
  messages=[{id:'m1',author:'Alice',content:'Je tends l’oreille.'}];
  await store.generate(id);
  const first=await store.get(id);
  const refused=await store.review({action:'publish',id,text:first.text,revision:first.revision},'mj');
  assert.equal(refused.status,'ready');
  reject=false;
  const sent=await store.review({action:'publish',id,text:first.text,revision:refused.revision},'mj');
  assert.equal(sent.status,'sent');
  const otherGuild=createStore({sql:app.sql,guild:()=>'800000000000000888'});
  assert.deepEqual(await otherGuild.list(),[]);
  await assert.rejects(otherGuild.get(id), {panelStatus:404});
});

test('Un travail asynchrone nécessite une signature récente et spécifique à la demande', t => {
  t.mock.method(Date,'now',()=>1000000000);
  const original=process.env.NP_JWT_SECRET;
  process.env.NP_JWT_SECRET='local-test-only-worker-secret-long-enough';
  t.after(()=>{if(original===undefined)delete process.env.NP_JWT_SECRET;else process.env.NP_JWT_SECRET=original;});
  const timestamp=Date.now();
  const job={id,timestamp,signature:signedJob(id,timestamp)};
  assert(validJob(job));
  assert.equal(validJob({...job,id:nextId}),false);
  assert.equal(validJob({...job,timestamp:timestamp-600000}),false);
});
