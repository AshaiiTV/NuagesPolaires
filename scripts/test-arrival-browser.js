'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { engine, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp } = require('./helpers/local-app');

async function offlinePortal(browser, app, errors) {
  const page = await browser.newPage({viewport:{width:390,height:844}, ...touchOptions(), locale:'fr-FR'});
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://**/*', route => route.abort());
  const db = '**/.netlify/functions/db';
  await page.route(db, route => route.abort('internetdisconnected'));
  await page.goto(app.origin);
  const banner = page.locator('#np-api-status-banner');
  await banner.locator('[data-api-action=hide]').waitFor();
  await page.waitForFunction(() => window._dbOffline && !document.getElementById('db-loader'));
  const login = page.locator('.np-nav-login');
  assert.ok(await login.evaluate(el => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2));
  }), 'Le bandeau doit laisser accessible le bouton Espace joueur');
  await page.unroute(db);
  await banner.locator('[data-api-action=retry]').tap();
  await page.waitForFunction(() => !window._dbOffline && window._dbCache.public_stats);
  const counts = await page.evaluate(() => {
    const all = Object.values(getAllSD());
    return [all.length, all.filter(oath => !oath.hidden).length, Number(document.getElementById('hf-serments').textContent)];
  });
  assert.ok(counts[0]>counts[1]);
  assert.equal(counts[1],counts[2]);
  await login.tap();
  await page.locator('#s-login.active').waitFor();
  await page.close();
}

