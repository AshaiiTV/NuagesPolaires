'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createLocalApp } = require('./helpers/local-app');

const guildId = '820000000000000001';
const discordId = '820000000000000002';
const stranger = '820000000000000003';
const pier = '820000000000000010';
const forest = '820000000000000011';
const playerId = 'p_alice';
const trigger = (job, method = 'POST') => new Request('https://test.invalid/', {
  method, ...(method === 'POST' ? { body: JSON.stringify(job) } : {})
});

test('Planification du suivi sur la seule version publiée, avec signature dédiée', async t => {
  const { default: schedule, config } = await import('../netlify/functions/mj-collect-schedule.mjs');
  const { default: collect } = await import('../netlify/functions/mj-collect-background.mjs');
  const sync = require('../netlify/functions/_shared/mj-sync');
  const env = {
    DISCORD_GUILD_ID: guildId, DISCORD_BOT_TOKEN: 'test', NP_SITE_URL: 'https://test.invalid',
    NP_JWT_SECRET: 'test-local-sans-connexion-externe'.repeat(2)
  };
  for (const [key, value] of Object.entries(env)) {
    const saved = process.env[key];
    t.after(() => { if (saved === undefined) delete process.env[key]; else process.env[key] = saved; });
    process.env[key] = value;
  }
  const jobs = [];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(String(url), env.NP_SITE_URL + '/.netlify/functions/mj-collect-background');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.method, 'POST');
    jobs.push(JSON.parse(opts.body));
    return new Response(null, {status:202});
  });
  assert.equal(config.schedule, '* * * * *');
  await schedule(null, { deploy: { published: false } });
  await schedule(null, {});
  assert.equal(jobs.length, 0);
  await schedule(null, { deploy: { published: true } });
  assert.equal(jobs.length, 1);
  assert.ok(sync.validJob(jobs[0]));
  assert.deepEqual(Object.keys(jobs[0]).sort(), ['signature', 'timestamp']);
  process.env.DISCORD_GUILD_ID = stranger;
  assert.equal(sync.validJob(jobs[0]), false);
  await collect(trigger(jobs[0]));
  delete process.env.DISCORD_BOT_TOKEN;
  await schedule(null, { deploy: { published: true } });
  assert.equal(jobs.length, 1);
});

