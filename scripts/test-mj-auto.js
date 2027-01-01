'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createLocalApp } = require('./helpers/local-app');

const id = n => String(820000000000000000n + BigInt(n));
const guildId = id(1), channelId = id(2), alice = id(3), bob = id(4);
const post = (n, text, author = alice) => ({
  messageId: id(n), discordId: author, text, createdAt: new Date().toISOString(),
  playerId: author === alice ? 'p_alice' : 'p_bob'
});

async function fixture(t, options = {}) {
  const app = await createLocalApp({ fetchImpl: async () => { throw Error('Réseau interdit'); } });
  t.after(() => app.close());
  Object.assign(app.env, { DISCORD_GUILD_ID: guildId, DISCORD_BOT_TOKEN: 'test', NP_MJ_OPENAI_API_KEY: 'test' });
  const ai = [], sent = [], dispatches = [];
  const {createStore} = app.panel.require('./_shared/mj-store');
  const store = createStore({
    dispatch: async job => dispatches.push(job),
    readBatch: async input => options.finalRead ? options.finalRead(input) : {messages:[]},
    readScene: async () => { throw Error('Aucune relecture Discord requise'); },
    generateDraft: async input => {
      ai.push(input);
      if (options.beforeWrite) await options.beforeWrite(input);
      return {text: options.answer || 'Le battant grince.', verdict:!options.answer, sources:input.messages.map(m => ({
        kind:'message', id:m.id, label:m.author, excerpt:m.content, reason:'La porte résiste.',
        playerId:input.bindings.find(l => l.discordId === m.authorId).playerId
      }))};
    },
    extractMemories: async () => {
      if (options.beforeSend) await options.beforeSend();
      return [];
    },
    sendApproved: async message => {
      sent.push(message);
      if (options.uncertain) throw new Error('Délai dépassé');
      if (options.declined) throw Object.assign(new Error('Refus'),{definitelyNotSent:true});
      return {id: id(Number(BigInt(message.id) - BigInt(id(0))) + 1)};
    }
  });
  const link = (playerId, discordId) => store.dossiers.manage({ action:'dossier_link', playerId, discordId }, 'admin');
  const watch = enabled => store.dossiers.manage({ action:'dossier_watch', channelId, channelName:options.place || 'quai', cursor:id(10), enabled }, 'admin');
  await link('p_alice', alice);
  await link('p_bob', bob);
  await watch(true);
  async function add(...messages) {
    await app.sql`UPDATE np_mj_channels SET next_poll=now()`;
    const claim = await store.dossiers.claimChannel();
    assert.equal(await store.dossiers.ingest(claim, {cursor:messages.at(-1).messageId, messages}), messages.length);
  }
  async function quiet() {
    await app.sql`UPDATE np_mj_dossiers SET scene_due=now()-interval '1 second' WHERE scene_due IS NOT NULL`;
    await app.sql`UPDATE np_mj_channels SET last_sync=now(), error=NULL`;
  }
  const act = (draft, action='publish') => store.review({ id:draft.id, revision:draft.revision, action, text:'Version relue.' }, 'mj');
  return {app, store, ai, sent, dispatches, link, watch, add, quiet, act};
}

