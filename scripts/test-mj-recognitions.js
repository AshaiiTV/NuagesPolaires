'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createLocalApp } = require('./helpers/local-app');
process.env.NP_JWT_SECRET = require('node:crypto').randomBytes(32).toString('hex');
const { createStore } = require('../netlify/functions/_shared/mj-store');
const { build } = require('../assets/js/mj-profile');
const { native } = require('../assets/js/serments');

const id = n => String(833000000000000000n + BigInt(n));
const playerId = 'p_alice';
let app;
before(async () => { app = await createLocalApp(); });
after(async () => { await app?.close(); });

async function setup(n, extra = {}) {
  const guildId = app.env.DISCORD_GUILD_ID = id(n);
  const channelId = id(101);
  const discordId = id(102);
  const posts = [];
  const readPlayers = async () => (await app.read('players')).value;
  const getPlayer = async () => (await readPlayers()).find(p => p.id === playerId);
  const change = async props => app.seed('players', (await readPlayers()).map(p => p.id === playerId ? {...p, ...props} : p));
  await app.seed('players', app.players);
  await change({classe: 'Duelliste', level: 2, xp: 15, xpMax: 60});
  const store = createStore({
    sql: app.sql, readPlayers, guild: () => guildId,
    sendApproved: async message => { posts.push(message); return {id: id(550 + n)}; },
    ...extra
  });
  const d = store.dossiers;
  await d.manage({action:'dossier_link', playerId, discordId}, 'admin');
  await d.manage({action:'dossier_watch', enabled:true, channelId, channelName:'Quai',cursor:id(200)}, 'admin');
  async function choices(count=1) {
    await app.sql`UPDATE np_mj_channels SET next_poll=now() WHERE guild_id=${guildId}`;
    const claim = await d.claimChannel();
    const messages = Array.from({length:count}, (_,i) => ({
      text:'Je tiens ma promesse numéro ' + i + ' malgré les risques.', playerId, discordId,
      messageId:id(201+i), createdAt: new Date(Date.now() + i * 3600000).toISOString()
    }));
    await d.ingest(claim, {messages, cursor:messages.at(-1).messageId});
    while (true) {
      const job = await d.resonance.claim();
      if (!job) break;
      await d.resonance.finish(job, job.messages.filter(m=>!m.context).map(m => ({
        sourceIds:[m.id], quote:m.text, summary:m.text, style:'B', traits:['Honneur','Loyauté'],
        weight:4, founding:true, path:"Lame d'Honneur"
      })));
    }
  }
  async function draft() {
    await Promise.all([store.syncRecognitions(),store.syncRecognitions()]);
    const ready = (await store.list()).filter(d => d.status === 'ready');
    assert.equal(ready.length, 1);
    return store.get(ready[0].id);
  }
  return { d, store, posts, draft, choices, getPlayer, change };
}

const publish = (store, draft) => store.review({...draft, action:'publish'},'mj');

