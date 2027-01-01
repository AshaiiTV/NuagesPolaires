'use strict';

const assert = require('node:assert/strict');
const {engine, touchOptions} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');

// Repères symétriques dans le carré central. Les bandes de 4 px permettent
// de détecter un agrandissement artificiel à partir du petit aperçu.
async function target(page, width, height) {
  const png = await page.evaluate(({width, height}) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const side = Math.min(width, height);
    ctx.fillStyle = '#303030';
    ctx.fillRect(0,0,width,height);
    ctx.translate(width/2, height/2);
    ctx.fillStyle = '#fff';
    ctx.fillRect(-side/2,-side/2,side,side);
    ctx.fillStyle = '#000';
    ctx.fillRect(-side*.48,-side*.48,side*.96,side*.96);
    ctx.fillStyle = '#fff';
    ctx.fillRect(-side*.46,-side*.46,side*.92,side*.92);
    for (const [x,y,color] of [[-1,-1,'red'],[1,-1,'lime'],[-1,1,'blue'],[1,1,'yellow']]) {
      ctx.fillStyle = color;
      ctx.fillRect(x*side/8-side/32,y*side/8-side/32,side/16,side/16);
    }
    ctx.fillStyle = '#000';
    for (let x=-side/8; x<side/8; x+=8) ctx.fillRect(x,-side/32,4,side/16);
    return canvas.toDataURL('image/png').split(',')[1];
  }, {width,height});
  return {name:'mire-'+width+'x'+height+'.png', mimeType:'image/png', buffer:Buffer.from(png,'base64')};
}

async function checkImage(page, url, side, zoom = 1) {
  assert.ok(/^data:image\/(webp|jpeg|png);base64,/.test(url), 'Avatar encodé en image');
  assert.ok(url.length <= 350000, 'Avatar trop long · '+url.length+' caractères');
  const result = await page.evaluate(async ({url,zoom}) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    const w = canvas.width = img.naturalWidth;
    const h = canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img,0,0);
    const pixel = (x,y) => Array.from(ctx.getImageData(Math.floor(x*w),Math.floor(y*h),1,1).data).slice(0,3);
    const d = zoom/8;
    const marks = [[-1,-1],[1,-1],[-1,1],[1,1]].map(([x,y]) => pixel(.5+x*d,.5+y*d));
    const row = ctx.getImageData(0,Math.floor(h/2),w,1).data;
    let edges = 0, dark = null;
    for (let x=Math.ceil((.5-d)*w); x<(.5+d)*w; x++) {
      const value = row[x*4];
      if (value > 75 && value < 180) continue;
      if (dark !== null && dark !== (value < 75)) edges++;
      dark = value < 75;
    }
    return {w,h,marks,edges,border:pixel(.03,.5),corner:pixel(.01,.5)};
  }, {url,zoom});
  assert.equal(result.w, result.h, 'Portrait carré');
  const pixels = side/zoom;
  assert.ok(result.w <= Math.ceil(pixels), 'Aucun agrandissement des pixels du cadrage');
  assert.ok(Math.abs(result.w - Math.min(1280,pixels)) <= 1, 'Résolution obtenue · '+result.w+' px pour '+pixels+' px cadrés');
  assert.deepEqual(result.marks.map(rgb => rgb.map(c => c > 190)),
    [[true,false,false],[false,true,false],[false,false,true],[true,true,false]], 'Centrage et zoom des quatre repères');
  if (zoom === 1) {
    assert.ok(result.border.every(c => c < 65) && result.corner.every(c => c > 190), 'Les contours sont conservés');
  }
  assert.ok(result.edges >= Math.floor((side/16-1)*.85), 'Détails fins conservés · '+result.edges+' transitions');
  return result.w;
}