test('Deux lieux alimentent le même dossier privé sans /mj, puis le rappel suit les corrections et l’arrêt', async t => {
  const queues = [], drafts = [], reads = [], prompts = [], unexpected = [];
  let limited = false, failAnalysis = false;
  const rooms = new Map([[pier, 'quai'], [forest, 'bois']]);
  const history = new Map([[pier, []], [forest, []]]);
  let next = 820000000000000100n;
  function say(channel, content, id = discordId) {
    const message = {
      id: String(next++), type: 0, timestamp: new Date().toISOString(), channel_id: channel,
      author: {id, username:'pseudo-compte'}, member: {nick: 'Bob'}, content
    };
    history.get(channel).push(message);
    return message.id;
  }
  const app = await createLocalApp({async fetchImpl(url, options) {
    const {origin, pathname, searchParams} = new URL(url);
    if (origin === app.origin && ['/.netlify/functions/mj-collect-background', '/.netlify/functions/mj-generate-background'].includes(pathname)) {
      (pathname.endsWith('collect-background') ? queues : drafts).push(JSON.parse(options.body));
      return new Response(null, {status:202});
    }
    if (origin === 'https://api.openai.com' && pathname === '/v1/responses') {
      const request = JSON.parse(options.body);
      const task = request.text.format.name, input = JSON.parse(request.input);
      prompts.push({task,input});
      if (failAnalysis) return new Response(null, {status:429});
      const result = task === 'dossiers_mj' ? {
        observations: input.sources.map(s => ({ref:s.ref, type:'action', citation:s.contenu.split('!')[0].trim()}))
      } : task === 'analyse_mj' ? { decision: 'intervenir', appuis:[{ref:'S1',fait:'Le chemin se dégage.'}]} : {texte:'La pluie cesse.'};
      return Response.json({status:'completed',output:[{
        type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify(result)}]
      }]});
    }
    const [, , , , channel, part] = pathname.split('/');
    if (origin === 'https://discord.com' && options.method === 'GET' && rooms.has(channel)) {
      reads.push(channel);
      if (limited) return new Response('erreur interne privée', {status:429, headers:{'retry-after':'240'}});
      if (!part) return Response.json({id:channel,guild_id:guildId,type:0,name:rooms.get(channel)});
      if (part === 'messages') {
        const after = searchParams.get('after'), before = searchParams.get('before');
        return Response.json(history.get(channel).filter(m => (!after || m.id > after) &&
          (!before || m.id < before)).reverse().slice(0, Number(searchParams.get('limit'))));
      }
    }
    unexpected.push([options.method,pathname]);
    throw new Error('Requête imprévue.');
  }});
  t.after(() => app.close());
  const sync = app.panel.require('./_shared/mj-sync');
  const store = app.panel.require('./_shared/mj-store');
  const [admin, mj, user] = await Promise.all(['admin','mj','alice'].map(app.cookie));
  const call = (action, data = {}, cookie = mj) => app.call('mj-panel', {playerId,action,...data}, cookie);
  async function panel(action='dossier', data, cookie) {
    const result = await call(action, data, cookie);
    assert.equal(result.status, 200, result.data.error);
    assert.equal(result.headers['Cache-Control'], 'no-store');
    return result.data;
  }
  async function pass() {
    await sync.dispatch();
    const job = queues.shift();
    assert.ok(sync.validJob(job));
    await sync.handle(trigger(job), async ms => assert.ok(ms >= 0 && ms <= 30_000));
  }
  const advance = async () => {
    await app.sql`UPDATE np_mj_channels SET next_poll = now()`;
    await app.sql`UPDATE np_mj_dossiers SET available_at = now() WHERE pending`;
  };
  const watch = (channelId,enabled) => panel('dossier_watch', {
    channelId, enabled, cursor:'100000000000000000', channelName:'mensonge'
  }, admin);
  const local = await panel('dossier_add', {type:'ability',text:'Note hors serveur.'});
  assert.equal(local.configured, false);
  assert.equal(local.entries.length, 1);
  Object.assign(app.env, { DISCORD_GUILD_ID:guildId, DISCORD_BOT_TOKEN:'test-only' });
  assert.equal((await call('dossier',{},null)).status,401);
  for (const action of ['dossier','dossier_add','dossier_edit','dossier_delete','dossier_link','dossier_watch']) {
    assert.equal((await call(action,{enabled:true,channelId:pier},user)).status,403);
  }
  assert.equal((await call('dossier_watch',{channelId:pier,enabled:true})).status,403);
  assert.equal((await call('dossier_link',{discordId})).status,403);
  assert.equal((await call('dossier_watch',{channelId:'invalide',enabled:true},admin)).status,400);
  assert.equal(reads.length,0);
  await panel('dossier_link',{discordId},admin);
  say(pier,'Ancien message.');
  say(forest,'Ancien message.');
  assert.equal((await watch(pier,true)).channels[0].channelName,'quai');
  assert.equal((await watch(forest,true)).channels.length,2);
  const first = say(pier,'Je hisse la voile ! Suite du texte. ((aparté))');
  say(pier,'// Pause');
  say(forest,'Intrus.',stranger);
  say(forest,'Je déplie la carte.');
  const timestamp = Date.now();
  reads.length = 0;
  await sync.handle(trigger({timestamp, signature:store.signedJob(pier,timestamp)}));
  await sync.handle(trigger({}, 'GET'));
  await sync.handle(trigger({timestamp, signature:'incorrect'}));
  assert.equal(reads.length,0);
  await Promise.all([pass(),pass()]);
  assert.equal(reads.length,4);
  const pending = await panel();
  assert.equal(pending.pending,2);
  assert.equal(pending.ai,false);
  assert.equal(pending.counts.rp,2);
  assert.equal(pending.discordId,undefined);
  assert.equal(prompts.length,0);
  assert.doesNotMatch(JSON.stringify(pending), /Ancien|Pause|Intrus|aparté|pseudo-compte|hors serveur/);
  assert.equal((await panel('dossier',{playerId:'p_bob'})).entries.length,0);
  app.env.NP_MJ_OPENAI_API_KEY = 'test-only';
  failAnalysis = true;
  await pass();
  assert.equal((await panel()).pending,2);
  failAnalysis = false;
  await advance();
  await pass();
  const complete = await panel();
  assert.deepEqual(complete.counts,{rp:2,action:2});
  assert.equal(complete.pending,0);
  assert.equal(complete.entries.find(e=>e.messageId === first && e.type === 'action').quote,'Je hisse la voile');
  assert.doesNotMatch(JSON.stringify(prompts), /8200000000000000|p_alice|aparté|Intrus|Ancien|pseudo-compte/);
  assert.equal(drafts.length,0);
  const id = String(next++);
  await store.enqueue({id,guildId,channelId:forest,channelName:'bois',requestedBy:'admin',instruction:''});
  assert.ok(store.validJob(drafts.shift()));
  await store.generate(id);
  const draft = (await panel('get',{id})).draft;
  assert.equal(draft.status,'ready',draft.error);
  assert.equal(draft.sources[0].playerId,playerId);
  assert.match(JSON.stringify(draft.sources.filter(s=>s.kind === 'memory')),/hisse la voile/);
  assert.doesNotMatch(JSON.stringify(prompts.slice(-2)), /Suite du texte|aparté|pseudo-compte/);
  const source = complete.entries.find(e=>e.type === 'rp' && e.messageId === first);
  await panel('dossier_delete',{entryId:source.id,revision:source.revision});
  await advance();
  await pass();
  assert.equal((await panel()).entries.length,2);
  assert.doesNotMatch(JSON.stringify((await panel('get',{id})).draft.sources),/hisse la voile/);
  await watch(forest,false);
  say(forest,'Pendant la pause.');
  await advance();
  reads.length = 0;
  limited = true;
  await pass();
  limited = false;
  assert.deepEqual(reads,[pier]);
  const [delayed] = await app.sql`SELECT next_poll > now() + interval '200 seconds' AS delayed
    FROM np_mj_channels WHERE active`;
  assert.equal(delayed.delayed,true);
  assert.doesNotMatch(JSON.stringify(await panel()),/erreur interne privée/);
  await watch(forest,true);
  say(forest,'Je reprends la route.');
  await advance();
  await pass();
  const resumed = await panel();
  assert.equal(resumed.counts.rp,2);
  assert.doesNotMatch(JSON.stringify(resumed), /Pendant la pause|hisse la voile/);
  assert.match(JSON.stringify(resumed), /reprends la route/);
  // Replay the second read without sleeping. An explicit self-injury can
  // update a sheet immediately even with no AI key or /mj invocation.
  delete app.env.NP_MJ_OPENAI_API_KEY;
  const status = async () => (await app.call('db', {action:'player_status'}, user)).data.statuts;
  await advance();
  say(forest,'(( Je suis blessée. ))');
  say(forest,'« Je suis blessée. »');
  say(forest,'Alice est blessée.', stranger);
  await sync.dispatch();
  let waited = 0;
  await sync.handle(trigger(queues.shift()), async ms => {
    assert.ok(ms >= 0 && ms <= 12_000);
    if (++waited === 1) {
      assert.deepEqual(await status(), []);
      say(forest,'*Je me blesse à la main.*');
    } else assert.equal((await status())[0]?.id, 'blesse');
    await app.sql`UPDATE np_mj_channels SET next_poll = next_poll - interval '30 seconds'`;
  });
  assert.equal(waited,4);
  assert.deepEqual((await status()).map(s => [s.id,s.source]), [['blesse','rp']]);
  assert.deepEqual((await app.call('db', {action:'player_status'}, await app.cookie('bob'))).data.statuts, []);
  await watch(forest,false);
  say(forest,'Je saigne.');
  await advance();
  await pass();
  assert.deepEqual((await status()).map(s => s.id), ['blesse']);
  assert.equal(drafts.length,0);
  assert.deepEqual(unexpected,[]);
  assert.deepEqual(app.errors,[]);
});

