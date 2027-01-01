'use strict';

const assert = require('node:assert/strict');
const { engine, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp } = require('./helpers/local-app');

async function openHome(page, app, role) {
  await page.context().addCookies([{
    name:'np_session', value:(await app.cookie(role)).slice('np_session='.length), url:app.origin, httpOnly:true
  }]);
  // Changer de document et garder le même navigateur pour éprouver le changement de compte.
  await page.goto(app.origin + '/?session=' + role + '#accueil');
  await page.locator('#db-loader').waitFor({state:'detached'});
  await page.locator('#accueil.active .au-hero').waitFor();
}

async function portrait(page, src, oath) {
  const hero = page.locator('#accueil.active .au-hero');
  assert.equal(await hero.locator('.au-portrait').count(), src ? 1 : 0);
  assert.equal(await hero.locator('.au-oath-sky').count(), oath ? 1 : 0);
  if (!src) {
    assert.equal(await hero.locator('.au-portrait-image').count(), 0);
    return;
  }
  const art = hero.locator('.au-portrait[aria-hidden=true]');
  const image = art.locator('img.au-portrait-image');
  await image.waitFor();
  // Un avatar illisible peut être remplacé après le premier rendu.
  await page.waitForFunction(expected => {
    const img = document.querySelector('#accueil.active .au-hero .au-portrait-image');
    return img?.complete && img.naturalWidth > 0 && img.src === new URL(expected, location.href).href;
  }, src);
  if (oath) {
    const sky = art.locator('svg.au-oath-sky');
    assert.equal(await sky.getAttribute('data-oath'), oath);
    assert.ok(await sky.isVisible(), 'Constellation visible pour ' + oath);
    assert.ok(await sky.locator('path, line, circle, polyline, use').count(), 'Constellation dessinée pour ' + oath);
  }
}

async function checkControls(page, mobile) {
  const links = page.locator('#accueil.active .au-home-links [data-au-route]:visible');
  assert.equal(await links.count(), 3);
  await page.evaluate(() => document.fonts.ready);
  for (const button of await page.locator('#accueil.active [data-au-route]:visible').all()) {
    if (mobile) await button.tap({trial:true});
    else await button.click({trial:true});
    assert.ok(await button.evaluate(el => {
      const box = el.getBoundingClientRect();
      return box.left >= -1 && box.right <= innerWidth+1 &&
        el.contains(document.elementFromPoint(box.x + box.width/2, box.y + box.height/2));
    }), 'Bouton accessible à ' + page.viewportSize().width + ' px · ' + await button.innerText());
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1), 'Débordement horizontal');
}

async function checkStaff(page, name) {
  const hero = page.locator('#accueil.active .au-hero');
  const heading = await hero.locator('h1').innerText();
  assert.match(heading, /^(Bonne nuit|Bonjour|Bon après-midi|Bonsoir), /);
  assert.ok(heading.endsWith(name + '.'), heading);
  assert.equal(await hero.locator('.au-vitals').count(), 0);
}

async function changeCharacter(page, patch) {
  // Les variantes sont éphémères, aucune écriture de fiche.
  await page.evaluate(changes => {
    Object.assign(gpid(CU.pid), changes);
    renderAccueil('p-accueil-c');
  }, patch);
}

