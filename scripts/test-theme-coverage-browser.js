'use strict';

// La matrice historique contrôle les surfaces opaques. Ces contrôles échantillonnent
// les pixels réellement peints derrière les textes, images et dégradés inclus.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');
const catalog = require('../assets/js/theme-catalog');

const output = path.resolve(process.env.NP_TEST_OUTPUT || 'test-results/theme-coverage');
const themes = process.env.NP_THEME_ALL === '1' ? catalog.builtinIds : ['dark', 'light', 'green', 'bloodmoon'];
const surfaces = ['#main-tabs', '#au-search-btn', '.np-sheet-nav', '#np-sheet-equipment', '#p-equip button'];
const labels = ['#p-nom', '#p-cls', '.np-sheet-nav [aria-pressed=true]', '#np-sheet-equipment-title',
  '#p-equip .np-inv-label', '#p-equip .np-inv-value', '#p-equip .is-empty .np-inv-value'];
const homeLabels = ['#accueil .au-salutation','#accueil .au-intro h1','#accueil .au-overview > span','#accueil .au-actions .au-primary',
  '#accueil .au-actions [data-au-route="cartes"]','#accueil .au-actions [data-au-route="evenements"]'];
const hiddenText = labels.concat(homeLabels).join(',') + ' { -webkit-text-fill-color:transparent!important; text-shadow:none!important }';

// Le relevé est pris avant de masquer les glyphes, sans changer l'espace qu'ils occupent.
function layout({surfaces, labels}) {
  const panel = {};
  for (const selector of surfaces) {
    const node = document.querySelector(selector);
    if (!node?.getClientRects().length) continue;
    const css = getComputedStyle(node);
    panel[selector] = [css.backgroundColor, css.backgroundImage];
    // Sur le ciel, on contrôle les pixels porteurs de couleur. Le rail de bureau
    // et la loupe mobile n’ont pas de panneau opaque derrière leurs pictogrammes.
    if (css.backgroundColor === 'rgba(0, 0, 0, 0)' && css.backgroundImage === 'none') {
      if (selector === '#main-tabs') {
        const active = getComputedStyle(node.querySelector('[aria-current=page]'));
        panel[selector].push(active.backgroundColor, active.color);
      }
      if (selector === '#au-search-btn') panel[selector].push(getComputedStyle(node.querySelector('svg')).color);
    }
    // Les lignes d’équipement transparentes laissent voir le panneau déjà
    // mesuré. Leur propre surface colorée est le trait de séparation.
    if (selector === '#p-equip button' && css.backgroundColor === 'rgba(0, 0, 0, 0)' &&
        css.backgroundImage === 'none' && parseFloat(css.borderBottomWidth) > 0) {
      panel[selector].push(css.borderBottomColor);
    }
  }
  const texts = {};
  const ctx = document.createElement('canvas').getContext('2d');
  for (const selector of labels) {
    const el = document.querySelector(selector);
    if (!el?.getClientRects().length) continue;
    const css = getComputedStyle(el);
    // Un titre peut commencer par un pictogramme, dont la couleur fausserait le relevé.
    const text = [...el.childNodes].find(n=>n.nodeType===Node.TEXT_NODE && n.textContent.trim());
    if(!text) continue;
    const range = document.createRange();
    range.selectNodeContents(text);
    const r = range.getClientRects()[0];
    if (!r || r.top < 0 || r.bottom > innerHeight) continue;
    if (!el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) continue;
    ctx.clearRect(0,0,1,1);
    ctx.fillStyle = css.webkitTextFillColor || css.color;
    ctx.fillRect(0,0,1,1);
    const rgba = Array.from(ctx.getImageData(0,0,1,1).data);
    for(let n=el; n; n=n.parentElement) rgba[3] *= Number(getComputedStyle(n).opacity);
    const large = parseFloat(css.fontSize) >= 24 || (parseFloat(css.fontSize) >= 18.66 && parseInt(css.fontWeight,10) >= 700);
    texts[selector] = { rect:[r.x,r.y,r.width,r.height], rgba, threshold:large ? 3 : 4.5 };
  }
  return {panel,texts,overflow:document.documentElement.scrollWidth-innerWidth,theme:document.body.dataset.themeActive};
}

