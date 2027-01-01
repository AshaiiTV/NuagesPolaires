'use strict';

// API, comptes et PostgreSQL en mémoire. La consultation, y compris depuis un
// formulaire du MJ, ne doit jamais attribuer un Serment ni modifier une fiche.
const assert = require('node:assert/strict');
const path = require('node:path');
const {engine,touchOptions} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');
const {native,rankKey,atLevel,weaponDamage} = require('../assets/js/serments');

const roots = Object.keys(native).filter(name=>!native[name].hidden && rankKey(name)==='basic');
const hidden = Object.keys(native).filter(name=>native[name].hidden);
const tree = page=>page.locator('main#np-oath-tree');
const node = (surface,name)=>surface.locator('[data-tree-oath="'+name+'"]');
const technique = (surface,name,arm)=>surface.locator('[data-tree-skill="'+name+'"][data-arm="'+arm+'"]');
const clean = s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'');

// Les réserves de départ ne reçoivent leur premier gain qu'au niveau 2.
// La frappe, elle, ajoute le niveau entier dès le départ.
function totals(s,level) {
  return {pvN:30+(level-1)*s.pvN,epN:50+(level-1)*s.epN,emN:20+(level-1)*s.emN,dmg:s.dmg+level};
}

async function checkStats(scope,level,...oaths) {
  const expected=oaths.map(s=>totals(s,level));
  const data=await scope.evaluate(el=>{
    const read=selector=>[...el.querySelectorAll(selector)].filter(n=>n.getClientRects().length)
      .map(n=>n.innerText.trim().replace(/\s+/g,''));
    return Object.fromEntries(['pvN','epN','emN','dmg'].map(key=>[key,{
      values:read('[data-tree-stat="'+key+'"]'),gains:read('[data-tree-gain="'+key+'"]')
    }]));
  });
  for(const [key,{values,gains}] of Object.entries(data)) {
    assert.deepEqual(values,expected.map(t=>String(t[key])),key+' · total au niveau '+level);
    assert.deepEqual(gains,oaths.map(s=>{
      const gain=key==='dmg'?1:s[key];
      return (gain?'+'+gain:'0')+'/niv.';
    }),key+' · gain par niveau');
  }
}

async function checkConstellations(detail,count) {
  assert.equal(await detail.locator('.ot-portrait, img, svg image').count(),0,'Les constellations remplacent les portraits');
  const selector=count===1?'svg.ot-constellation':'.ot-versus svg.ot-constellation';
  assert.equal(await detail.locator(selector+':visible').count(),count,'Une constellation visible par Serment');
  if(count>1) assert.equal(await detail.locator('.ot-versus:has(svg.ot-constellation)').count(),count);
}

async function capture(page,name) {
  if (process.env.NP_TEST_OUTPUT) {
    await page.screenshot({path:path.join(process.env.NP_TEST_OUTPUT,'arbre-'+name+'.png'),animations:'disabled'});
  }
}

async function fits(surface) {
  const issues=await surface.evaluate(async el=>{
    await document.fonts.ready;
    const boxes=[el,...el.querySelectorAll('[data-tree-detail],.ot-scroll,.ot-comparison,table,.ot-levels,.ot-attributes')];
    return boxes.filter(box=>box.getClientRects().length).flatMap(box=>{
      const r=box.getBoundingClientRect();
      if(r.left>=-1 && r.right<=innerWidth+1 && box.scrollWidth<=box.clientWidth+1) return [];
      return [[box.id||box.className,r.left,r.right,box.scrollWidth,box.clientWidth]];
    });
  });
  assert.deepEqual(issues,[],'Débordement horizontal de la fenêtre ou du détail');
}

async function open(page,trigger,keyboard=false) {
  if (keyboard) await trigger.press('Enter');
  else await trigger.click();
  const surface=tree(page);
  await surface.waitFor();
  await page.waitForFunction(()=>document.querySelector('main#np-oath-tree')?.contains(document.activeElement));
  await fits(surface);
  return surface;
}

