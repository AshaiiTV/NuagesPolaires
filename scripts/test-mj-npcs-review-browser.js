'use strict';

// Scènes, comptes et réponses fictifs. L’API du panel est interceptée intégralement.
const assert = require('node:assert/strict');
const path = require('node:path');
const {engine} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');
const button = (root,name) => root.getByRole('button',{name,exact:true});

async function capture(page,name) {
  const selector = '#panel-mj,.mj-shortcuts,.mj-shortcuts .mj-button,.mj-main,.mj-scene-npcs,.mj-world-confirm,.mj-npc-fact,.mj-npc-identity,.mj-actions';
  const overflow = await page.locator(selector).evaluateAll(nodes => nodes.filter(el =>
    el.scrollWidth > el.clientWidth + 1).map(el=>el.className));
  assert.deepEqual(overflow,[],name);
  if (process.env.MJ_SCREENSHOT_DIR) {
    await page.screenshot({path:path.join(process.env.MJ_SCREENSHOT_DIR,'panel-pnj-'+name+'-'+page.viewportSize().width+'.png'),animations:'disabled'});
  }
}

async function check(ctx, app, width) {
  const page = await ctx.newPage();
  const now = new Date().toISOString();
  await page.clock.install({time:new Date(now)});
  page.setDefaultTimeout(9500);
  page.on('pageerror', e => app.errors.push(e.message));
  const kael = {id:'p_kael',name:'Kaël'};
  const meren = {id:'npc-1',name:'Mérén',role:'Marchand itinérant',life:'alive',
    voice:'Il pose ses conditions à mi-voix.',goal:'Retrouver sa caravane.',hint:'Une pièce tourne entre ses doigts.',
    relations:[{targetId:kael.id,name:kael.name,stance:'Reconnaissant',reason:'Kaël l’a tiré des décombres de la mairie.'}],
    memories:[{kind:'promise',text:'Il doit une faveur à Kaël.'}],secret:'Secret absent de la scène.'};
  const known = {id:'fait',topic:'Entrée',text:'Le marchand a fermé la porte.'};
  const world = {name:'Taverne',placeKey:'taverne',version:6,stale:false,
    npcs:[meren],npcPlayers:[kael],npcWarnings:[],facts:[known]};
  const promise = {kind:'promise',npcId:meren.id,name:meren.name,playerId:kael.id,important:true,
    text:'Mérén montrera une page du registre à Kaël après la fermeture.',
    quote:'Mérén promet à Kaël de lui montrer une page du registre après la fermeture.'};
  const relation = {kind:'relation',npcId:meren.id,name:meren.name,playerId:kael.id,important:false,
    text:'Mérén confie sa plume à Kaël.',value:'Confiant',quote:'Mérén confie sa plume à Kaël.'};
  const door = {topic:'Entrée',previousId:known.id,text:'La porte est verrouillée.',important:true,quote:'La clef tourne dans la serrure.'};
  const draft = {id:'1410000000000000001',guildId:'810000000000000011',channelId:'810000000000000010',
    channelName:'taverne',status:'ready',revision:3,createdAt:now,world,
    text:'Mérén défait le lacet du registre. '+promise.quote+' '+relation.quote+' '+door.quote,
    automatic:{lastAt:now,participants:['Kaël'],messageCount:1,reason:'Kaël demande à consulter le registre. Mérén peut lui répondre.'},
    sources:[{kind:'message',id:'810000000000000021',turn:1,label:'Kaël',excerpt:'Tu me laisses voir ton registre ?'}]};
  const ticket='preuve-locale';
  let preview = {ticket,unavailable:false,items:[door],npcItems:[promise,relation],npcWarnings:[]};
  const calls = [];
  const sent = () => calls.filter(c=>c.action==='publish');
  let empty=false;
  await page.route('**/*', route => route.request().url().startsWith(app.origin+'/') ? route.continue() : route.abort());
  await page.route('**/.netlify/functions/mj-panel',route=>{
    const params=route.request().postDataJSON();
    calls.push(params);
    const reply = data => route.fulfill({json:{ok:true,...data}});
    if (params.action==='list') {
      const {placeKey,name,stale,npcStale,version}=world;
      return reply({drafts:empty ? [] : [{...draft,world:{placeKey,name,stale,npcStale,version}}],
        configuration:{ai:true,discord:false,worldPending:1,npcPending:2,tracking:{enabled:true,watched:5,linked:9,errors:0,pending:1,lastSync:now}}});
    }
    if (params.action==='get') return reply({draft});
    if (params.action==='preview_effects') return reply({world:preview});
    if (params.action==='publish') return reply({draft:{...draft,status:'sent',revision:4}});
    throw Error('Action imprévue au test du panel PNJ · '+params.action);
  });
  await page.goto(app.origin+'/#panel-mj');
  const main=page.locator('.mj-main');
  const controls=main.locator('.mj-scene-npcs');
  const open=button(page,'Registre des PNJ');
  const verify=button(main,'Vérifier l’envoi');
  const dialog=page.locator('.mj-world-confirm[open]');
  const back=button(dialog,'Retour');
  const send=button(dialog,'Valider et envoyer sur Discord');
  const changes=dialog.locator('.mj-npc-fact');
  const first=changes.first(), second=changes.nth(1);
  await controls.waitFor();
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await open.locator('.mj-npc-count').innerText(),'2');
  await capture(page,'scene');
  // La vue du registre possède son propre parcours. Ici, on vérifie les arguments du raccourci.
  await page.evaluate(()=>{
    window.opened=[];
    window.npOpenMjNpcs=({npcId,placeKey,active})=>window.opened.push([npcId||null,placeKey||null,active()]);
  });
  await open.click();
  await main.locator('.mj-scene-world summary').click();
  await button(main,'PNJ du lieu').click();
  await main.locator('.mj-scene-world summary').click();
  await controls.locator('summary').press('Enter');
  await controls.getByText('Il doit une faveur à Kaël.').waitFor();
  assert.ok(!(await controls.innerText()).includes(meren.secret));
  if (width<760) await controls.evaluate(el=>el.scrollIntoView({block:'center'}));
  await capture(page,'relations');
  await button(controls,'Ouvrir la fiche de Mérén').click();
  assert.deepEqual(await page.evaluate(()=>window.opened),[[null,null,true],[null,'taverne',true],[meren.id,'taverne',true]]);
  await verify.click();
  await first.waitFor();
  assert.equal(await dialog.locator('.mj-preview').innerText(),draft.text);
  assert.equal(await changes.count(),2);
  assert(await first.getByLabel('Rappel en tête-à-tête avec Kaël').isChecked());
  assert.equal(await second.locator('.mj-npc-permission').count(),0);
  assert(await send.isDisabled());
  assert(await second.getByLabel('Retenir',{exact:true}).isChecked());
  assert.match(await second.innerText(),/Reconnaissant → Confiant/);
  if (width<760) await first.evaluate(el=>el.scrollIntoView({block:'center'}));
  await capture(page,'arbitrage');
  await button(dialog,'2 décisions en attente · Voir').click();
  assert(await first.getByLabel('Confirmer').evaluate(el=>el===document.activeElement));
  await dialog.getByLabel('Remplacer',{exact:true}).check();
  assert(await send.isDisabled());
  assert(await button(dialog,'1 décision en attente · Voir').isVisible());
  await first.getByLabel('Confirmer').check();
  assert(await send.isEnabled());
  assert(await dialog.locator('.mj-next-decision').isHidden());
  await button(second,'Corriger').click();
  const revised = 'Mérén laisse Kaël tenir sa plume.';
  await second.getByLabel('Résumé à retenir').fill(revised);
  assert(await send.isDisabled());
  await second.getByLabel('Confirmer').check();
  assert(await send.isEnabled());
  await first.getByLabel('Écarter').check();
  assert(await first.locator('.mj-npc-permission').isHidden());
  await first.getByText(/La phrase reste/).waitFor();
  assert.equal(await dialog.locator('.mj-preview').innerText(),draft.text);
  assert.equal(sent().length,0);
  await send.click();
  await main.getByText('Envoyé',{exact:true}).waitFor();
  assert.equal(sent().length,1);
  assert.deepEqual(sent()[0].world,{ticket,decisions:[{choice:'accept',topic:door.topic,text:door.text,important:true,previousId:known.id}],
    additions:[],day:null,npcDecisions:[{choice:'dismiss'},{choice:'accept',text:revised,important:true}]});
  // Un avertissement de présence exige une vérification même sans changement du lieu.
  world.npcWarnings=['Vérifie si Mérén a entendu cet échange.'];
  preview={ticket,items:[],unavailable:false,npcItems:[{...promise,kind:'move',value:'caserne'},
    {...promise,kind:'life',value:'wounded'},{kind:'create',name:'Aude',value:'Éclaireuse',text:'Aude prend la relève.',quote:'Aude prend la relève.',important:true}],
    npcWarnings:world.npcWarnings};
  await page.reload();
  await main.getByText(world.npcWarnings[0]).waitFor();
  await verify.click();
  await changes.nth(2).waitFor();
  assert.equal(await dialog.getByText(world.npcWarnings[0]).count(),1);
  assert.match(await first.innerText(),/Taverne → Caserne/);
  assert.match(await second.innerText(),/En vie → Blessure/);
  for (const card of await changes.all()) await card.getByLabel('Écarter').check();
  assert(await send.isDisabled());
  await dialog.getByRole('checkbox',{name:/J’ai vérifié la cohérence/}).check();
  assert(await send.isEnabled());
  await back.click();
  world.npcWarnings=[];
  await page.reload();
  for (const items of [undefined,[{...promise,npcId:'absent'}],[{...relation,playerId:'absent'}]]) {
    preview={ticket,items:[],unavailable:false,npcItems:items};
    await verify.click();
    await dialog.getByRole('alert').waitFor();
    assert(await send.isDisabled());
    await back.click();
  }
  // Les corrections ne doivent jamais rendre deux souvenirs identiques.
  const memory={...promise,kind:'memory',important:false};
  preview={ticket,items:[],unavailable:false,npcItems:[memory,{...memory,text:'Une note différente.'},{...promise,kind:'reveal'}]};
  await verify.click();
  assert(!(await changes.nth(2).getByRole('checkbox').isChecked()));
  await changes.nth(2).getByText('Privé MJ').waitFor();
  await first.getByRole('checkbox').uncheck();
  await first.getByText('Privé MJ').waitFor();
  await changes.nth(2).getByLabel('Confirmer').check();
  assert(await send.isEnabled());
  await button(second,'Corriger').click();
  await second.getByLabel('Résumé à retenir').fill(memory.text.toUpperCase());
  await second.getByLabel('Confirmer').check();
  await second.getByText(/écarte le doublon/).waitFor();
  assert(await send.isDisabled());
  await first.getByLabel('Écarter').check();
  assert(await send.isEnabled());
  await back.click();
  preview={ticket,items:[],unavailable:false,npcItems:[{...promise,kind:'goal'}]};
  await verify.click();
  await first.getByText(/Objectif actuel/).waitFor();
  assert(await send.isDisabled());
  await back.click();
  preview={ticket,items:[],unavailable:false,npcItems:[promise],npcWarnings:[]};
  const editor=main.locator('#mj-response');
  await editor.fill('Ma correction avant changement de PNJ.');
  await verify.click();
  await first.waitFor();
  world.stale = world.npcStale = draft.outdated = true;
  await page.clock.fastForward(31000);
  await dialog.waitFor({state:'hidden'});
  await button(main,'Copier mon texte').waitFor();
  assert.equal(await editor.inputValue(),'Ma correction avant changement de PNJ.');
  page.once('dialog',d=>d.accept());
  await button(main,'Recharger le brouillon').click();
  await main.getByText('Les PNJ de cette scène ont changé').waitFor();
  assert(await verify.isHidden());
  assert(await button(main,'Réexaminer la scène').isVisible());
  assert.equal(sent().length,1);
  empty=true;
  await page.reload();
  await button(page,'Essayer une scène').click();
  assert(await open.isHidden());
}

(async()=>{
  const app=await createLocalApp({httpPreview:engine.name()==='webkit',
    fetchImpl:()=>{throw new Error('Réseau interdit dans ce test.');}});
  let browser;
  try {
    browser=await engine.launch();
    for(const [role,width,height] of [['mj',1440,960],['admin',390,844],['mj',320,700]]){
      const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',hasTouch:width<760});
      await ctx.addCookies([{name:'np_session',value:(await app.cookie(role)).slice('np_session='.length),url:app.origin,httpOnly:true}]);
      await check(ctx,app,width);
      await ctx.close();
      console.log('PNJ de la scène et arbitrages du panel vérifiés à',width,'px');
    }
    assert.deepEqual(app.errors,[]);
  } finally {
    await browser?.close();
    await app.close();
  }
})().catch(err=>{console.error(err); process.exitCode=1;});
