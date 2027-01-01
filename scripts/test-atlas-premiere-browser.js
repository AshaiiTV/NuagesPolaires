'use strict';
const assert = require('node:assert/strict');
const {engine, touchOptions} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');

const dialog = 'dialog#np-atlas-premiere[open]';
const master = 'input[type="range"][data-volume="master"]';
const notice = 'Une nouvelle Zone de l’Atlas vient d’être découverte';
const action = req => req.url().endsWith('/.netlify/functions/db') &&
  req.method()==='POST' && req.postDataJSON().action;

// Relier le vrai MP3 à son gain, même si plusieurs pistes se décodent en parallèle.
function observeMusic() {
  const zones=new WeakMap(), samples=window.premiereMusic=[];
  const read=Response.prototype.arrayBuffer, decode=AudioContext.prototype.decodeAudioData;
  Response.prototype.arrayBuffer=async function(...args){
    const data=await read.apply(this,args);
    if(this.url){
      const url=new URL(this.url);
      if(url.pathname==='/.netlify/functions/atlas-musique')zones.set(data,url.searchParams.get('zone'));
    }
    return data;
  };
  AudioContext.prototype.decodeAudioData=async function(data,...args){
    const buffer=await decode.call(this,data,...args);
    if(zones.has(data))zones.set(buffer,zones.get(data));
    return buffer;
  };
  const connect=AudioBufferSourceNode.prototype.connect;
  AudioBufferSourceNode.prototype.connect=function(node,...args){
    const zone=zones.get(this.buffer);
    if(zone && node instanceof GainNode){
      const hall=document.getElementById('np-atlas-premiere');
      const measure=()=>{
        if(!hall.open)return;
        if(hall.dataset.state==='playing' && this.context.state==='running'){
          samples.push({zone,progress:Number(hall.style.getPropertyValue('--progress')),gain:node.gain.value});
        }
        frame=requestAnimationFrame(measure);
      };
      let frame=requestAnimationFrame(measure);
      this.addEventListener('ended',()=>cancelAnimationFrame(frame),{once:true});
    }
    return connect.call(this,node,...args);
  };
}

async function enableMusic({page,reel,control}) {
  await page.waitForFunction(()=>['muted','blocked','playing'].includes(
    document.getElementById('np-atlas-premiere').dataset.music));
  if(await reel.getAttribute('data-music')!=='playing')await control('music').click();
  await page.locator(dialog+'[data-music="playing"]').waitFor();
}

async function checkCrescendo(page,zone) {
  const samples=await page.evaluate(()=>window.premiereMusic);
  assert.deepEqual([...new Set(samples.map(s=>s.zone))],[zone]);
  // Mesurer sur les images projetées, sans supposer de cadence ni de durée de décodage.
  const level=(from,to)=>{
    const values=samples.filter(s=>s.progress>=from && s.progress<=to).map(s=>s.gain);
    assert.ok(values.length,'Aucune mesure de musique entre '+from+' et '+to);
    return values.reduce((a,b)=>a+b,0)/values.length;
  };
  const start=level(.18,.32), middle=level(.44,.55), arrival=level(.72,.84);
  assert.ok(start<middle && middle<arrival && arrival>start*1.3,
    'Crescendo à la levée de la brume « '+zone+' » attendu, gains mesurés '+[start,middle,arrival]);
}