for (const autonomous of [false,true]) test('Quinze lieux et un essai privé, auteur isolé et arrêt, autonomie '+autonomous, async t => {
  const bot = '820000000000000099', initial = '820000000000000100', next = '820000000000000101';
  const rooms = Array.from({length:15}, (_,n) => String(820000000000000020n + BigInt(n)));
  let job, secret = false, checks = 0, pages = 0, tick = 0;
  const messages = [], deliveries = [];
  const app = await createLocalApp({async fetchImpl(url, options) {
    const {origin, pathname, searchParams} = new URL(url);
    if (origin === app.origin && pathname.endsWith('/mj-collect-background')) {
      job = JSON.parse(options.body);
      return new Response(null, {status:202});
    }
    if (origin === 'https://discord.com' && options.method === 'GET') {
      const [, , , , channel, part] = pathname.split('/');
      assert.ok(rooms.includes(channel) || channel === forest);
      if (!part) {
        checks++;
        return Response.json({id:channel,guild_id:guildId,type:0,name:'np-test-atelier',
          permission_overwrites:secret ? [{type:0, id:guildId, deny:'1024'}] : [],
          last_message_id:channel === forest && messages.length ? next : initial});
      }
      pages++;
      if (!searchParams.has('after')) return Response.json([{id:initial,channel_id:forest}]);
      return Response.json(messages.filter(m => m.channel_id===channel && m.id>searchParams.get('after')));
    }
    if (origin === 'https://discord.com' && options.method === 'POST' && pathname.endsWith('/'+forest+'/messages')) {
      deliveries.push(JSON.parse(options.body));
      return Response.json({id:'820000000000000102',channel_id:forest});
    }
    if (origin === 'https://api.openai.com' && pathname === '/v1/responses') {
      const body = JSON.parse(options.body);
      const answer = {dossiers_mj:{observations:[]},resonance_mj:{decisions:[]},
        analyse_mj:{decision:'intervenir',appuis:[{ref:'S1',fait:'Le piège réagit.'}]},
        brouillon_mj:{texte:'Le piège claque.'}}[body.text.format.name];
      return Response.json({status:'completed',output:[{type:'message',role:'assistant',
        content:[{type:'output_text',text:JSON.stringify(answer)}]}]});
    }
    throw Error('Appel non prévu');
  }});
  t.after(() => app.close());
  Object.assign(app.env, { DISCORD_GUILD_ID:guildId, DISCORD_APPLICATION_ID:bot,
    DISCORD_BOT_TOKEN:'test-only',NP_MJ_OPENAI_API_KEY:'test-only' });
  const sync = app.panel.require('./_shared/mj-sync');
  const store = app.panel.require('./_shared/mj-store');
  const d = store.dossiers;
  const manage = body => d.manage(body, 'admin');
  await manage({action:'dossier_link', playerId, discordId});
  assert.equal((await manage({action:'dossier_link', playerId:'p_bob', discordId:bot})).standIn,true);
  for (const id of rooms) await manage({action:'dossier_watch', enabled:true, channelId:id, channelName:'quai', cursor:initial});
  const admin = await app.cookie('admin');
  const trial = {action:'dossier_watch', channelId:forest, trialAuthor:discordId, autonomousTrial:autonomous, playerId:'p_bob', enabled:true};
  assert.equal((await app.call('mj-panel',trial,await app.cookie('mj'))).status,403);
  assert.equal((await app.call('mj-panel',trial,admin)).status,502);
  secret = true;
  assert.equal((await app.call('mj-panel',{...trial,playerId},admin)).status,409);
  assert.equal((await app.call('mj-panel',trial,admin)).status,200);
  assert.equal((await app.call('mj-panel',trial,admin)).status,409);
  checks=pages=0;
  await sync.dispatch();
  await sync.handle(trigger(job), async ms => {
    assert.ok(ms>=0 && ms<=12000);
    tick++;
    if (!autonomous) assert.equal(checks,16*tick);
    if (tick===1) messages.push({id:next,channel_id:forest,author:{id:discordId},type:0,
      timestamp:new Date().toISOString(),content:autonomous?'(( HRP ))\nJe saigne. Je déverrouille le coffre de la réserve avec mon crochet. Je fouille le coffre et je chausse les bottes que je trouve à l’intérieur.':'Je suis brûlé à la main. Que déclenche le piège ?'});
    if (tick===2) {
      const [row] = await app.sql`SELECT extract(epoch from (scene_due-now())) AS left_s FROM np_mj_dossiers WHERE kind='rp'`;
      assert.ok(Number(row.left_s)>0 && Number(row.left_s)<=8);
      await app.sql`UPDATE np_mj_dossiers SET scene_due=now()-interval '1 second' WHERE scene_due IS NOT NULL`;
    }
    await app.sql`UPDATE np_mj_channels SET next_poll=now()`;
  });
  assert.equal(tick,4);
  if (!autonomous) assert.equal(checks,80);
  assert.equal(pages,autonomous?2:1);
  assert.deepEqual((await manage({action:'dossier',playerId})).entries,[]);
  assert.equal((await manage({action:'dossier',playerId:'p_bob'})).counts.rp,1);
  const draft = await store.get(next);
  assert.equal(draft.status,autonomous?'sent':'ready',draft.error);
  assert.equal(deliveries.length,autonomous?1:0);
  if (autonomous) {
    assert.equal(draft.automatic.autonomous,true);
    assert.equal((await store.tracking()).autonomous,false);
    assert.equal(deliveries[0].nonce,next);
    assert.equal(deliveries[0].enforce_nonce,true);
    assert.deepEqual(deliveries[0].allowed_mentions.parse,[]);
    assert.doesNotMatch(deliveries[0].content,/HRP|Alice/);
    const roster=(await app.read('players')).value;
    const bob=roster.find(p=>p.id==='p_bob');
    assert.equal(bob.xp,5);
    assert.equal(bob.statuts[0]?.id,'saignement');
    assert.equal(bob.equipment.legs.name,'Bottes de cuir');
    assert.deepEqual(roster.find(p=>p.id===playerId),app.players.find(p=>p.id===playerId));
  }
  assert.equal(draft.automatic.participants.join(),'Bob');
  await manage({...trial,enabled:false});
  assert.equal((await store.tracking()).watched,15);
  if (!autonomous) assert.equal((await store.get(next)).outdated,true);
  assert.equal((await manage({action:'dossier',playerId})).discordId,discordId);
  assert.deepEqual(app.errors,[]);
});