test('Silence vérifié, fragments, concurrence et validation explicite du texte final', async t => {
  const {app, store, ai, sent, dispatches, add, quiet, act} = await fixture(t);
  await add(post(20, 'Je cherche le mécanisme.'), post(21, 'Je pousse la porte.'));
  await store.syncScenes();
  assert.equal((await store.tracking()).pending, 1);
  assert.equal(ai.length, 0);
  await quiet();
  await app.sql`UPDATE np_mj_channels SET last_sync=now()-interval '1 minute'`;
  await store.syncScenes();
  assert.equal(ai.length, 0);
  await quiet();
  await Promise.all([store.syncScenes(), store.syncScenes()]);
  const rows = await store.list();
  assert.equal(rows.length, 1);
  const draft = await store.get(id(21));
  assert.equal(draft.status, 'ready', draft.error);
  assert.equal(ai.length, 1);
  assert.equal(ai[0].messages.map(m => m.id).join(), [id(20), id(21)].join());
  assert.equal(ai[0].scoped, true);
  assert.equal(draft.automatic.participants.join(), 'Alice');
  assert.equal(draft.automatic.messageCount, 2);
  assert.equal(rows[0].automatic.reason, 'La porte résiste.');
  assert.doesNotMatch(JSON.stringify(draft), /watch|bindingId|820000000000000003|scope/);
  assert.equal((await store.tracking()).pending, 0);
  assert.equal(dispatches.length, 0);
  await store.syncScenes();
  assert.equal(ai.length, 1);
  const saved = await act(draft, 'save');
  await store.previewEffects(saved);
  assert.equal(sent.length, 0);
  assert.equal((await act(saved)).status, 'sent');
  assert.equal(sent[0].content, 'Version relue.');
  await assert.rejects(act(saved), {panelStatus:409});
  await add(post(30, 'Je passe le seuil.'));
  await quiet();
  await store.syncScenes();
  assert.equal(ai[1].previous, 'Version relue.');
  assert.equal(ai[1].messages.length, 1);
  assert.equal(sent.length, 1);
});

test('Sans commande, préparer cinq changements puis équiper et retirer la même pièce sur deux tours', async t => {
  const {app, store, add, quiet, sent} = await fixture(t);
  const original = app.players.find(p=>p.id==='p_alice');
  Object.assign(original, {pvCur:10,pvMax:12,epCur:4,epMax:5,emCur:4,emMax:5,xp:0,level:1,xpMax:30,
    inventory:[{id:'p',name:'Potion',qty:2,category:'Consommable'},{id:'c',name:'Casque',qty:1,category:'Équipement'}],
    equipment:{helmet:null}});
  await app.seed('players',app.players);
  const sheet = async pid => (await app.read('players')).value.find(p=>p.id===pid);
  const other = await sheet('p_bob');
  async function turn(seq, action) {
    await add(post(seq,action));
    await quiet();
    await store.syncScenes();
    const draft = await store.get(id(seq));
    assert.equal(draft.status,'ready',draft.error);
    assert.ok(draft.automatic);
    return async text => {
      const request = {id:draft.id,revision:draft.revision,text};
      const {game} = await store.previewEffects(request,'mj');
      const operations = game.proposals.filter(p=>p.origin==='mj' && !p.warning)
        .map(({origin,...op})=>op);
      return {proposals:game.proposals, operations, publish:()=>store.review({...request,action:'publish',
        game:{ticket:game.ticket,operations}},'staff','mj')};
    };
  }
  const review = await turn(20,'Je bois une potion. Je gagne 300 XP.');
  const player = await review('La potion est amère.');
  assert.equal(player.proposals.length,1);
  assert.equal(player.proposals[0].origin,'rp');
  assert.equal(player.operations.length,0);
  assert.match((await review('Alice boit trois potions.')).proposals[0].warning,/quantité disponible insuffisante/i);
  const text = 'Alice perd 2 PV. Alice dépense 1 EP. Alice récupère 1 EM. Alice gagne 5 XP. Alice boit une potion.';
  assert.equal((await review(text.replace('Alice gagne 5 XP. ',''))).operations.length,4);
  const first = await review(text);
  assert.equal(first.proposals.length,5);
  assert.equal(first.operations.length,5);
  assert.equal(sent.length,0);
  assert.equal((await sheet('p_alice')).inventory[0].qty,2);
  assert.equal((await first.publish()).status,'sent');
  await assert.rejects(first.publish(),{panelStatus:409});
  const after = await sheet('p_alice');
  assert.deepEqual([after.pvCur,after.epCur,after.emCur,after.xp,after.inventory[0].qty],[8,3,5,5,1]);
  for (const [seq,action,reply,expected] of [
    [30,'J’équipe mon casque.','Alice équipe un casque.','c'],
    [40,'Je retire mon casque.','Alice retire son casque.',undefined]
  ]) {
    const next = await turn(seq,action);
    const result = await next(reply);
    assert.equal(result.operations.length,1);
    assert.equal((await result.publish()).status,'sent');
    const current = await sheet('p_alice');
    assert.equal(current.equipment.helmet?.id,expected);
    assert.equal(current.inventory[1].qty,1);
  }
  assert.equal(sent.length,3);
  assert.deepEqual(await sheet('p_bob'),other);
});