(async () => {
  const app = await createLocalApp({httpPreview:true});
  const errors = [];
  let browser;
  try {
    const aliceAvatar = app.origin + '/assets/images/silhouettes/astre-f.webp';
    const adminAvatar = app.origin + '/assets/images/silhouettes/lame-m.webp';
    const base = variant => '/assets/images/silhouettes/base-' + variant + '.webp';
    const alice = app.players.find(p => p.id === 'p_alice');
    const admin = app.players.find(p => p.id === 'p_admin');
    Object.assign(alice, {avatar:aliceAvatar, sexe:'feminin', classe:'Arcaniste'});
    Object.assign(admin, {name:'Orion', avatar:adminAvatar, sexe:'masculin', classe:'Croisé'});
    app.accounts.find(a => a.id === 'bob').pid = null;
    await app.seed('accounts', app.accounts);
    // La première fiche disponible pour le MJ appartient à un autre compte.
    await app.seed('players', [alice, admin]);
    browser = await engine.launch();
    async function device(mobile) {
      const page = await browser.newPage({
        ...touchOptions(mobile), reducedMotion:'reduce', locale:'fr-FR',
        viewport:mobile ? {width:390,height:844} : {width:1440,height:900}
      });
      page.setDefaultTimeout(10000);
      page.on('pageerror', e => errors.push(e.message));
      await page.route('**/*', route => new URL(route.request().url()).origin === app.origin ? route.continue() : route.abort());
      return page;
    }

    const page = await device(false);
    await openHome(page, app, 'alice');
    await portrait(page, aliceAvatar, 'Arcaniste');
    await page.locator('#accueil .au-portrait-image.au-full-length').waitFor();
    await checkControls(page, false);
    await changeCharacter(page, {classe:'Claymore'});
    await portrait(page, aliceAvatar, 'Duelliste');
    await changeCharacter(page, {classe:'Élémentaliste'});
    await portrait(page, aliceAvatar, 'Elementaliste');
    await changeCharacter(page, {classe:'Croisé'});
    await portrait(page, aliceAvatar, 'Croisé');
    await changeCharacter(page, {avatar:'data:image/png;base64,YnJva2Vu'});
    await portrait(page, base('f'), 'Croisé');
    await changeCharacter(page, {classe:'', avatar:'', sexe:'neutre'});
    await portrait(page, base('n'), null);

    await openHome(page, app, 'admin');
    await checkStaff(page, 'Admin');
    await portrait(page, adminAvatar, 'Croisé');
    await page.evaluate(() => loadPlayer('p_alice'));
    await page.locator('#fiche.active #p-nom').filter({hasText:'Alice'}).waitFor();
    await page.locator('#main-tabs [data-app-tab=accueil]').click();
    await page.locator('#accueil.active .au-hero').waitFor();
    await portrait(page, adminAvatar, 'Croisé');
    await checkStaff(page, 'Admin');
    await changeCharacter(page, {avatar:''});
    await portrait(page, base('m'), 'Croisé');
    await page.evaluate(() => {
      _dbCache.players = gp().filter(p => p.id !== CU.pid);
      renderAccueil('p-accueil-c');
    });
    await portrait(page, null, null);
    await checkStaff(page, 'Admin');
    await openHome(page, app, 'mj');
    await checkStaff(page, 'Maitre');
    await portrait(page, null, null);
    await openHome(page, app, 'bob');
    await page.locator('#accueil.active .au-primary[data-au-route="premiers-pas"]').waitFor();
    await portrait(page, null, null);
    await page.close();

    const mobile = await device(true);
    await openHome(mobile, app, 'alice');
    for (const [width, height] of [[390,844],[320,640],[568,320]]) {
      await mobile.setViewportSize({width,height});
      if (height > width) await portrait(mobile, aliceAvatar, 'Arcaniste');
      await checkControls(mobile, true);
    }
    await mobile.setViewportSize({width:320,height:640});
    await openHome(mobile, app, 'admin');
    await portrait(mobile, adminAvatar, 'Croisé');
    await checkStaff(mobile, 'Admin');
    await checkControls(mobile, true);
    await mobile.locator('#accueil .au-primary[data-au-route="fiche"]').tap();
    await mobile.locator('#fiche.active #p-nom').filter({hasText:'Orion'}).waitFor();
    assert.deepEqual(errors, []);
    assert.deepEqual(app.errors, []);
    assert.deepEqual((await app.read('players')).value, [alice, admin]);
    console.log(engine.name(), '· Portrait lié, silhouettes, Serments, changement de compte et accès tactiles vérifiés.');
  } finally {
    await browser?.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