async function sample({png,texts}) {
  const img = new Image();
  img.src = 'data:image/png;base64,' + png;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img,0,0);
  const pixels = ctx.getImageData(0,0,img.width,img.height).data;
  function color(x,y) {
    const i = 4*(Math.floor(y)*img.width+Math.floor(x));
    return [pixels[i],pixels[i+1],pixels[i+2]];
  }
  if (!texts) {
    const grid = [];
    for(let y=24;y<Math.min(img.height,420);y+=29) {
      for(let x=14;x<img.width;x+=33) grid.push(...color(x,y));
    }
    return grid;
  }
  function luminance(rgb) {
    const linear = rgb.map(value => value / 255).map(v => v<=.04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
    return .2126*linear[0]+.7152*linear[1]+.0722*linear[2];
  }
  for(const entry of Object.values(texts)) {
    const [x,y,w,h] = entry.rect;
    const alpha = entry.rgba[3]/255;
    const ratios = [];
    for(let i=1;i<=9;i++) for(let j=1;j<=3;j++) {
      const bg = color(x+w*i/10,y+h*j/4);
      const fg = bg.map((c,k)=>alpha*entry.rgba[k]+(1-alpha)*c);
      const a = luminance(bg), b = luminance(fg);
      ratios.push((Math.max(a,b)+.05)/(Math.min(a,b)+.05));
    }
    ratios.sort((a,b)=>a-b);
    entry.ratio = Number(ratios[Math.floor(ratios.length/2)].toFixed(2));
    entry.minimum = Number(ratios[0].toFixed(2));
  }
  return texts;
}