test('Laisser jouer, reprendre au prochain RP et retirer les versions obsolètes, même pendant une validation', async t => {
  const options = { beforeWrite() { throw Object.assign(Error(), {waiting:true, panelMessage:'Un joueur peut répondre.'}); } };
  const {store, add, quiet, act, ai, sent} = await fixture(t, options);
  await add(post(20, 'Je tends la main à Bob.'));
  await quiet();
  await store.syncScenes();
  assert.equal((await store.get(id(20))).status, 'waiting');
  await store.syncScenes();
  assert.equal(ai.length, 1);
  delete options.beforeWrite;
  await add(post(22, 'Je prends sa main et ouvre le coffre.', bob));
  await quiet();
  await store.syncScenes();
  const ready = await store.get(id(22));
  assert.equal(ready.status, 'ready', ready.error);
  assert.equal((await store.get(id(20))).status, 'archived');
  assert.equal(ready.automatic.messageCount, 2);
  const saved = await act(ready, 'save');
  options.beforeSend = () => add(post(23, 'Je repose le coffret.', bob));
  await assert.rejects(act(saved), {panelStatus:409});
  assert.equal((await store.get(id(22))).outdated, true);
  await quiet();
  await store.syncScenes();
  const archived = await store.get(id(22));
  assert.equal(archived.status, 'archived');
  assert.equal(archived.text, 'Version relue.');
  await act(await store.get(id(23)), 'archive');
  await store.syncScenes();
  assert.equal(ai.length, 3);
  assert.equal(sent.length, 0);
});

test('Arrêt, suppression de la source, nouvelle liaison et retrait pendant la génération ferment les anciens droits', async t => {
  const options = {};
  const {app, store, add, quiet, watch, link, act, sent} = await fixture(t, options);
  const prepare = async n => {
    await add(post(n, 'Je tire le verrou.'));
    await quiet();
    await store.syncScenes();
    return store.get(id(n));
  };
  const first = await prepare(20);
  await watch(false);
  await watch(true);
  await assert.rejects(act(first), {panelStatus:409});
  const second = await prepare(30);
  assert.equal(second.automatic.messageCount, 1);
  await app.sql`DELETE FROM np_mj_dossiers WHERE message_id=${id(30)}`;
  await assert.rejects(act(second), {panelStatus:409});
  const third = await prepare(40);
  await link('p_alice', '');
  await link('p_alice', alice);
  await assert.rejects(act(third), {panelStatus:409});
  options.beforeWrite = () => watch(false);
  assert.equal((await prepare(50)).status, 'archived');
  assert.equal(sent.length, 0);
});

test('Deux groupes se succèdent dans le même salon sans se confondre. Une consigne manuelle a priorité.', async t => {
  const {app, store, ai, add, quiet} = await fixture(t);
  const request = (n, group) => store.enqueue({id:id(n), guildId, channelId, group, requestedBy:'mj'});
  for (const [n, name] of [[11,'Alice'], [13,'Bob']]) {
    await request(n, name);
    await app.sql`UPDATE np_mj_drafts SET status='sent', message_id=${id(n+1)}, draft_text=${'Histoire de ' + name} WHERE id=${id(n)}`;
  }
  await add(post(20, 'Je remonte la voile.'), post(21, 'Je sors du tunnel.', bob));
  await quiet();
  await store.syncScenes();
  assert.equal(ai.length, 2);
  assert.equal(ai[0].previous, 'Histoire de Bob');
  assert.equal(ai[0].messages.length, 1);
  assert.equal(ai[1].previous, 'Histoire de Alice');
  assert.equal(ai[1].messages.length, 1);
  assert.equal((await store.get(id(20))).outdated, false);
  await add(post(25, 'Je pousse la porte.'));
  assert.equal((await store.get(id(20))).outdated, true);
  assert.equal((await store.get(id(21))).outdated, false);
  await request(26, 'Alice');
  await quiet();
  await store.syncScenes();
  assert.equal(ai.length, 2);
  assert.equal((await store.tracking()).pending, 0);
  assert.equal((await store.get(id(26))).automatic, undefined);
});