async function checkNodes(surface) {
  const names=await surface.locator('[data-tree-oath]').evaluateAll(list=>list.map(n=>n.dataset.treeOath));
  const skills=await surface.locator('[data-tree-skill]').evaluateAll(list=>list.map(n=>[n.dataset.treeSkill,n.dataset.arm]));
  assert.deepEqual(names.sort(),[...roots].sort(),'Les dix bases du catalogue');
  assert.deepEqual(skills.sort(),roots.flatMap(name=>[[name,'0'],[name,'1']]).sort(),'Les deux techniques de chaque base');
  const marks=await surface.locator('.ot-node').evaluateAll(nodes=>nodes.map(node=>{
    const svg=node.querySelector('.ot-gem > svg.ot-mark');
    if(!svg || !svg.querySelector('path') || svg.querySelector('image') || svg.getAttribute('aria-hidden')!=='true') return null;
    const {width,height}=svg.getBoundingClientRect();
    return width>=22 && Math.abs(width-height)<1 ? svg.innerHTML : null;
  }));
  assert.ok(marks.every(Boolean),'Pictogrammes vectoriels visibles et carrés, avec le nom accessible porté par le bouton');
  assert.equal(new Set(marks).size,names.length+skills.length,'Un dessin distinct par Serment et par technique');
  assert.equal(await surface.locator('.ot-node .ot-rim').count(),names.length,'Une monture par Serment de départ');
  const content=clean(await surface.innerText());
  for(const name of hidden) assert.ok(!content.includes(clean(name)),name+' doit rester masqué');
  assert.equal(await surface.locator('[data-tree-pick]:visible').count(),0,'Aucune attribution en consultation');
}