async function exercise(browser, app, width, height, errors) {
  const mobile = width < 700;
  const page = await browser.newPage({ viewport:{ width,height }, ...touchOptions(mobile), locale:'fr-FR' });
  page.setDefaultTimeout(7500);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://**/*', route => route.abort());
  const el = selector => page.locator(selector);
  const shot = async name => {
    if (width !== 390 || !process.env.NP_TEST_OUTPUT) return;
    await page.screenshot({path:path.join(process.env.NP_TEST_OUTPUT, 'arrivee-' + name + '.png'),animations:'disabled'});
  };
  await page.goto(app.origin);
  if (!mobile) {
    const title = await el('#np-home-title').boundingBox();
    assert.ok(title.x + title.width < width / 2, 'Le titre laisse les montagnes et le reflet de la lune visibles');
  }
  if (width === 390) {
    // 01 & 02 – Discover the game and request an invitation without an account.
    await el('.np-start-card').click();
    const guide = el('#s-first-steps');
    assert.match(await guide.innerText(), /Tu joues par écrit sur Discord/);
    assert.equal(await guide.locator('.np-steps-step').count(), 4);
    await shot('guide');
    await guide.locator('.np-steps-step').nth(1).getByRole('button',{name:'Lire le règlement et m’inscrire'}).click();
    await el('#s-hrp.active #hrp-content .rsec').first().waitFor();
    await el('#s-hrp .hrp-actions .btn-out').click();
    await el('#s-first-steps.active').waitFor();
    await guide.locator('.np-steps-actions [data-np-help]').click();
    await page.keyboard.press('Escape');
    await el('#np-access-help').waitFor({state:'hidden'});
    await guide.locator('details:nth-of-type(2) summary').click();
    await guide.locator('details [data-np-help]').click();
    await el('#help-close').click();
    await guide.locator('.np-steps-footer button').click();
    await el('.np-discover button[data-public-section="np-communaute"]').click();
    await el('#np-communaute [data-np-help]').click();
    assert.ok(await el('#help-pseudo').isHidden());
    await el('#help-discord').fill('@exemple_fictif');
    await shot('invitation');
    await el('#help-submit').click();
    await el('#help-result').filter({ hasText:'Demande reçue' }).waitFor();
    await el('#help-close').click();
    // 04 – The help flow keeps the original sign-in form intact after a rejection.
    await el('.np-nav-login').click();
    await page.setViewportSize({width:320,height:568});
    await el('#login-help').click();
    assert.ok(await el('#help-form').isHidden());
    await el('#help-forgotten summary').click();
    assert.match(await el('#help-forgotten p').innerText(),/ticket privé/);
    assert.ok(await el('#help-submit').isHidden());
    assert.ok(await el('#help-pseudo').isDisabled());
    assert.ok(await el('#np-access-help').evaluate(dialog => dialog.scrollHeight <= dialog.clientHeight + 1),
      'Le ticket et le retour sont visibles sans défilement à 320 × 568');
    await el('#help-password summary').press('Enter');
    await el('#help-pseudo:enabled').waitFor();
    assert.ok(await el('#help-forgotten p').isHidden());
    await el('#help-forgotten summary').press('Space');
    await el('#help-pseudo:disabled').waitFor({state:'attached'});
    assert.ok(await el('#help-form').isHidden());
    await el('#help-close').click();
    await el('#login-help:focus').waitFor();
    await page.setViewportSize({width,height});
    await el('#login-id').fill('Alice');
    await el('#login-pass').fill('MotDePasseErrone!');
    await el('#login-pass').press('Enter');
    await el('#err-login').filter({ hasText:'incorrect' }).waitFor();
    await el('#login-pass:focus').waitFor();
    await el('#login-help').click();
    assert.ok(await el('#help-forgotten p').isHidden());
    assert.equal(await el('#help-pseudo').inputValue(), 'Alice');
    assert.equal(await el('#help-discord').inputValue(), '');
    await el('#help-discord').fill('@aide_fictive');
    await shot('acces');
    const sending = page.waitForRequest(r => r.url().endsWith('/auth') && r.postDataJSON().action === 'request_access_help');
    await el('#help-submit').click();
    assert.deepEqual((await sending).postDataJSON(), { action:'request_access_help', kind:'access', pseudo:'Alice', discord:'aide_fictive' });
    await el('#help-result').filter({hasText:'Demande reçue'}).waitFor();
    await el('#help-close').click();
    assert.equal(await el('#login-id').inputValue(), 'Alice');
    assert.equal(await el('#login-pass').inputValue(), '');
    assert.doesNotMatch(JSON.stringify(await page.context().storageState()), /exemple_fictif|aide_fictive/);
    await el('#login-form .btn-out').click();
  }
  // 03 – Each of the original eight chapters is accessible inside the same panel.
  await el('.np-hero-actions .np-action-primary').click();
  await el('#hrp-section').waitFor();
  assert.equal(await el('#hrp-section option').count(), 8);
  assert.equal(await el('#hrp-content .rsec').count(), 8);
  assert.ok(await el('#hrp-content .rules-essentials').isVisible());
  assert.ok((await el('#hrp-content').innerText()).length > 28000);
  await el('#s-hrp [data-np-help]').click();
  await el('#help-close').click();
  await el('#hrp-next').focus();
  await page.keyboard.press('Enter');
  assert.equal(await el('#hrp-section').inputValue(), '1');
  assert.ok(await el('#hrp-content:focus').isVisible());
  for (const index of [1,2,3,4,5,6,7,0,3]) {
    await el('#hrp-section').selectOption({index});
    const heading = el('#hrp-content .rsec h2').nth(index);
    await page.waitForFunction(i => {
      const body = document.getElementById('hrp-content');
      const top = body.querySelectorAll('.rsec h2')[i].getBoundingClientRect().top - body.getBoundingClientRect().top;
      return top >= 0 && top < 60 && document.getElementById('hrp-section').selectedIndex === i;
    }, index);
    assert.ok(await heading.isVisible());
  }
  assert.ok(await el('#hrp-progress').evaluate(element => element.value > 0));
  await shot('sommaire');
  await el('.hrp-actions .btn').click();
  assert.match(await el('#reg-format').innerText(), /2 à 32/);
  await el('#reg-pseudo').fill('Nuage!2026');
  for (const id of ['reg-pass', 'reg-pass2']) await el('#'+id).fill('EssaiCompte123!');
  await el('#reg-btn').click();
  await el('#reg-pseudo:focus[aria-invalid=true]').waitFor();
  assert.equal(await el('#reg-pseudo').getAttribute('aria-errormessage'), 'err-reg');
  await shot('pseudo');
  await el('#reg-pseudo').fill('Visiteur'+width);
  assert.equal(await el('#err-reg').innerText(), '');
  for (const id of ['reg-pass','reg-pass2']) assert.equal(await el('#'+id).inputValue(), 'EssaiCompte123!');
  const registrations = () => app.requests.filter(r => r.action === 'register').length;
  const initial = registrations();
  if (width === 390) {
    let interrupted = false;
    await page.route('**/.netlify/functions/db', async route => {
      if (!interrupted && route.request().postDataJSON().action === 'get_public_bundle') {
        interrupted = true;
        await el('#reg-status').filter({ hasText:'Chargement' }).waitFor();
        return route.fulfill({ status:503, json:{ok:false,error:'offline'} });
      }
      return route.continue();
    });
  }
  await el('#reg-btn').click();
  if (width === 390) {
    await el('#reg-retry').waitFor();
    assert.ok(await el('#reg-form').isHidden());
    assert.equal(await el('#np-api-status-banner.show, .np-api-toast').count(),0);
    await shot('reessayer');
    await el('#reg-retry').click();
  }
  // 05 – The event and creature must already be there before the first reload.
  await el('.au-spot').filter({hasText:'Expédition du navigateur'}).waitFor();
  assert.equal(registrations(), initial + 1);
  await shot('compte');
  await el('.au-primary[data-au-route="premiers-pas"]').click();
  await el('#premiers-pas.active .np-steps-account').filter({hasText:'Visiteur'+width}).waitFor();
  const home = async () => {
    await el('#main-tabs [data-app-tab="accueil"]').click();
    await el('.au-spot').filter({hasText:'Expédition du navigateur'}).waitFor();
  };
  await home();
  await el('.au-spot').click();
  const checkEvent = async () => {
    await el('#evenements.active .np-agenda-card').filter({hasText:'Expédition du navigateur'}).waitFor();
    assert.match(await el('#evenements').innerText(), /Rendez-vous au camp/);
    assert.equal(await el('#evenements [data-own-player-action], #evenements [data-event-staff-action]').count(),0);
  };
  await checkEvent();
  await el('#evenements .np-agenda-card').first().evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
  await shot('agenda');
  await home();
  await el('.au-tile[data-au-route="bestiaire"]').click();
  const wolf = el('#bestiaire.active .bnm').filter({hasText:'Loup'});
  await wolf.waitFor();
  await wolf.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
  await shot('bestiaire');
  await page.reload();
  await wolf.waitFor();
  await home();
  await el('.au-spot').click();
  await checkEvent();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth+1), false);
  await page.close();
}