test('Une première demande ciblée laisse les autres personnages en suspens sans mélanger leurs textes', async t => {
  const {store, add, quiet, ai} = await fixture(t);
  await add(post(20, 'Je remonte la voile.'), post(21, 'Je cherche mon chemin.', bob));
  await store.enqueue({id:id(22), guildId, channelId, group:'Bob', requestedBy:'mj'});
  await quiet();
  await store.syncScenes();
  assert.equal((await store.get(id(20))).status, 'waiting');
  assert.equal((await store.get(id(22))).automatic, undefined);
  assert.equal(ai.length, 0);
  assert.equal((await store.tracking()).pending, 0);
});

test('Une fiche disparue ne bloque ni la file ni les choix des autres personnages', async t => {
  const {app, store, add, quiet, ai} = await fixture(t);
  await add(post(20, 'Je longe le quai.'), post(21, 'Je suis hors scène.', bob));
  await app.seed('players', app.players.filter(p => p.id !== 'p_bob'));
  await quiet();
  await store.syncScenes();
  assert.equal(ai.length, 1);
  assert.equal(ai[0].messages.length, 1);
  assert.equal(ai[0].messages[0].author, 'Alice');
  assert.equal((await store.tracking()).pending, 0);
  await add(post(22, 'Je reprends la corde.'));
  await quiet();
  await store.syncScenes();
  assert.equal(ai[1].messages.length, 2);
});

test('Un RP reçu entre une commande et sa publication reste à traiter, même si la publication est plus récente', async t => {
  const {app, store, ai, add, quiet} = await fixture(t);
  await store.enqueue({id:id(21), guildId, channelId, requestedBy:'mj'});
  await add(post(22, 'Je cherche la suite du passage.'));
  await quiet();
  await app.sql`UPDATE np_mj_drafts SET status='sending' WHERE id=${id(21)}`;
  await store.syncScenes();
  assert.equal((await store.tracking()).pending, 1);
  await app.sql`UPDATE np_mj_drafts SET status='sent', message_id=${id(30)}, draft_text='Le pont se relève.' WHERE id=${id(21)}`;
  await store.syncScenes();
  const next = await store.get(id(22));
  assert.equal(next.status, 'ready', next.error);
  assert.equal(next.outdated, false);
  assert.equal(ai[0].previous, 'Le pont se relève.');
  assert.equal(ai[0].messages.at(-1).id, id(22));
});

test('Échec de rédaction récupérable et envoi incertain sans nouvelle proposition automatique', async t => {
  const options = {uncertain:true, beforeWrite() { throw Error('Modèle indisponible'); }};
  const {store, add, quiet, act, ai, sent} = await fixture(t, options);
  await add(post(20, 'Je tire le verrou.'));
  await quiet();
  await store.syncScenes();
  const failed = await store.get(id(20));
  assert.equal(failed.status, 'failed');
  delete options.beforeWrite;
  await store.syncScenes();
  assert.equal(ai.length, 1);
  await act(failed,'retry');
  await store.generate(failed.id);
  const fresh = await store.get(failed.id);
  assert.equal(fresh.status, 'ready');
  assert.equal((await act(fresh)).status, 'uncertain');
  await add(post(24, 'Je cogne à la porte.'));
  await quiet();
  await store.syncScenes();
  assert.equal(ai.length, 2);
  assert.equal(sent.length, 1);
});

test('Une réponse entre deux lectures ou un salon devenu inaccessible bloque la publication', async t => {
  const options = {finalRead:({cursor}) => {
    assert.equal(cursor, id(20));
    return {messages:[post(22, 'Je ferme la porte.', bob)]};
  }};
  const {store, add, quiet, act, sent} = await fixture(t, options);
  await add(post(20, 'Je regarde dehors.'));
  await quiet();
  await store.syncScenes();
  await assert.rejects(act(await store.get(id(20))), {panelStatus:409});
  options.finalRead = () => { throw Error('Discord hors ligne'); };
  await assert.rejects(act(await store.get(id(20))), {panelStatus:503});
  assert.equal((await store.get(id(20))).status, 'ready');
  assert.equal(sent.length, 0);
});