async function explore(page,width,anonymous) {
  const trigger=page.locator('.np-discover [data-open-oath-tree="public"]');
  const keyboard=width>=1000;
  const surface=anonymous?await open(page,trigger,keyboard):tree(page);
  await surface.waitFor();
  await fits(surface);
  assert.equal(await page.locator('#serments-grid,#np-serments').count(),0);
  await checkNodes(surface);
  if(anonymous) {
    const effects=()=>surface.evaluate(d=>[
      getComputedStyle(d.querySelector('.ot-sky'),'::before').animationName,
      getComputedStyle(d.querySelector('.ot-light > .ot-flare')).animationName,
      getComputedStyle(d.querySelector('[aria-pressed=true] .ot-gem'),'::after').animationName
    ]);
    assert.deepEqual(await effects(),['none','none','none'],'Respect de la réduction des mouvements');
    await page.emulateMedia({reducedMotion:'no-preference'});
    assert.deepEqual(await effects(),['ot-aurora','ot-trace','ot-shine']);
    const tone=()=>surface.evaluate(d=>d.style.getPropertyValue('--tone'));
    const first=await tone();
    await node(surface,'Arcaniste').click();
    assert.notEqual(await tone(),first,'L’éclairage suit le Serment sélectionné');
    await node(surface,'Duelliste').click();
    await page.emulateMedia({reducedMotion:'reduce'});
  }
  await capture(page,(anonymous?'accueil-':'catalogue-')+width);
  const blade=technique(surface,'Duelliste',1);
  if(keyboard) await blade.press('Enter');
  else await blade.tap();
  const detail=surface.locator('[data-tree-detail]');
  await detail.filter({hasText:'Taille Double'}).waitFor();
  await checkConstellations(detail,1);
  const slider=detail.getByRole('slider',{name:'Niveau'});
  const plus=detail.locator('[data-tree-delta="1"]'), minus=detail.locator('[data-tree-delta="-1"]');
  assert.equal(await slider.inputValue(),'2');
  await minus.click();
  assert.equal(await slider.inputValue(),'1');
  assert.ok(await minus.isDisabled());
  assert.match(await detail.locator('.ot-effect').innerText(),/disponible au niveau 2/);
  assert.equal(await detail.locator('[data-tree-damage]').innerText(),String(native.Duelliste.dmg+1));
  await checkStats(detail,1,native.Duelliste);
  if(keyboard) {
    await slider.press('ArrowRight');
    await slider.press('ArrowRight');
    assert.ok(await slider.evaluate(input=>input===document.activeElement),'Le curseur garde le focus');
  } else {
    await plus.tap();
    await plus.tap();
  }
  assert.equal(await slider.inputValue(),'3');
  assert.equal(await detail.locator('[data-tree-value]').innerText(),'3');
  const text=clean(await detail.innerText());
  const oath=native.Duelliste, level=atLevel(oath.bB,3);
  await checkStats(detail,3,oath);
  for(const value of ['Duelliste',oath.arme,level.cout,level.desc]){
    assert.ok(text.includes(clean(value)),'Détail manquant au niveau 3 · '+value);
  }
  await detail.locator('[data-tree-arm="0"]').click();
  assert.equal(await slider.inputValue(),'3');
  assert.equal(await detail.locator('.ot-effect p').innerText(),atLevel(oath.bA,3).desc);
  await fits(surface);
  await capture(page,'niveau-'+width);
  await slider.press('End');
  await plus.click();
  assert.equal(await slider.inputValue(),'21');
  assert.equal(await detail.locator('.ot-effect p').innerText(),atLevel(oath.bA,21).desc);
  assert.equal(await detail.locator('[data-tree-damage]').innerText(),String(oath.dmg+21));
  await checkStats(detail,21,oath);
  await fits(surface);
  await page.keyboard.press('Escape');
  await surface.waitFor({state:'hidden'});
  if(anonymous) {
    await page.waitForURL(url=>!url.hash);
    if(keyboard) assert.ok(await trigger.evaluate(el=>el===document.activeElement),'Retour clavier au déclencheur');
    await open(page,trigger);
  } else {
    await page.locator('#accueil.active').waitFor();
    await page.locator('#burger-btn').click();
    await page.locator('[data-drawer-page="serments"]').click();
    await surface.waitFor();
  }
  await node(surface,'Croisé').click();
  await detail.filter({hasText:'Croisé'}).waitFor();
  await plus.click();
  assert.equal(await slider.inputValue(),'3');
  await fits(surface);
  if (width<900) {
    await surface.locator('[data-tree-shift="1"]').click();
    await detail.locator('h3').filter({hasText:'Rôdeur'}).waitFor();
    await surface.locator('[data-tree-shift="-1"]').click();
  }
  await surface.locator('[data-tree-compare]').click();
  await node(surface,'Duelliste').click();
  const table=surface.getByRole('table');
  await table.getByText('Croisé').waitFor();
  await table.getByText('Duelliste').waitFor();
  assert(await table.evaluate(el=>el.rows[0].offsetWidth>el.closest('[data-tree-detail]').clientWidth*.75),'Comparatif sur toute la largeur');
  assert.equal(await slider.inputValue(),'3','Le niveau choisi est commun aux deux Serments');
  await checkConstellations(detail,2);
  await checkStats(table,3,native['Croisé'],oath);
  const fold=detail.locator('.ot-contrast details').first();
  await fold.locator('summary').click();
  await plus.click();
  assert.equal(await slider.inputValue(),'4');
  assert.equal(await fold.locator('p').innerText(),atLevel(native['Croisé'].bA,4).desc);
  assert.deepEqual(await table.locator('[data-tree-damage]').allTextContents(),['Croisé','Duelliste'].map(name=>String(weaponDamage(native[name],4))));
  await checkStats(table,4,native['Croisé'],oath);
  await fits(surface);
  await capture(page,'comparaison-'+width);
  await detail.getByRole('button',{name:'Explorer · Croisé'}).click();
  await detail.locator('h3').filter({hasText:'Croisé'}).waitFor();
  assert.equal(await slider.inputValue(),'4');
  await checkStats(detail,4,native['Croisé']);
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
    writeText:async text=>{window.copiedChoice=text;}
  }}));
  await surface.locator('[data-tree-copy]').click();
  assert.equal(await page.evaluate(()=>window.copiedChoice),'Mon souhait de Serment · Croisé — '+native['Croisé'].arme);
  if (keyboard && !anonymous) {
    const data=await surface.evaluate(d=>{
      const read=selector=>d.querySelector(selector);
      return [...d.querySelectorAll('[data-tree-skill]')].flatMap(b=>{
        b.click();
        const slider=read('[data-tree-level]');
        return Array.from({length:19},(_,i)=>{
          const level=i+2;
          slider.value=level;
          slider.dispatchEvent(new Event('input',{bubbles:true}));
          const stats=Object.fromEntries([...d.querySelectorAll('[data-tree-stat]')].map(n=>[n.dataset.treeStat,Number(n.textContent)]));
          return [b.dataset.treeSkill,b.dataset.arm,level,read('.ot-effect').textContent,read('[data-tree-damage]').textContent,stats];
        });
      });
    });
    assert.equal(data.length,380);
    for (const [name,arm,level,value,damage,stats] of data) {
      const expected=atLevel(native[name][arm==='0'?'bA':'bB'],level);
      assert(clean(value).includes(clean(expected.desc)),name+' · effet au niveau '+level);
      assert(clean(value).includes(clean(expected.cout)),name+' · coût au niveau '+level);
      assert.equal(Number(damage),native[name].dmg+level,name+' · dégâts d’arme au niveau '+level);
      assert.deepEqual(stats,totals(native[name],level),name+' · réserves et dégâts au niveau '+level);
    }
  }
  await surface.locator('[data-tree-exit]').first().click();
  await surface.waitFor({state:'hidden'});
}