async function inspect(app, engine, viewport, findings, observations) {
  const browser = await engine.launch();
  const mobile = viewport.width < 768;
  const device = engine.name()+'-'+viewport.width;
  try {
    const page = await browser.newPage({viewport, isMobile:mobile, hasTouch:mobile, reducedMotion:'reduce', deviceScaleFactor:1});
    page.setDefaultTimeout(15000);
    page.on('pageerror',err=>findings.push(device+' '+err.message));
    await page.route('**/*',r=>r.request().url().startsWith(app.origin+'/')?r.continue():r.abort());
    await page.context().addCookies([{
      name:'np_session',value:(await app.cookie('alice')).slice('np_session='.length),url:app.origin,httpOnly:true
    }]);
    await page.goto(app.origin+'/#fiche');
    await page.locator('#fiche.active').waitFor();
    await page.locator('.np-sheet-nav [aria-controls="np-sheet-inventory"]').click();
    await page.locator('#np-sheet-inventory').waitFor();
    await page.mouse.move(1,1);
    await page.evaluate(()=>document.fonts.ready);
    const baseline = {};
    for(const view of ['fiche','accueil']) {
      if(view==='accueil') {
        await page.locator('#main-tabs [data-app-tab="accueil"]').click();
        await page.locator('#accueil.active').waitFor();
        await page.mouse.move(1,1);
      }
      for(const id of themes) {
        const name = device+'-'+id+'-'+view;
        const check = (condition,msg)=>{ if(!condition) findings.push(name+' '+msg); };
        await page.evaluate(theme=>{
          NPThemeEngine.apply(theme);
          window.scrollTo({top:0,behavior:'instant'});
        },id);
        await page.waitForFunction(theme=>document.documentElement.dataset.themeActive===theme &&
          document.body.dataset.themeActive===theme && !document.querySelector('#login-transition-overlay.active'),id);
        // Le repère de la palette change avant le chargement du paysage. Mesurer
        // seulement le rendu final et détecter les illustrations manquantes.
        await page.evaluate(async()=>{
          const scene=getComputedStyle(document.querySelector('#s-app'),'::before').backgroundImage;
          const urls=[...scene.matchAll(/url\("([^"]+)"\)/g)].map(match=>match[1]);
          await Promise.all(urls.map(url=>{
            const image=new Image();
            image.src=url;
            return image.decode();
          }));
        });
        const capture = style=>page.screenshot({animations:'disabled',scale:'css',style});
        // Laisser le panorama et ses calques en place, retirer seulement les éléments de premier plan.
        const scene = await capture('#s-app .app-header,#main-tabs,#app-root > .tab-content.active {opacity:0!important}');
        const sky = await page.evaluate(sample,{png:scene.toString('base64')});
        if(id==='dark') baseline[view] = {sky};
        const reference = baseline[view];
        const diff = sky.reduce((sum,c,i)=>sum+Math.abs(c-reference.sky[i]),0)/sky.length;
        const row = {name,backdropChange:Number(diff.toFixed(2))};
        observations.push(row);
        if(id!=='dark') check(diff>4,'le fond reste identique ou presque au thème de base ('+row.backdropChange+')');
        await page.screenshot({path:path.join(output,name+'.png'),animations:'disabled'});
        const sheet = view==='fiche';
        const state = await page.evaluate(layout,{surfaces:sheet?surfaces:[],labels:sheet?labels:homeLabels});
        check(state.theme===id,'thème remplacé pendant l’affichage');
        check(state.overflow<=1,'débordement horizontal de '+state.overflow+' px');
        const background = await capture(hiddenText);
        row.texts = await page.evaluate(sample,{png:background.toString('base64'),texts:state.texts});
        row.panel = state.panel;
        if(id==='dark') reference.panel=state.panel;
        for (const selector of sheet ? surfaces : []) {
          const value = row.panel[selector];
          if (selector==='#au-search-btn' && mobile && !value) continue;
          check(!!value,selector+' introuvable');
          if(id!=='dark' && value) {
            check(JSON.stringify(value)!==JSON.stringify(reference.panel[selector]),selector+' garde la couleur de base');
          }
        }
        if (sheet) {
          for(const selector of labels) check(row.texts[selector],selector+' hors zone de lecture ou masqué');
        } else {
          for(const selector of homeLabels) check(row.texts[selector],selector+' hors zone de lecture ou masqué');
        }
        for(const [selector,entry] of Object.entries(row.texts)) {
          check(entry.ratio>=entry.threshold,selector+' contraste médian '+entry.ratio+' < '+entry.threshold);
        }
        console.log(name+' • écart fond '+row.backdropChange+' • '+Object.keys(row.texts).length+' libellés contrôlés');
      }
    }
  } finally { await browser.close(); }
}

(async()=>{
  fs.mkdirSync(output,{recursive:true});
  const app = await createLocalApp({httpPreview:true});
  const findings = [], observations = [];
  try {
    const players = app.players;
    Object.assign(players.find(p=>p.id==='p_alice'),{
      name:'Solstice',classe:'Duelliste',equipment:{helmet:'Heaume de givre',chest:null,legs:'Bottes'},
      inventory:[{id:'potion',name:'Potion',qty:1,category:'Consommable'}]
    });
    await app.seed('players',players);
    await inspect(app,chromium,{width:1440,height:960},findings,observations);
    await inspect(app,webkit,{width:390,height:844},findings,observations);
    assert.deepEqual(app.errors,[]);
    assert.equal(app.requests.filter(r=>r.action==='self_set_theme').length,0);
  } finally {
    fs.writeFileSync(path.join(output,'report.json'),JSON.stringify({findings,observations},null,2));
    await app.close();
  }
  assert.equal(findings.length,0,findings.join('\n'));
  console.log('Fonds, surfaces et contraste des textes échantillonnés sur ordinateur et mobile.');
})().catch(err=>{console.error(err);process.exitCode=1;});