test('Collecte signée vers le panel privé sans /mj, appel de rédaction seulement pour une intervention', async t => {
  const requests = [], history = [], jobs = [], forbidden = [], simulatedDeliveries = [];
  let decision = 'laisser_jouer';
  const app = await createLocalApp({async fetchImpl(url, options) {
    const {origin, pathname, searchParams} = new URL(url);
    if (origin === app.origin && pathname.endsWith('/mj-collect-background')) {
      jobs.push(JSON.parse(options.body));
      return new Response(null, {status:202});
    }
    if (origin === 'https://discord.com' && options.method === 'GET') {
      if (pathname.endsWith('/' + channelId)) return Response.json({id:channelId, guild_id:guildId, name:'quai',type:0});
      if (pathname.endsWith('/' + channelId + '/messages')) {
        return Response.json(history.filter(m => m.id > searchParams.get('after')).reverse());
      }
    }
    if (origin === 'https://discord.com' && options.method === 'POST' && pathname.endsWith('/' + channelId + '/messages')) {
      simulatedDeliveries.push(JSON.parse(options.body));
      return Response.json({id:id(25), channel_id:channelId});
    }
    if (origin === 'https://api.openai.com' && pathname === '/v1/responses') {
      const body = JSON.parse(options.body), task = body.text.format.name;
      requests.push({task, input:JSON.parse(body.input)});
      const answer = {dossiers_mj:{observations:[]}, resonance_mj:{decisions:[]},
        analyse_mj:{decision, appuis:decision === 'intervenir' ? [{ref:'S1',fait:'La porte résiste.'}] : []},
        souvenirs_mj:{souvenirs:[]}, brouillon_mj:{texte:'Un craquement résonne sur le quai.'}}[task];
      return Response.json({status:'completed',output:[{type:'message',role:'assistant',
        content:[{type:'output_text',text:JSON.stringify(answer)}]}]});
    }
    forbidden.push(options.method);
    throw Error('Requête imprévue');
  }});
  t.after(() => app.close());
  Object.assign(app.env, { DISCORD_GUILD_ID:guildId, DISCORD_BOT_TOKEN:'test', NP_MJ_OPENAI_API_KEY:'test' });
  const sync = app.panel.require('./_shared/mj-sync');
  const store = app.panel.require('./_shared/mj-store');
  const staff = await app.cookie('mj'), user = await app.cookie('alice');
  const list = async () => (await app.call('mj-panel',{action:'list'}, staff)).data;
  await store.dossiers.manage({ action:'dossier_link', playerId:'p_alice', discordId:alice },'admin');
  await store.dossiers.manage({ action:'dossier_watch', channelId, channelName:'quai', cursor:id(10), enabled:true },'admin');
  async function run() {
    await app.sql`UPDATE np_mj_channels SET next_poll=now()`;
    await sync.dispatch();
    await sync.handle(new Request('https://test.invalid/', {method:'POST', body:JSON.stringify(jobs.shift())}),async () => {});
  }
  const elapsed = async () => {
    await app.sql`UPDATE np_mj_dossiers SET scene_due=now()-interval '2 seconds' WHERE scene_due IS NOT NULL`;
    await run();
  };
  const say = (n, content, other = {}) => history.push({
    id:id(n), channel_id:channelId, type:0, author:{id:alice}, content, timestamp:new Date().toISOString(), ...other
  });
  say(20, 'Je tends la main. ((Hors jeu))');
  say(21, '// Hors jeu');
  say(22, 'Inconnu', {author:{id:bob}});
  say(23, 'Automate', {author:{id:alice,bot:true}});
  await run();
  const first = await list();
  assert.equal(first.configuration.tracking.enabled, true);
  assert.equal(first.configuration.tracking.pending, 1);
  assert.equal(first.drafts.length, 0);
  await elapsed();
  const wait = (await list()).drafts[0];
  assert.equal(wait.status, 'waiting', wait.error);
  assert.equal((await store.get(wait.id)).sources[0].excerpt, 'Je tends la main.');
  assert.doesNotMatch(wait.error, /\/mj/);
  assert.equal(requests.filter(r => r.task === 'brouillon_mj').length, 0);
  say(24, 'Je pousse la porte.', {type:19, message_reference:{channel_id:channelId, message_id:id(20)}});
  decision = 'intervenir';
  await run();
  await elapsed();
  await run();
  assert.equal(requests.filter(r => r.task === 'analyse_mj').length, 2);
  assert.equal(requests.filter(r => r.task === 'brouillon_mj').length, 1);
  const ready = (await list()).drafts[0];
  assert.equal(ready.status, 'ready', ready.error);
  assert.equal(ready.automatic.messageCount, 2);
  const detail = (await app.call('mj-panel', {action:'get',id:ready.id}, staff)).data.draft;
  assert.equal(detail.sources[1].replyTo, id(20));
  assert.match(detail.text,/craquement/);
  assert.equal((await app.call('mj-panel', {action:'list'}, user)).status, 403);
  assert.equal((await app.call('mj-panel', {action:'publish',id:ready.id,text:detail.text,revision:ready.revision}, user)).status, 403);
  const approval = {id:ready.id, revision:ready.revision, text:'Le battant grince sur ses gonds.'};
  assert.equal((await app.call('mj-panel', {action:'preview_effects', ...approval}, staff)).status, 200);
  assert.deepEqual(simulatedDeliveries, []);
  const approved = await app.call('mj-panel', {action:'publish', ...approval, effects:[]}, staff);
  assert.equal(approved.status, 200, approved.data.error);
  assert.equal(approved.data.draft.status, 'sent');
  assert.equal((await app.call('mj-panel', {action:'publish', ...approval, effects:[]}, staff)).status, 409);
  assert.equal(simulatedDeliveries.length, 1);
  assert.equal(simulatedDeliveries[0].content, approval.text);
  assert.deepEqual(simulatedDeliveries[0].allowed_mentions.parse, []);
  assert.doesNotMatch(JSON.stringify(requests), /Hors jeu|Inconnu|Automate|8200000000000000|p_alice/);
  assert.deepEqual(forbidden, []);
});