async function inbox(browser, app) {
  const admin = await browser.newPage({viewport:{width:1440,height:900}});
  admin.setDefaultTimeout(7000);
  await admin.route('https://**/*', route => route.abort());
  await admin.context().addCookies([{name:'np_session',value:(await app.cookie('admin')).slice('np_session='.length),url:app.origin,httpOnly:true}]);
  await admin.goto(app.origin);
  await admin.locator('#team-btn').click();
  await admin.locator('#drawer-staff-section [data-drawer-page=database]').click();
  await admin.getByRole('button',{name:'Demandes',exact:true}).click();
  const box = admin.locator('#np-help-inbox');
  await box.getByText(/@aide_fictive/).waitFor();
  await box.getByText(/@exemple_fictif/).waitFor();
  if (process.env.NP_TEST_OUTPUT) await admin.screenshot({path:path.join(process.env.NP_TEST_OUTPUT, 'arrivee-demandes.png'),animations:'disabled'});
  admin.once('dialog',dialog=>dialog.accept());
  await box.getByRole('button',{name:/Clôturer.*@aide_fictive/}).click();
  await box.getByText(/Demande clôturée/).waitFor();
  assert.equal(await box.locator('article').count(),1);
  // A dropped sign-out must lock the page, including on reload. Retrying targets
  // only this session, even if another tab has subsequently signed in as Alice.
  let interrupted = true;
  await admin.route('**/.netlify/functions/auth', route => {
    if (interrupted && route.request().postDataJSON().action === 'logout') return route.abort('internetdisconnected');
    return route.continue();
  });
  const retry = admin.locator('#np-signout[open] #signout-retry:enabled');
  async function disconnect() {
    await admin.locator('#hdr-profile').click();
    await admin.locator('#profil.active').getByRole('button',{name:'Se déconnecter',exact:true}).click();
    await retry.waitFor();
    assert.equal(await admin.locator('#np-help-inbox').count(),0);
    await admin.keyboard.press('Escape');
    assert.ok(await retry.isVisible());
    await admin.reload();
    await retry.waitFor();
    assert.ok(await admin.locator('#s-app').isHidden());
    assert.doesNotMatch(await admin.content(),/exemple_fictif|aide_fictive/);
  }
  await disconnect();
  if (process.env.NP_TEST_OUTPUT) await admin.screenshot({path:path.join(process.env.NP_TEST_OUTPUT, 'arrivee-deconnexion.png'),animations:'disabled'});
  interrupted = false;
  await Promise.all([admin.waitForEvent('load'),retry.click()]);
  await admin.locator('#s-home.active').waitFor();
  assert.equal((await admin.context().cookies()).some(c=>c.name === 'np_session'),false);
  assert.equal(await admin.evaluate(() => localStorage.getItem('np_signout_pending')),null);
  await admin.locator('.np-nav-login').click();
  await admin.locator('#login-id').fill('Admin');
  await admin.locator('#login-pass').fill('Admin-audit-123!');
  await admin.locator('#login-pass').press('Enter');
  await admin.locator('#accueil.active .au-intro h1').filter({hasText:'Admin'}).waitFor();
  interrupted = true;
  await admin.evaluate(() => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage && key.startsWith('np_signout_')) throw new DOMException('Full', 'QuotaExceededError');
      return save.call(this,key,value);
    };
  });
  await disconnect();
  assert.ok(await admin.evaluate(() => sessionStorage.getItem('np_signout_pending')));
  await admin.context().addCookies([{name:'np_session',value:(await app.cookie('alice')).slice('np_session='.length),url:app.origin,httpOnly:true}]);
  interrupted = false;
  await retry.click();
  await admin.locator('#np-signout').waitFor({state:'hidden'});
  assert.ok(await admin.locator('#s-app').isHidden());
  await admin.reload();
  await admin.locator('.au-intro').filter({ hasText:'Alice' }).waitFor();
  await admin.close();
}

(async () => {
  const app = await createLocalApp({httpPreview:true});
  const errors = [];
  let browser;
  try {
    await app.seed('events',[{id:'essai',nom:'Expédition du navigateur',type:'exploration',date:Date.now()+86400000,max:3,inscrits:[],desc:'Rendez-vous au camp.',createdBy:'Admin'}]);
    browser = await engine.launch();
    for (const [width,height] of [[390,844],[360,640],[1440,900]]) {
      await exercise(browser,app,width,height,errors);
      console.log('Arrivée, inscription et compte en attente OK',width,height);
    }
    await inbox(browser,app);
    await app.seed('serments_custom', { Brume: {hidden:true} });
    await offlinePortal(browser,app,errors);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Administration des demandes OK');
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(error => {console.error(error);process.exitCode=1;});