async function form(page,mode) {
  const creating=mode==='np-c';
  if(creating) {
    await page.locator('.players-add-btn').click();
    await page.locator('#np-n').fill('Nora');
  } else {
    await page.locator('#pr-p_alice .player-view').click();
    await page.locator('#np-sheet-management').waitFor();
    assert.equal(await page.locator('#m-changeserm, #mcs-sel, #shero-admin-btns, #m-changebranch').count(),0);
    assert.equal(await page.locator('[onclick^="openChangeSerm"]').count(),0);
    return;
  }
  const parent=page.locator('#m-addp.open');
  const select=parent.locator('#'+mode), trigger=parent.locator('[data-open-oath-tree="'+mode+'"]');
  const before=await select.inputValue();
  const surface=await open(page,trigger);
  const formUrl=page.url();
  assert.equal(new URL(formUrl).hash,'#serments');
  assert.equal(await parent.isVisible(),false);
  assert.equal(await page.getByRole('dialog').count(),0);
  await node(surface,'Arcaniste').click();
  assert.equal(page.url(),formUrl,'Aucun champ dans l’adresse');
  await page.goBack();
  await parent.waitFor();
  assert.equal(await select.inputValue(),before);
  if(creating) assert.equal(await parent.locator('#np-n').inputValue(),'Nora');
  await page.goForward();
  await surface.waitFor();
  await surface.locator('.ot-help').click();
  await page.keyboard.press('Escape');
  await surface.locator('#ot-rules').waitFor({state:'hidden'});
  await surface.locator('.ot-bar').click({position:{x:1,y:1}});
  await page.keyboard.press('Escape');
  await surface.waitFor({state:'hidden'});
  assert.ok(await parent.isVisible(),'Échap ramène au formulaire');
  assert.equal(await select.inputValue(),before,'Une exploration ne change pas la sélection');
  await open(page,trigger);
  await node(surface,'Croisé').click();
  await surface.locator('[data-tree-pick]').click();
  await surface.waitFor({state:'hidden'});
  assert.ok(await parent.isVisible(),'Le formulaire attend la validation du MJ');
  assert.equal(await select.inputValue(),'Croisé');
  if(creating) {
    assert.equal(await parent.locator('#np-n').inputValue(),'Nora');
    await parent.locator('#np-mj-profile').filter({hasText:'Croisé'}).waitFor();
  }
}