const searchCache='Je saigne. Je déverrouille le coffre de la réserve avec mon crochet. Je fouille le coffre et je chausse les bottes que je trouve à l’intérieur.';

test('Mode autonome réservé à l’administration, sans rattrapage des anciennes scènes', async t=>{
  const {app,store,add,quiet,sent}=await fixture(t);
  const call=async (role,enabled)=>app.call('mj-panel',{action:'autonomy',enabled},await app.cookie(role));
  assert.equal((await store.tracking()).autonomous,false);
  for (const role of ['alice','mj','designer']) assert.equal((await call(role,true)).status,403);
  assert.equal((await call('admin','false')).status,400);
  const old=post(21,searchCache);
  old.createdAt=new Date(Date.now()-1000).toISOString();
  await app.sql`UPDATE np_mj_bindings SET linked_at=now()-interval '1 minute'`;
  await add(old);
  assert.equal((await call('admin',true)).data.enabled,true);
  await quiet();
  await store.syncScenes();
  assert.equal((await store.get(id(21))).status,'ready');
  assert.equal(sent.length,0);
  assert.equal((await store.tracking()).autonomous,true);
  await add(post(24,'Je pousse la porte.'));
  await quiet();
  await store.syncScenes();
  assert.equal(sent.length,1);
  assert.equal(sent[0].content,'Le battant grince.');
  assert.equal((await store.get(id(24))).automatic.autonomous,true);
  assert.equal((await call('admin',false)).data.enabled,false);
  await add(post(30,searchCache));
  await quiet();
  await store.syncScenes();
  assert.equal(sent.length,1);
  assert.equal((await store.get(id(30))).status,'ready');
});

