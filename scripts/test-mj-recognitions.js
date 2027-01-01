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
  async function choices(count=1, {offset=0, start=201, style='B'}={}) {
    await app.sql`UPDATE np_mj_channels SET next_poll=now() WHERE guild_id=${guildId}`;
    const claim = await d.claimChannel();
    const messages = Array.from({length:count}, (_,i) => ({
      text:'Je tiens ma promesse numéro ' + (start+i) + ' malgré les risques.', playerId, discordId,
      messageId:id(start+i), createdAt: new Date(Date.now() + offset + i * 3600000).toISOString()
    }));
    await d.ingest(claim, {messages, cursor:messages.at(-1).messageId});
    while (true) {
      const job = await d.resonance.claim();
      if (!job) break;
      await d.resonance.finish(job, job.messages.filter(m=>!m.context).map(m => ({
        sourceIds:[m.id], quote:m.text, summary:m.text, style, traits:['Honneur','Loyauté'],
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

test('Style autonome, confirmation minimale et unique sur un choix RP récent malgré deux travailleurs', async () => {
  const {store,choices,posts,getPlayer} = await setup(9);
  await store.setAutonomy(true);
  await choices();
  await Promise.all([store.syncRecognitions(),store.syncRecognitions()]);
  await store.syncRecognitions();
  assert.equal(posts.length,1);
  assert.equal(posts[0].channelId,id(101));
  assert.equal(posts[0].content,'**Alice** · Style reconnu · **Taille Double**');
  assert.equal((await getPlayer()).branch,native.Duelliste.bB.nom);
  const [draft] = await store.list();
  assert.equal(draft.status,'sent');
  assert.equal(draft.recognition.autonomous,true);
  assert.doesNotMatch(JSON.stringify(draft),/trigger|bindings?|event|promesse|score|Honneur|Loyauté/i);
});

test('Évolution autonome au seuil officiel après plusieurs scènes, avec arme et progression héritée', async () => {
  const {store,choices,posts,getPlayer,change} = await setup(10);
  await change({level:10,branch:'Taille Double'});
  await app.sql`UPDATE np_mj_bindings SET linked_at=now()-interval '2 days' WHERE guild_id=${id(10)}`;
  await store.setAutonomy(true);
  await choices(20, {offset:-19*3600000});
  await store.syncRecognitions();
  await store.syncRecognitions();
  assert.equal(posts.length,1);
  assert.equal(posts[0].content,"**Alice** · Évolution reconnue · **Lame d'Honneur**");
  const player = await getPlayer();
  assert.equal(player.sermentEveille.name,"Lame d'Honneur");
  assert.equal(player.arme,player.sermentEveille.weapon);
  assert.equal(player.branch,'Taille Double');
  assert.equal(build(player).rank,'Aguerri');
});

test('Un ancien brouillon, une montée de niveau manuelle ou un nom avec mention ne déclenchent rien', async () => {
  const old = await setup(11);
  await old.choices();
  const draft = await old.draft();
  await old.store.setAutonomy(true);
  await old.store.syncRecognitions();
  assert.equal((await old.store.get(draft.id)).status,'ready');
  assert.equal(old.posts.length,0);
  const manual = await setup(12);
  await manual.store.setAutonomy(true);
  await manual.change({level:1});
  await manual.choices();
  await manual.store.syncRecognitions();
  await manual.change({level:2});
  await manual.store.syncRecognitions();
  assert.equal(manual.posts.length,0);
  assert.equal((await manual.getPlayer()).branch,'Aucune');
  const unsafe = await setup(13);
  await unsafe.store.setAutonomy(true);
  await unsafe.change({name:'Alice @everyone discord.gg/xyz'});
  await unsafe.choices();
  await unsafe.store.syncRecognitions();
  assert.equal(unsafe.posts.length,0);
  assert.equal((await unsafe.getPlayer()).branch,'Aucune');
});

test('Un choix pertinent peut remplacer un ancien brouillon intact sans reprendre son texte ni écraser une édition', async () => {
  for (const n of [20,21]) {
    const {store,choices,posts,draft} = await setup(n);
    await choices();
    const first = await draft();
    if(n===21) await store.review({...first,action:'save',text:first.text+' Texte personnel.'},'mj');
    await store.setAutonomy(true);
    await choices(1,{start:202,style:null});
    await store.syncRecognitions();
    assert.equal(posts.length,0);
    await choices(1,{start:203});
    await store.syncRecognitions();
    assert.equal(posts.length,n===20 ? 1 : 0);
    assert.equal((await store.get(first.id)).status,n===20 ? 'archived' : 'ready');
    if (n===20) {
      assert.notEqual(posts[0].id,first.id);
      assert.equal(posts[0].content,'**Alice** · Style reconnu · **Taille Double**');
    }
  }
});

test('Aucune annonce pour un acte antérieur à l’activation ou dont la source a expiré', async () => {
  for (const n of [22,23]) {
    const {store,choices,posts,getPlayer} = await setup(n);
    await app.sql`UPDATE np_mj_bindings SET linked_at=now()-interval '1 hour' WHERE guild_id=${id(n)}`;
    await store.setAutonomy(true);
    if(n===23) await app.sql`UPDATE np_mj_autonomy SET changed_at=now()-interval '1 hour' WHERE guild_id=${id(n)}`;
    await choices(1,{offset:n===22 ? -10000 : -360000});
    await store.syncRecognitions();
    assert.equal(posts.length,0);
    assert.equal((await getPlayer()).branch,'Aucune');
  }
});

async function busyChannel(n) {
  await app.sql`INSERT INTO np_mj_drafts(id,guild_id,channel_id,channel_name,requested_by,status)
    VALUES (${id(2000+n)},${id(n)},${id(101)},'Quai','mj','sending')`;
  return () => app.sql`UPDATE np_mj_drafts SET status='archived' WHERE id=${id(2000+n)}`;
}

test('Le salon occupé suspend un envoi neuf, la désactivation avec réactivation annule cet envoi', async () => {
  for (const n of [14,15]) {
    const {store,choices,posts,getPlayer} = await setup(n);
    await store.setAutonomy(true);
    await choices();
    const release = await busyChannel(n);
    await store.syncRecognitions();
    assert.equal(posts.length,0);
    if (n===15) {
      await store.setAutonomy(false);
      await store.setAutonomy(true);
    }
    await release();
    await store.syncRecognitions();
    assert.equal(posts.length,n===14 ? 1 : 0);
    assert.equal((await getPlayer()).branch,n===14 ? native.Duelliste.bB.nom : 'Aucune');
    if (n===15) {
      await choices(1,{start:202});
      await store.syncRecognitions();
      assert.equal(posts.length,1);
      assert.equal((await getPlayer()).branch,native.Duelliste.bB.nom);
    }
  }
});

test('Refus et envoi incertain ne donnent aucune progression et ne sont jamais rejoués', async () => {
  for (const n of [16,17]) {
    let attempts=0;
    const {store,choices,getPlayer} = await setup(n,{sendApproved:async()=>{
      attempts++;
      throw Object.assign(new Error('Discord indisponible'),{definitelyNotSent:n===16});
    }});
    await store.setAutonomy(true);
    await choices();
    await store.syncRecognitions();
    await store.syncRecognitions();
    assert.equal(attempts,1);
    assert.equal((await getPlayer()).branch,'Aucune');
    assert.equal((await store.list())[0].status,n===16 ? 'ready' : 'uncertain');
  }
});

test('Essai autonome isolé du mode de campagne, annulé si l’auteur réel est délié', async t => {
  const before = process.env.DISCORD_APPLICATION_ID;
  t.after(() => {
    if (before === undefined) delete process.env.DISCORD_APPLICATION_ID;
    else process.env.DISCORD_APPLICATION_ID = before;
  });
  process.env.DISCORD_APPLICATION_ID=id(102);
  for (const n of [18,19]) {
    const {store,d,choices,getPlayer,posts} = await setup(n);
    const channelId=id(101), trialAuthor=id(103);
    await d.manage({action:'dossier_watch',channelId,enabled:false},'admin');
    await d.manage({action:'dossier_link',playerId:'p_bob',discordId:trialAuthor},'admin');
    await d.manage({action:'dossier_watch',channelId,enabled:true,channelName:'np-test-style',
      cursor:id(200),trialAuthor,playerId,autonomousTrial:true},'admin');
    await choices();
    const release = await busyChannel(n);
    await store.syncRecognitions();
    if(n===19) await d.manage({action:'dossier_link',playerId:'p_bob',discordId:''},'admin');
    await release();
    await store.syncRecognitions();
    assert.equal(posts.length,n===18 ? 1 : 0);
    assert.equal((await getPlayer()).branch,n===18 ? native.Duelliste.bB.nom : 'Aucune');
    assert.equal((await app.read('players')).value.find(p=>p.id==='p_bob').branch,'Aucune');
  }
});