async function main() {
  const external=[];
  const app=await createLocalApp({httpPreview:engine.name()==='webkit',fetchImpl:()=>{
    external.push('service externe');
    throw new Error('Réseau interdit dans ce test');
  }});
  let browser;
  try {
    browser=await engine.launch();
    const before=await app.read('players');
    async function visit(role,width,hash,check) {
      const touch=width<760;
      const ctx=await browser.newContext({viewport:{width,height:width===320?640:width===390?844:900},
        locale:'fr-FR',reducedMotion:'reduce',serviceWorkers:'block',...touchOptions(touch)});
      try {
        await ctx.route('**/*',r=>new URL(r.request().url()).origin===app.origin?r.continue():r.abort());
        if(role) await ctx.addCookies([{name:'np_session',value:(await app.cookie(role)).slice('np_session='.length),
          url:app.origin,httpOnly:true}]);
        const page=await ctx.newPage();
        page.setDefaultTimeout(12000);
        page.on('pageerror',err=>app.errors.push(err.message));
        await page.goto(app.origin+'/'+hash);
        await page.locator('#db-loader').waitFor({state:'detached'});
        await check(page);
        console.log('Arbre vérifié ·',role||'visiteur',hash,width+' px');
      } finally {await ctx.close();}
    }
    await visit(null,1440,'',p=>explore(p,1440,true));
    for(const width of [1440,390,320]) await visit('alice',width,'#serments',p=>explore(p,width,false));
    await visit('admin',390,'#joueurs',p=>form(p,'np-c'));
    await visit('admin',1440,'#joueurs',p=>form(p,'mcs-sel'));
    const custom={...native.Duelliste,arme:'Rapière des glaces',pvN:9,epN:4,emN:0,dmg:17};
    await app.seed('serments_custom',{
      Duelliste:custom,
      Sauvageon:{...native.Sauvageon,branches:[{nom:'Glace',paliers:[
        {niv:2,nom:'Éclat',cout:'3 EM',desc:'Frappe 2+Niv.'},
        {niv:3,nom:'Brouillard',cout:'1 EM',desc:'Réduit la visibilité.'},
        {niv:6,nom:'Éclat',cout:'3 EM',desc:'Frappe 6+Niv.'}
      ]}]},
      Arcaniste:{...native.Arcaniste,hidden:true}
    });
    await visit('alice',1440,'#serments',async page=>{
      const surface=tree(page);
      await surface.waitFor();
      assert.equal(await node(surface,'Arcaniste').count(),0,'Base masquée par le MJ');
      await node(surface,'Duelliste').click();
      await surface.locator('[data-tree-detail]').filter({hasText:'Rapière des glaces'}).waitFor();
      await checkStats(surface,2,custom);
      await node(surface,'Sauvageon').click();
      const effects=surface.locator('.ot-effect p');
      assert.deepEqual(await effects.allTextContents(),['Frappe 4.']);
      await surface.locator('[data-tree-delta="1"]').click();
      assert.deepEqual(await effects.allTextContents(),['Frappe 6.','Réduit la visibilité.']);
      await surface.locator('[data-tree-compare]').click();
      await node(surface,'Duelliste').click();
      await checkStats(surface.getByRole('table'),3,native.Sauvageon,custom);
    });
    assert.equal((await app.read('players')).version,before.version,'Fiches inchangées');
    assert.equal(app.requests.filter(r=>r.key==='players' && r.action==='set').length,0);
    assert.deepEqual(external,[]);
    assert.deepEqual(app.errors,[]);
  } finally {await browser?.close();await app.close();}
}

main().catch(error=>{console.error(error);process.exitCode=1;});