async function exercise(browser, app, mobile) {
  const name = mobile ? 'Lune du matin' : 'Lune du soir';
  const page = await browser.newPage({
    viewport:mobile ? {width:390,height:844} : {width:1440,height:960},
    ...touchOptions(mobile), reducedMotion:'reduce', locale:'fr-FR'
  });
  page.setDefaultTimeout(15000);
  page.on('pageerror', err => app.errors.push([page.url(),err.message]));
  await page.route('**/*', route => new URL(route.request().url()).origin === app.origin ? route.continue() : route.abort());
  await page.context().addCookies([{
    name:'np_session', value:(await app.cookie('admin')).slice('np_session='.length), url:app.origin, httpOnly:true
  }]);
  const activate = el => mobile ? el.tap() : el.click();
  const editor = page.locator('#m-avatar-crop.open');
  const edit = page.locator('#profil.active .np-account-avatar');
  const meta = (w,h) => editor.locator('#crop-meta').filter({hasText:new RegExp(w+'\\s*×\\s*'+h)}).waitFor();
  async function importFile(file,w,h) {
    await editor.locator('#crop-file').setInputFiles(file);
    await meta(w,h);
    assert.equal(await editor.locator('#crop-err').textContent(),'');
  }
  async function apply() {
    await activate(editor.getByRole('button',{name:'Appliquer',exact:true}));
    await editor.waitFor({state:'hidden'});
  }
  async function saved(id) {
    const player = (await app.read('players')).value.find(p => p.id === id);
    assert.ok(player, 'Fiche enregistrée · '+id);
    return player.avatar;
  }
  async function reload(id, expected) {
    await page.reload();
    await page.locator('#db-loader').waitFor({state:'detached'});
    assert.ok(await page.evaluate(({id,expected}) => gpid(id)?.avatar === expected,{id,expected}),
      'Le portrait enregistré est identique après rechargement');
  }
  async function checkHome(size, lowResolution) {
    await activate(page.locator('#main-tabs [data-app-tab=accueil]'));
    const photo=page.locator('#accueil.active .au-portrait-image');
    await photo.waitFor();
    const render=await photo.evaluate(async el=>{
      await el.decode();
      await new Promise(resolve=>requestAnimationFrame(resolve));
      return {pixels:el.naturalWidth, displayed:el.getBoundingClientRect().width, filter:getComputedStyle(el).filter};
    });
    assert.equal(render.pixels,size);
    if(lowResolution && !mobile) {
      assert.ok(render.displayed<=Math.max(240,1.35*size+1));
      assert.match(render.filter,/au-portrait-focus/);
    } else {
      assert.equal(render.filter,'none');
      if(!mobile) assert.ok(render.displayed>360 && render.displayed*2<=render.pixels);
    }
    await activate(page.locator('#hdr-profile'));
    await edit.waitFor();
  }

  // Un PNG préexistant permet de déceler une conversion même si elle est visuellement fidèle.
  const original = 'data:image/png;base64,' + (await target(page,192,192)).buffer.toString('base64');
  const players = (await app.read('players')).value;
  players.find(player => player.id === 'p_admin').avatar = original;
  await app.seed('players',players);
  await page.goto(app.origin+'/#profil');
  await edit.waitFor();
  await checkHome(192,true);
  await activate(edit);
  await meta(192,192);
  await apply();
  assert.ok(await saved('p_admin') === original, 'Une image existante sans retouche garde son format et ses octets');
  const large = await target(page,2048,2048);
  await activate(edit);
  await meta(192,192);
  await importFile(large,2048,2048);
  await apply();
  const hd = await saved('p_admin');
  await checkImage(page,hd,2048);
  await reload('p_admin',hd);
  await checkHome(1280,false);
  await activate(edit);
  await meta(1280,1280);
  await apply();
  assert.ok(await saved('p_admin') === hd, 'Appliquer sans retouche conserve les octets de l’avatar');

  await activate(edit);
  await meta(1280,1280);
  await importFile(large,2048,2048);
  const slider = editor.locator('#crop-zoom');
  const start = Number(await slider.inputValue());
  await slider.fill(String(start*2));
  const zoom = Number(await slider.inputValue()) / start;
  assert.ok(Math.abs(zoom-2)<.05, 'Zoom double');
  // Le zoom doit garder le centre sans intervention sur le bouton Recentrer.
  await apply();
  const zoomed = await saved('p_admin');
  const zoomSize = await checkImage(page,zoomed,2048,zoom);

  await activate(page.locator('#team-btn'));
  await activate(page.locator('#drawer-staff-section [data-drawer-page="joueurs"]'));
  await activate(page.locator('#joueurs.active .players-add-btn'));
  const form = page.locator('#m-addp.open');
  await form.locator('#np-n').fill(name);
  await form.locator('#np-c').selectOption('Croisé');
  await activate(form.getByRole('button',{name:'Importer / recadrer'}));
  await importFile(await target(page,2048,1536),2048,1536);
  await apply();
  const draft = await form.locator('#np-av').inputValue();
  await checkImage(page,draft,1536);
  assert.ok(!(await app.read('players')).value.some(p => p.name === name), 'Le brouillon reste local');
  // La création déclenche aussi une écriture du journal en arrière-plan.
  // Une navigation immédiate risquerait de l’interrompre sous WebKit.
  await Promise.all([
    page.waitForResponse(response => {
      if (!response.url().endsWith('/.netlify/functions/db')) return false;
      const {action,key} = response.request().postDataJSON();
      return action === 'set' && key === 'np_syslog';
    }).then(response => response.finished()),
    activate(form.locator('[onclick="addPlayer()"]'))
  ]);
  await form.waitFor({state:'hidden'});
  const created = (await app.read('players')).value.find(p => p.name === name);
  assert.ok(created && created.avatar === draft, 'Avatar du brouillon conservé à la création');
  await reload(created.id,draft);

  await activate(page.locator('#pr-'+created.id+' .player-view'));
  await activate(page.locator('#p-av .np-sheet-avatar-edit'));
  await meta(1280,1280);
  await importFile(await target(page,192,128),192,128);
  await apply();
  const small = await saved(created.id);
  await checkImage(page,small,128);
  await reload(created.id,small);
  assert.ok(await saved('p_admin') === zoomed, 'La modification de la nouvelle fiche ne touche pas le compte lié');
  // Le bestiaire utilise le même éditeur mais garde son budget miniature.
  await page.evaluate(()=>openBeastImgCrop('visible'));
  await importFile(large,2048,2048);
  await apply();
  const beast=(await app.read('beasts')).value.find(b=>b.id==='visible');
  assert.equal(await page.evaluate(async src=>{
    const preview=new Image();
    preview.src=src;
    await preview.decode();
    return preview.naturalWidth;
  },beast.img),320);
  assert.ok(await saved('p_admin')===zoomed);
  await page.close();
  console.log(engine.name(), mobile?'mobile':'PC', '· Import et création 1280 px, zoom '+zoomSize+' px, petite source 128 px, relecture et conservation OK.');
}

(async () => {
  const app = await createLocalApp({httpPreview:true});
  let browser;
  try {
    browser = await engine.launch();
    for (const mobile of [false,true]) await exercise(browser,app,mobile);
    assert.deepEqual(app.errors, []);
  } finally {
    await browser?.close();
    await app.close();
  }
})().catch(err => {console.error(err); process.exitCode = 1;});