(async()=>{
  const app = await createLocalApp({httpPreview:true});
  const unlocked = new Set(), requested = new Set(), errors = [];
  let browser;

  async function visit(account, mobile=false) {
    // Un nouveau contexte ne partage ni les cookies ni le stockage du précédent.
    const context = await browser.newContext({
      viewport:mobile ? {width:360,height:740} : {width:1280,height:840},
      ...touchOptions(mobile), reducedMotion:mobile ? 'reduce' : 'no-preference',
      locale:'fr-FR', serviceWorkers:'block'
    });
    await context.route('**/*',route=>{
      const req=route.request(), url=new URL(req.url());
      if(url.origin!==app.origin) return route.abort();
      if(url.pathname==='/.netlify/functions/atlas-musique'){
        const zone=url.searchParams.get('zone');
        if(req.method()!=='GET'||!/^(nord|z[1-5])$/.test(zone)||!unlocked.has(zone))errors.push('Thème non autorisé '+zone);
      }
      if(url.pathname==='/.netlify/functions/atlas-nord'){
        const zone=url.searchParams.get('zone')||'nord';
        requested.add(zone);
        if(!unlocked.has(zone)) errors.push('Chargement prématuré de '+zone);
      }
      const name=action(req);
      if(['atlas_explore','atlas_progress','atlas_reveal','atlas_conceal'].includes(name)) errors.push('Écriture de campagne '+name);
      if(!account && name==='atlas_seen') errors.push('Enregistrement anonyme côté serveur');
      return route.continue();
    });
    if(account) await context.addCookies([{
      name:'np_session',value:(await app.cookie(account)).slice('np_session='.length),
      url:app.origin,httpOnly:true,sameSite:'Strict'
    }]);
    const page=await context.newPage();
    if(!account)await page.addInitScript(observeMusic);
    page.setDefaultTimeout(45000);
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',m=>{if(/Shader Error|WebGL: INVALID_/.test(m.text())) errors.push(m.text());});
    const home=page.locator(account?'#s-app.active #accueil.active':'#s-home.active');
    const menu=page.locator('button[data-atlas-premieres]:visible').first();
    const reel=page.locator(dialog);
    const control=key=>reel.locator('button[data-premiere="'+key+'"]');
    async function read(trigger) {
      const [response]=await Promise.all([
        page.waitForResponse(r=>action(r.request())==='atlas_premieres'),trigger()
      ]);
      assert.equal(response.status(),200);
      const data=await response.json();
      assert.equal(data.signedIn,!!account);
      assert.deepEqual(data.scenes.map(s=>s.zone),[...unlocked]);
      await home.waitFor();
      return data.scenes;
    }
    async function show(zone,state) {
      await page.locator(dialog+'[data-zone="'+zone+'"][data-state="'+state+'"]').waitFor({timeout:90000});
      await home.waitFor();
      assert.equal(await page.locator('#cartes.active').count(),0,'La projection doit laisser l’accueil actif');
      assert.equal(await reel.locator('canvas').isVisible(),true);
      const rect=await control('skip').boundingBox();
      const {width,height}=page.viewportSize();
      assert.ok(rect && rect.x>=-1 && rect.y>=-1 && rect.x+rect.width<=width+1 &&
        rect.y+rect.height<=height+1,'La commande pour quitter la projection doit rester à l’écran');
    }
    async function dismiss(keyboard=false) {
      if(keyboard) await page.keyboard.press('Escape');
      else if(mobile) await control('skip').tap();
      else await control('skip').click();
      await reel.waitFor({state:'hidden'});
      await menu.waitFor();
    }
    const sync=()=>read(()=>page.evaluate(()=>window.dispatchEvent(new Event('online'))));
    const seen=zone=>page.waitForResponse(r=>action(r.request())==='atlas_seen' &&
      r.request().postDataJSON().zone===zone);
    const scenes=await read(()=>page.goto(app.origin+(account?'/#accueil':'/')));
    return {page,scenes,menu,control,reel,show,dismiss,sync,seen,read,close:()=>context.close()};
  }

  async function reveal(zone) {
    // La phase finale est simulée hors du navigateur dans la base éphémère.
    await app.seed('np_atlas_'+zone,true);
    unlocked.add(zone);
  }

  try {
    browser=await engine.launch();
    await app.seed('np_atlas_progress',{routes:{nord:{stage:2}}});
    const guest=await visit();
    assert.equal(await guest.menu.isVisible(),false);
    assert.equal(await guest.reel.isVisible(),false);
    assert.deepEqual([...requested],[]);
    await reveal('nord');
    await guest.sync();
    await guest.show('nord','playing');
    await guest.dismiss();
    await guest.read(()=>guest.page.reload());
    await guest.menu.waitFor();
    assert.equal(await guest.reel.isVisible(),false,'La visite anonyme doit survivre au rechargement');
    await guest.menu.click();
    await guest.show('nord','playing');
    await enableMusic(guest);
    const volume=guest.reel.locator(master);
    await volume.fill('55');
    assert.equal(await volume.inputValue(),'55');
    const intro=guest.reel.locator('.np-at-overture');
    await guest.page.waitForFunction(()=>{
      const line=document.querySelector('#np-atlas-premiere .np-at-verse em');
      return line && Number(getComputedStyle(line).opacity)>.95;
    });
    assert.equal(await intro.locator('.np-at-verse').textContent(),notice);
    assert.equal(await guest.reel.locator('h2').textContent(),notice);
    assert.equal(await guest.reel.locator('.np-premiere-caption').evaluate(el=>getComputedStyle(el).opacity),'0');
    await guest.show('nord','ended');
    await checkCrescendo(guest.page,'nord');
    assert.equal(await intro.isVisible(),false);
    assert.notEqual(await guest.reel.locator('h2').textContent(),notice);
    await guest.control('replay').click();
    await guest.show('nord','playing');
    await intro.waitFor();
    await enableMusic(guest);
    assert.equal(await volume.inputValue(),'55','Revoir garde le volume choisi pendant la découverte');
    await volume.press('Home');
    assert.equal(await guest.control('music').getAttribute('aria-pressed'),'false');
    await guest.control('music').click();
    await guest.page.locator(dialog+'[data-music="playing"]').waitFor();
    assert.equal(await volume.inputValue(),'55');
    await guest.dismiss(true);
    await guest.close();

    const player=await visit('alice');
    assert.equal(player.scenes[0].seen,false);
    await player.show('nord','playing');
    const [receipt]=await Promise.all([player.seen('nord'),player.dismiss()]);
    assert.equal(receipt.status(),200);
    await player.close();

    const phone=await visit('alice',true);
    assert.equal(phone.scenes[0].seen,true);
    await phone.menu.waitFor();
    assert.equal(await phone.reel.isVisible(),false,'Une découverte déjà vue est reconnue sur un autre appareil');
    await reveal('z1');
    await phone.sync();
    await phone.show('z1','still');
    assert.equal(await phone.reel.locator('.np-at-overture').isVisible(),false);
    assert.equal(await phone.reel.locator('.np-premiere-sign').innerText(),notice);
    // Deux découvertes sont disponibles. Les flèches du curseur ne doivent
    // surtout pas déclencher les raccourcis de navigation du dialogue.
    const phoneVolume=phone.reel.locator(master);
    await phoneVolume.tap();
    await phone.page.locator(dialog+'[data-music="playing"]').waitFor();
    const before=Number(await phoneVolume.inputValue());
    assert.ok(before>0 && before<100);
    await phoneVolume.press('ArrowLeft');
    assert.ok(Number(await phoneVolume.inputValue())<before);
    assert.equal(await phone.reel.getAttribute('data-zone'),'z1');
    await phone.control('previous').tap();
    await phone.show('nord','still');
    await phone.control('next').tap();
    await phone.show('z1','still');
    await phone.control('visit').tap();
    await phone.reel.waitFor({state:'hidden'});
    await phone.page.locator('#cartes.active [data-engine="three"][data-active-region="z1"]').waitFor();
    assert.equal(await phone.page.locator('[data-cinematic]').count(),0,'Le bouton Explorer centre la région sans relancer le film');
    await phone.close();
    assert.deepEqual([...requested],['nord','z1']);
    await reveal('s38');
    requested.clear();
    const cinema=await visit();
    await cinema.show('s38','playing');
    await enableMusic(cinema);
    await cinema.show('s38','ended');
    await checkCrescendo(cinema.page,'z1');
    assert.deepEqual([...requested].sort(),['s38','z1'],'Un seul petit lieu et son terrain de départ');
    await cinema.dismiss();
    await cinema.close();

    // Corriger une découverte pendant le film ne vaut pas accusé de lecture.
    const live=await visit('mj');
    const receipts=[];
    live.page.on('request',req=>{if(action(req)==='atlas_seen')receipts.push(req.postDataJSON().zone);});
    await live.show('s38','playing');
    const canvas=await live.reel.locator('canvas').elementHandle();
    await live.sync();
    assert.ok(await canvas.evaluate(el=>el.isConnected),'Une lecture identique ne relance pas le film');
    await app.seed('np_atlas_z1',false);
    unlocked.delete('z1');unlocked.delete('s38');
    await live.sync();
    await live.reel.waitFor({state:'hidden',timeout:5000});
    assert.equal(await canvas.evaluate(el=>el.isConnected),false);
    await live.sync();
    await live.menu.waitFor();
    assert.equal(await live.reel.isVisible(),false,'La scène précédente n’est pas une nouvelle découverte');
    await live.menu.click();
    await live.show('nord','playing');
    await app.seed('np_atlas_nord',false);
    unlocked.clear();
    await live.sync();
    await live.reel.waitFor({state:'hidden',timeout:5000});
    await live.menu.waitFor({state:'hidden',timeout:5000});
    assert.deepEqual(receipts,[]);
    await live.close();
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Atlas · projection publique et connectée, crescendo régional, relecture, suivi multiappareil et mouvement réduit.');
  }finally{
    await browser?.close();
    await app.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