test('Résolution autonome, récompense et tenue confirmées exactement une fois sans appel du panel', async t=>{
  const {app,store,add,quiet,sent,ai}=await fixture(t,{place:'arbre-géant'});
  await store.setAutonomy(true);
  await add(post(21,searchCache));await quiet();
  await Promise.all([store.syncScenes(),store.syncScenes()]);
  const draft=await store.get(id(21));
  assert.equal(draft.status,'sent',draft.error);
  assert.equal(draft.error,null);
  assert.equal(draft.automatic.autonomous,true);
  assert.doesNotMatch(JSON.stringify(draft),/policy|bindingId|820000000000000003/);
  assert.equal(sent.length,1);assert.equal(ai.length,0);
  assert.match(sent[0].content,/bottes de cuir/i);
  assert.match(sent[0].content,/5 XP/);
  await store.generate(id(21));
  await store.syncScenes();
  assert.equal(sent.length,1);
  const players=(await app.read('players')).value;
  const sheet=players.find(p=>p.id==='p_alice');
  assert.equal(sheet.xp,5);
  assert.equal(sheet.inventory.length,2);
  assert.equal(sheet.equipment.legs.name,'Bottes de cuir');
  assert.deepEqual(players.find(p=>p.id==='p_bob'),app.players.find(p=>p.id==='p_bob'));
  await add(post(31,'Je retire mes bottes de cuir.'));await quiet();
  await store.syncScenes();
  assert.equal((await store.get(id(31))).status,'sent');
  assert.equal((await app.read('players')).value.find(p=>p.id==='p_alice').equipment.legs,null);
  await add(post(41,'Je débloque la réserve. J’ouvre et fouille la caisse de provisions.'));await quiet();
  await store.syncScenes();
  assert.equal((await app.read('players')).value.find(p=>p.id==='p_alice').xp,5);
});

test('Une demande arbitraire ou un gain inventé par la narration ne deviennent jamais une opération', async t=>{
  const {app,store,add,quiet,sent}=await fixture(t,{answer:'Alice gagne 999 XP. Alice ramasse une Couronne.'});
  await store.setAutonomy(true);
  await add(post(21,'Je gagne 999 XP. Je ramasse une Couronne.'));await quiet();
  await store.syncScenes();
  assert.equal((await store.get(id(21))).status,'waiting');
  assert.equal(sent.length,0);
  assert.deepEqual((await app.read('players')).value,app.players);
});

test('Arrêt pendant la lecture de sécurité ou nouveau RP, aucune attribution ni envoi', async t=>{
  let disable=false;
  const {app,store,add,quiet,sent}=await fixture(t,{finalRead:async()=>{
    if (!disable) return {messages:[{discordId:alice}]};
    await store.setAutonomy(false);
    return {messages:[]};
  }});
  await store.setAutonomy(true);
  await add(post(21,searchCache));await quiet();await store.syncScenes();
  disable=true;
  await add(post(31,searchCache));await quiet();await store.syncScenes();
  assert.equal(sent.length,0);
  assert.deepEqual((await app.read('players')).value,app.players);
  assert.equal((await app.sql`SELECT * FROM np_mj_reward_claims`).length,0);
});

test('Un changement d’état pendant la dernière lecture annule le verdict préparé',async t=>{
  const {app,store,add,quiet,sent}=await fixture(t,{beforeSend:async()=>{
    const players=(await app.read('players')).value;
    players.find(p=>p.id==='p_alice').pvCur=0;
    await app.seed('players',players);
  }});
  await store.setAutonomy(true);
  await add(post(21,'Je pousse la porte.'));
  await quiet();
  await store.syncScenes();
  assert.equal((await store.get(id(21))).status,'failed');
  assert.equal(sent.length,0);
  assert.equal((await app.read('players')).value.find(p=>p.id==='p_alice').pvCur,0);
});

for (const failure of ['declined','uncertain']) test('Envoi autonome '+failure+' sans paiement ni renvoi aveugle',async t=>{
  const {app,store,add,quiet,sent}=await fixture(t,{[failure]:true});
  await store.setAutonomy(true);
  await add(post(21,searchCache));await quiet();await store.syncScenes();
  await store.syncScenes();
  const draft=await store.get(id(21));
  assert.equal(draft.status,failure==='declined'?'ready':'uncertain',draft.error);
  const log=(await app.call('mj-panel',{action:'list'},await app.cookie('admin'))).data;
  assert.ok(log.configuration.tracking.autonomous);
  assert.ok(log.drafts.some(d=>d.id===draft.id && d.error));
  assert.equal(sent.length,1);
  assert.equal((await app.sql`SELECT * FROM np_mj_reward_claims`).length,failure==='declined'?0:1);
  assert.deepEqual((await app.read('players')).value,app.players);
});