test('Analyse privée, brouillon automatique sans /mj et confirmation manuelle unique du style', async () => {
  const {store,posts,draft,choices,getPlayer} = await setup(1);
  await choices();
  const response = await app.call('mj-panel',{action:'resonance',playerId},await app.cookie('mj'));
  assert.equal(response.status,200);
  assert.equal(response.data.resonance.decision.name, native.Duelliste.bB.nom);
  for (const action of ['resonance','resonance_exclude']) {
    assert.equal((await app.call('mj-panel',{action,playerId},await app.cookie('alice'))).status,403);
  }
  const first = await draft();
  assert.equal(first.recognition.kind,'style');
  assert.match(first.text,/Taille Double/);
  assert.doesNotMatch(first.text,/promesse|Honneur|Loyauté|score|%/);
  assert.equal(posts.length,0);
  assert.equal((await getPlayer()).branch,'Aucune');
  const saved = await store.review({action:'save',id:first.id,revision:first.revision,text:first.text+' ✦'},'mj');
  assert.equal((await getPlayer()).branch,'Aucune');
  const results = await Promise.allSettled([publish(store,saved),publish(store,saved)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(posts.length,1);
  assert.equal(posts[0].content,saved.text);
  const player = await getPlayer();
  assert.equal(player.branch,native.Duelliste.bB.nom);
  assert.equal(player.xp,15);
  assert.doesNotMatch(JSON.stringify(player),/promesse|Honneur|Loyauté|score|bindingId/);
  await store.syncRecognitions();
  assert.equal((await store.list()).length,1);
});

test('La voie révélée au niveau 10 conserve la progression de la branche et les conditions d’éveil', async () => {
  const {store, draft, choices, getPlayer, change} = await setup(2);
  await change({level:9,branch:'Taille Double'});
  await choices(20);
  await store.syncRecognitions();
  assert.equal((await store.list()).length,0);
  await change({level:10});
  const ready = await draft();
  assert.equal(ready.recognition.kind,'evolution');
  const sent = await publish(store, ready);
  assert.equal(sent.status,'sent');
  const player = await getPlayer();
  assert.equal(player.sermentEveille.name,"Lame d'Honneur");
  assert.equal(player.branch,'Taille Double');
  assert.equal(build(player).rank,'Aguerri');
  const alice = await app.cookie('alice');
  for (const [service,body] of [['auth',{action:'session_bundle'}],['db',{action:'get',key:'players'}]]) {
    const {data} = await app.call(service,body,alice);
    assert.match(JSON.stringify(data), /Duel Juré/);
    assert.doesNotMatch(JSON.stringify(data), /Sentence du Duel|Honneur.*Loyauté|bindingId|resonance|sourceIds/);
  }
  assert.deepEqual(build(player).abilities.map(a=>a.name).sort(),['Duel Juré','Taille Double']);
  const next = build({...player,level:11});
  assert.match(next.abilities.find(a=>a.name==='Taille Double').effect,/\b26\b/);
  assert.ok(!next.abilities.some(a=>a.name==='Sentence du Duel'));
  assert.ok(build({...player,level:13}).abilities.some(a=>a.name==='Sentence du Duel'));
  assert.equal(build({...player,classe:'Arcaniste'}).rank,'Basique');
  await store.syncRecognitions();
  assert.equal((await store.list()).length,1);
});

test('Correction dans le dossier, réévaluation et archivage sans envoi', async () => {
  const {store,d,posts,choices,draft,getPlayer} = await setup(3);
  await choices();
  const first = await draft();
  const eventId = (await d.resonance.get(playerId)).events[0].id;
  const exclude = async excluded => app.call('mj-panel',{action:'resonance_exclude',playerId,eventId,excluded},await app.cookie('mj'));
  assert.equal((await exclude(true)).data.resonance.decision,null);
  await assert.rejects(publish(store,first),e=>e.panelStatus===409);
  await store.syncRecognitions();
  assert.equal((await store.get(first.id)).status,'archived');
  assert.equal((await exclude(false)).data.resonance.decision.kind,'style');
  const next = await draft();
  await store.review({...next,action:'archive'},'mj');
  await store.syncRecognitions();
  assert.equal((await store.list()).filter(d=>d.status==='ready').length,0);
  assert.equal(posts.length,0);
  assert.equal((await getPlayer()).branch,'Aucune');
});

test('Un envoi incertain n’accorde aucune capacité et ne sera pas rejoué', async () => {
  const {store,choices,draft,getPlayer} = await setup(4,{sendApproved:async()=>{throw new Error('inconnu');}});
  await choices();
  assert.equal((await publish(store,await draft())).status,'uncertain');
  await store.syncRecognitions();
  assert.equal((await store.list()).length,1);
  assert.equal((await getPlayer()).branch,'Aucune');
});

test('Une modification staff pendant l’envoi reste prioritaire', async () => {
  const fixture = await setup(5,{sendApproved:async()=>{
    await fixture.change({branch:native.Duelliste.bA.nom});
    return {id:id(701)};
  }});
  await fixture.choices();
  const sent = await publish(fixture.store,await fixture.draft());
  assert.equal(sent.status,'sent');
  assert.match(sent.error,/vérifie le dossier/);
  assert.equal((await fixture.getPlayer()).branch,native.Duelliste.bA.nom);
});

test('Un changement de famille garde les traits sans attribuer un style étranger', async () => {
  const {store,choices,draft,change,d,posts} = await setup(6);
  await choices();
  const old = await draft();
  await change({classe:'Croisé'});
  const updated = await d.resonance.get(playerId);
  assert(updated.traits.find(t=>t.name==='Loyauté').score > 0);
  assert.equal(updated.decision,null);
  assert(updated.styleEvidence.every(s=>s.weight===0));
  await assert.rejects(publish(store,old),e=>e.panelStatus===409);
  await store.syncRecognitions();
  assert.equal((await store.get(old.id)).status,'archived');
  assert.equal(posts.length,0);
});

test('La reconnaissance ne remplace ni ne périme la scène classique dans le même salon', async () => {
  const {store,choices,draft,posts} = await setup(7,{
    dispatch:async()=>{}, readScene:async()=>[{id:id(210),content:'Je reste sur le quai.'}],
    generateDraft:async ({previous})=>{
      assert.equal(previous,'');
      return {text:'La brume descend sur les quais.',sources:[]};
    }
  });
  await choices();
  const award = await draft();
  const request = n => store.enqueue({id:id(n),guildId:id(7),channelId:id(101),requestedBy:'mj'});
  await request(302);
  await store.generate(id(302));
  assert.equal((await store.get(id(302))).status,'ready');
  await publish(store,award);
  assert.equal((await store.get(id(302))).outdated,false);
  await request(610);
  await store.generate(id(610));
  assert.equal((await store.get(id(610))).status,'ready');
  assert.equal(posts.length,1);
});

test('Un changement de salon bloque le brouillon précédent avant tout envoi', async () => {
  const {store,choices,draft,d,posts} = await setup(8);
  await choices();
  const old = await draft();
  await d.manage({action:'dossier_watch', enabled:true, channelId:id(104), channelName:'Tour',cursor:id(400)},'admin');
  await app.sql`UPDATE np_mj_channels SET next_poll=now()+interval '1 minute'
    WHERE guild_id=${id(8)} AND channel_id=${id(101)}`;
  const claim = await d.claimChannel();
  await d.ingest(claim,{cursor:id(401),messages:[{
    text:'Je monte à la tour.',playerId,discordId:id(102),messageId:id(401),createdAt:new Date(Date.now()+5000).toISOString()
  }]});
  await d.resonance.finish(await d.resonance.claim(),[]);
  assert.equal((await store.resonance({action:'resonance',playerId})).draftId,undefined);
  await assert.rejects(publish(store,old),e=>e.panelStatus===409);
  const next = await draft();
  assert.equal(next.channelId,id(104));
  assert.equal((await store.get(old.id)).status,'archived');
  assert.equal(posts.length,0);
});
