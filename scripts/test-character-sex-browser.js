'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium, webkit } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

const output = path.join(__dirname, '..', 'test-results', 'character-sex');

async function run(engine, width, height, mobile) {
  const app = await createLocalApp({httpPreview:true});
  const browser = await engine.launch();
  const players = app.players;
  const legacyArmor={name:'Heaume des glaces', durability:0};
  for (const player of players) player.classe='Duelliste';
  const alice=players.find(p=>p.id==='p_alice');
  alice.sexe='Mode ancien';
  alice.equipment.helmet=legacyArmor;
  const bob=players.find(p=>p.id==='p_bob');
  bob.gender='female';
  await app.seed('players',players);

  const errors=[];
  const file=step=>path.join(output,engine.name()+'-'+width+'-'+step+'.png');
  const read=async name=>(await app.read('players')).value.find(p=>p.name===name);
  async function visit(id,tab){
    const page=await browser.newPage({viewport:{width,height}, isMobile:mobile, hasTouch:mobile,
      reducedMotion:'reduce', extraHTTPHeaders:{Connection:'close'}});
    await page.context().addCookies([{
      name:'np_session',value:(await app.cookie(id)).slice('np_session='.length),url:app.origin,httpOnly:true
    }]);
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(9500);
    await page.route('**/*',route=>new URL(route.request().url()).origin===app.origin ? route.continue() : route.abort());
    await page.goto(app.origin+'/#'+tab);
    await page.locator('#db-loader').waitFor({state:'detached'});
    await page.locator('#'+tab+'.active').waitFor();
    return page;
  }
  async function click(el){
    await el.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));
    if(mobile) await el.tap();
    else await el.click();
  }
  async function checkField(page,selector,step){
    const field=page.locator(selector);
    assert.equal(await field.evaluate(node=>node.required),false);
    assert.equal(await field.evaluate(node=>node.labels[0].textContent),'Sexe du personnage (facultatif)');
    assert.deepEqual(await field.evaluate(node=>Array.from(node.options,opt=>opt.value)),['','feminin','masculin','neutre']);
    assert.ok(await field.evaluate(node=>[node,node.closest('.frow'),node.closest('.modal')].every(el=>{
      const rect=el.getBoundingClientRect();
      return rect.width>0 && rect.left>=-1 && rect.right<=innerWidth+1 && el.scrollWidth<=el.clientWidth+1;
    })),'Le champ tient dans sa fenêtre à '+width+' px');
    await page.screenshot({path:file(step),animations:'disabled'});
  }
  async function create(page,name,sex){
    await click(page.locator('.players-add-btn'));
    const modal=page.locator('#m-addp.open');
    const field=modal.locator('#np-sexe');
    assert.equal(await field.inputValue(),'','Aucune reprise du personnage précédent');
    await modal.locator('#np-n').fill(name);
    if(sex) await field.selectOption(sex);
    await modal.locator('#np-c').selectOption('Croisé');
    if(sex) await checkField(page,'#np-sexe','creation');
    await click(modal.locator('[onclick="addPlayer()"]'));
    await modal.waitFor({state:'hidden'});
    const player=await read(name);
    assert.ok(player);
    assert.equal(player.sexe,sex);
    if(!sex) assert.ok(!Object.hasOwn(player,'sexe'));
    return player;
  }
  async function edit(page,player,expected,next,weapon){
    const card=page.locator('#pr-'+player.id);
    const manage=card.locator('.player-manage');
    if(await manage.getAttribute('aria-expanded')!=='true') await click(manage);
    await click(card.getByRole('button',{name:'Statistiques',exact:true}));
    const modal=page.locator('#m-edits.open');
    const field=modal.locator('#es-sexe');
    assert.equal(await field.inputValue(),expected,'Fiche de '+player.name);
    if(next!==undefined) await field.selectOption(next);
    if(weapon!==undefined) await modal.locator('#es-weapon').fill(weapon);
    if(next==='masculin') await checkField(page,'#es-sexe','edition');
    await click(modal.locator('[onclick="saveStats()"]'));
    await modal.waitFor({state:'hidden'});
    return read(player.name);
  }

  try {
    const mj=await visit('mj','joueurs');
    const newPlayer=await create(mj,'Ondine','feminin');
    await create(mj,'Brume');
    assert.equal(await mj.locator('[onclick^="oES("]').count(),0);
    await mj.evaluate(()=>oES('p_alice'));
    assert.equal(await mj.locator('#m-edits.open').count(),0);
    await mj.context().close();

    const admin=await visit('admin','joueurs');
    await create(admin,'Orage','neutre');
    const changed=await edit(admin,newPlayer,'feminin','masculin');
    assert.equal(changed.sexe,'masculin');
    await admin.reload();
    await admin.locator('#joueurs.active').waitFor();
    assert.equal((await edit(admin,newPlayer,'masculin','neutre')).sexe,'neutre');
    assert.ok(!Object.hasOwn(await edit(admin,newPlayer,'neutre',''),'sexe'));
    assert.equal((await edit(admin,newPlayer,'',undefined,'Hache de givre')).equipment.weapon,'Hache de givre');
    await admin.reload();
    await admin.locator('#joueurs.active').waitFor();
    assert.equal((await edit(admin,newPlayer,'')).equipment.weapon,'Hache de givre');
    assert.equal((await edit(admin,newPlayer,'',undefined,'Sans arme')).equipment.weapon,null);
    assert.ok(!Object.hasOwn((await edit(admin,newPlayer,'',undefined,'')).equipment,'weapon'));
    const preserved=await edit(admin,alice,'');
    assert.equal(preserved.sexe,'Mode ancien');
    assert.deepEqual(preserved.equipment.helmet,legacyArmor);
    assert.deepEqual((await edit(admin,alice,'','masculin')).equipment.helmet,legacyArmor);
    const alias=await edit(admin,bob,'feminin');
    assert.equal(alias.gender,'female');
    assert.ok(!Object.hasOwn(alias,'sexe'));
    const reset=await edit(admin,bob,'feminin','');
    assert.equal(reset.gender,'female');
    assert.equal(reset.sexe,'non_precise');
    await admin.reload();
    await admin.locator('#joueurs.active').waitFor();
    assert.equal(await admin.evaluate(()=>NPCharacterSkins.variant(gpid('p_bob'))),'n');
    assert.equal((await edit(admin,bob,'')).sexe,'non_precise');
    await admin.context().close();

    const user=await visit('alice','fiche');
    assert.equal(await user.locator('#np-sexe,#es-sexe,#es-weapon').count(),0);
    assert.equal(await user.evaluate(()=>gpid('p_alice').sexe),'masculin');
    await user.context().close();
    const snapshot=await app.read('players');
    for(const role of ['mj','alice']){
      const cookie=await app.cookie(role);
      const data=await app.call('db',{action:'get',key:'players'},cookie);
      data.data.value.find(p=>p.id==='p_alice').sexe='feminin';
      const response=await app.call('db',{action:'set',key:'players',value:data.data.value,expectedVersion:data.data.version},cookie);
      assert.equal(response.status,403);
      const fresh=await app.call('db',{action:'get',key:'players'},cookie);
      fresh.data.value.find(p=>p.id==='p_alice').equipment.weapon='Arc de feu';
      const weaponChange=await app.call('db',{action:'set',key:'players',value:fresh.data.value,expectedVersion:fresh.data.version},cookie);
      assert.equal(weaponChange.status,403);
    }
    assert.deepEqual(await app.read('players'),snapshot);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log(engine.name()+' '+width+' px • création MJ et admin, champ facultatif, édition et relecture, anciennes fiches, droits et mise en page.');
  } finally {
    await browser.close();
    await app.close();
  }
}

(async()=>{
  fs.mkdirSync(output,{recursive:true});
  await run(chromium,1440,930,false);
  await run(webkit,390,844,true);
  await run(webkit,320,640,true);
})().catch(err=>{console.error(err);process.exitCode=1;});
