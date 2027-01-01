'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

(async () => {
  const app = await createLocalApp();
  const errors = [];
  let browser;
  try {
    const alice = app.players.find(player => player.id === 'p_alice');
    alice.inventory = [{ id: 'potion', name: 'Potion boréale', category: 'Consommable', qty: 4 }];
    app.accounts.find(account => account.id === 'bob').pid = null;
    await app.seed('players', app.players.filter(player => player.id !== 'p_bob'));
    await app.seed('accounts', app.accounts);
    await app.seed('events', [{ id: 'expedition', nom: 'Expédition polaire', date: Date.now() + 86400000,
      type: 'exploration', desc: 'Rendez-vous au camp.', max: 3, hidden: false, inscrits: [] }]);

    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', hasTouch: true });
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://**/*', route => route.abort());
    const find = selector => page.locator(selector);
    const burger = find('#burger-btn');
    const search = page.getByRole('button',{ name: 'Rechercher dans le Compagnon', exact: true });
    async function checkLayout() {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
      assert.equal(await find('#team-btn:visible, #drawer-staff-section:visible, .staff-only:visible').count(), 0);
      const buttons = await find('#s-app button:visible, #cmdk-list button:visible').allInnerTexts();
      assert.doesNotMatch(buttons.join('\n'), /Panel MJ|Atelier bestiaire|Administration|Simulation/);
    }
    async function home() {
      await find('#main-tabs [data-app-tab="accueil"]').click();
      await find('#accueil.active .au-hero').waitFor();
    }
    async function signInAs(role) {
      await page.context().addCookies([{
        name: 'np_session', value: (await app.cookie(role)).slice('np_session='.length), url: app.origin, httpOnly: true
      }]);
      // Une autre session doit charger le document entier, même si seul le fragment change.
      await page.goto(app.origin + '/?session=' + role + '#accueil');
      await find('#accueil.active .au-hero').waitFor();
    }
    async function openUniverse() {
      await burger.waitFor();
      const box = await burger.boundingBox();
      assert.ok(box.y > 700 && box.y + box.height <= 845, 'Menu en bas de l’écran');
      await burger.click();
      await find('#univers.active #drawer-world-section').waitFor();
      assert.equal(await find('#univers.active h1').innerText(), 'Univers');
      assert.equal(await page.getByRole('dialog').count(), 0);
      assert.equal(await burger.getAttribute('aria-current'), 'page');
      await checkLayout();
    }

    await page.goto(app.origin);
    const tree = find('main#np-oath-tree');
    async function checkTreePage(previous) {
      await tree.locator('[data-tree-exit]').waitFor();
      assert.equal(await find(previous+'.active').evaluate(el=>getComputedStyle(el).display), 'none');
      assert.equal(await tree.evaluate(el=>!!el.closest('dialog,[role="dialog"],[aria-modal="true"]')), false);
      assert.equal(await tree.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return Math.abs(r.x)<=1 && Math.abs(r.y)<=1 && Math.abs(r.width-innerWidth)<=1 && Math.abs(r.height-innerHeight)<=1;
      }), true, 'L’arbre occupe toute la page');
    }
    await find('.np-public-nav [data-public-section="np-univers"]').click();
    await find('#np-univers:focus').waitFor();
    for (const entry of ['.np-public-nav', '.np-discover']) {
      const trigger = find(entry+' [data-open-oath-tree="public"]');
      await trigger.scrollIntoViewIfNeeded();
      const y = await page.evaluate(()=>window.scrollY);
      await trigger.click();
      await tree.locator('[data-tree-oath="Duelliste"]').waitFor();
      await checkTreePage('#s-home');
      assert.equal(new URL(page.url()).hash, '#serments');
      assert.equal(await tree.locator('[data-tree-pick]').count(), 0);
      await tree.locator('[data-tree-exit]').click();
      await tree.waitFor({state:'hidden'});
      await find(entry+' [data-open-oath-tree="public"]:focus').waitFor();
      await page.waitForFunction(top=>window.scrollY===top,y);
    }
    await find('.np-public-nav [data-public-section="np-home-content"]').click();
    await find('#np-home-content:focus').waitFor();
    await page.waitForFunction(()=>window.scrollY<3);
    assert.ok(await find('.np-nav-login').evaluate(b=>b.getBoundingClientRect().top>=-1),'Le retour en haut révèle le bouton de connexion');
    await find('.np-start-card').click();
    const guideTree=find('#s-first-steps [data-open-oath-tree="public"]');
    await guideTree.click();
    await tree.locator('[data-tree-oath="Croisé"]').waitFor();
    await checkTreePage('#s-first-steps');
    await page.keyboard.press('Escape');
    await find('#s-first-steps.active [data-open-oath-tree="public"]:focus').waitFor();
    await find('#s-first-steps .np-steps-footer .np-steps-button').click();
    await find('#s-home .np-nav-login').click();
    await find('#login-id').fill('Alice');
    await find('#login-pass').fill('Alice-audit-123!');
    await find('#login-pass').press('Enter');
    await find('.au-intro').filter({ hasText: 'Alice' }).waitFor();
    assert.equal(await find('.au-intro h1').innerText(),'Alice');
    assert.doesNotMatch(await find('.au-intro .au-hello').innerText(),/Alice/);
    const links = find('.au-home-links');
    const agenda = links.locator('[data-au-route="evenements"]');
    await links.locator('.au-spot[data-au-route="evenements"] strong').filter({ hasText: 'Expédition polaire' }).waitFor();
    assert.equal(await agenda.locator('time[datetime]').isVisible(), true);
    await checkLayout();
    const identity = find('.au-primary[data-au-route="fiche"]');
    assert.equal(await identity.locator('.au-monogram').innerText(), 'A');
    assert.equal(await identity.locator('img, .au-art').count(), 0);
    const shortcuts = find('#p-accueil-c [data-au-route]');
    const routes = await shortcuts.evaluateAll(nodes => nodes.map(node => node.dataset.auRoute));
    assert.deepEqual([...routes].sort(), ['archives', 'cartes', 'evenements', 'fiche', 'inventory', 'journal']);
    assert.equal(await links.getByRole('button').count(), 3);
    for (const [route,name] of [['fiche','Voir son perso'], ['cartes','Carte'], ['evenements',/Événements/i]]) {
      const link = links.getByRole('button', { name, exact:true });
      assert.equal(await link.getAttribute('data-au-route'), route);
    }
    const tiles = find('#p-accueil-c .au-tile');
    const tileLabels = {
      archives:'Archives', inventory:'Inventaire', journal:'Journal', bestiaire:'Bestiaire',
      profil:'Mon compte', serments:'Serments', 'panel-mj':'Suivi NP', joueurs:/^Personnages(?:\s|$)/,
      database:'Administration', 'bestiaire-admin':'Atelier bestiaire', collection:'Collection'
    };
    async function checkTiles(expected) {
      const actual = await tiles.evaluateAll(buttons => buttons.map(button => button.dataset.auRoute));
      assert.deepEqual(actual.sort(), [...expected].sort());
      assert.equal(await tiles.locator('.au-engraving, img, .au-meta').count(), 0);
      for (const route of expected) {
        const tile = find('.au-tile[data-au-route="' + route + '"]');
        const button = page.getByRole('button', { name:tileLabels[route], exact:true });
        assert.ok(await tile.and(button).isVisible(), 'Libellé accessible pour ' + route);
        const icon = tile.locator('svg[aria-hidden=true]');
        assert.ok(await icon.isVisible(), 'Icône visible pour ' + route);
        assert.ok(await icon.locator('path').count(), 'Icône dessinée pour ' + route);
      }
    }
    await checkTiles(['archives','inventory','journal']);
    for (const [route, chapter] of [['journal','stories'], ['inventory','inventory']]) {
      const tile = find('.au-tile[data-au-route="' + route + '"]');
      assert.equal(await tile.locator('svg').getAttribute('data-symbol'), route);
      const button = find('.np-sheet-nav [aria-controls="np-sheet-' + chapter + '"]');
      assert.equal(await button.textContent(), (await tile.innerText()).trim());
    }
    for (const [width, height] of [[320,640], [390,844], [568,320], [667,320], [844,390], [820,1024], [1024,768], [1180,800], [1440,1000]]) {
      await page.setViewportSize({width,height});
      const bounds = await page.evaluate(async () => {
        await document.fonts.ready;
        // Let the resize event and the navigation's layout update finish before hit-testing.
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const cta = document.querySelector('.au-primary');
        const r = cta.getBoundingClientRect();
        const nav = document.querySelector('#main-tabs').getBoundingClientRect();
        const overlaps = [];
        const small = [];
        const caption = document.querySelector('.au-overview > span');
        if (parseFloat(getComputedStyle(caption).fontSize) < 12) small.push(caption.innerText);
        for (const button of document.querySelectorAll('#p-accueil-c [data-au-route], #main-tabs [data-app-tab="evenements"]')) {
          const box=button.getBoundingClientRect();
          if (box.left < -1 || box.right > innerWidth+1 || button.scrollWidth > button.clientWidth+1) overlaps.push(button.innerText);
          if (!button.dataset.auRoute) continue;
          if (box.width < 44 || box.height < 44) small.push(button.innerText);
          const icons = [...button.querySelectorAll('svg')].map(el => el.getBoundingClientRect());
          const nodes = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
          while (nodes.nextNode()) {
            const node = nodes.currentNode;
            if (!node.textContent.trim() || node.parentElement.closest('[aria-hidden=true]')) continue;
            if (parseFloat(getComputedStyle(node.parentElement).fontSize) < 12) small.push(node.textContent);
            const range = document.createRange();
            range.selectNodeContents(node);
            if ([...range.getClientRects()].some(rect => icons.some(icon => rect.right > icon.left && rect.left < icon.right &&
                rect.bottom > icon.top && rect.top < icon.bottom))) overlaps.push(node.textContent);
          }
        }
        return {
          overlaps, small,
          visible: r.top >= 0 && r.bottom <= (nav.width > nav.height ? nav.top : innerHeight),
          clickable: cta.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2)),
          fits: document.documentElement.scrollWidth <= innerWidth
        };
      });
      assert.deepEqual(bounds, {overlaps:[], small:[], visible:true, clickable:true, fits:true}, width + ' × ' + height);
    }

    // Suivre l’ordre du document, quelle que soit la disposition des raccourcis.
    await shortcuts.first().focus();
    for (const [index,route] of routes.entries()) {
      if (index) await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.dataset.auRoute), route);
    }
    for (const route of ['cartes','evenements']) {
      await find('.au-home-links [data-au-route="'+route+'"]').click();
      await find('#'+route+'.active').waitFor();
      if (route==='evenements') assert.equal(await find('#evenements h1').innerText(),'Événements');
      await home();
    }
    await find('.au-tile[data-au-route="journal"]').click();
    await find('#fiche.active #np-sheet-stories:focus').waitFor();
    assert.equal(await find('#p-journal-fiche-content .np-journal-reading').innerText(), alice.journal);
    assert.equal(await find('#journal-fiche-text, #p-journal-fiche-btns button').count(), 0);
    await home();
    await find('.au-tile[data-au-route="inventory"]').press('Enter');
    await find('#fiche.active #np-sheet-inventory:focus').waitFor();
    assert.equal(await find('#p-csel, #p-cnote, #np-item-review, [onclick="playerConsume()"]').count(), 0);
    assert.equal(await find('#p-inv-c .iiqty').innerText(), '×4');
    assert.match(await find('#p-inv-c').innerText(), /Potion boréale/);
    await home();
    await search.click();
    await find('#cmdk-list .cmdk-item.active').waitFor();
    await checkLayout();
    await find('#cmdk-input').fill('boss');
    await find('.cmdk-empty').waitFor();
    await find('#cmdk-input').fill('duelliste');
    await find('.cmdk-item.active').filter({ hasText: 'Duelliste' }).waitFor();
    await find('#cmdk-input').press('Enter');
    await tree.locator('[data-tree-oath="Duelliste"][aria-pressed="true"]:focus').waitFor();
    await checkTreePage('#s-app');
    await page.keyboard.press('Escape');
    await tree.waitFor({state:'hidden'});
    await find('#accueil.active .au-hero').waitFor();
    await search.click();
    await find('#cmdk-input').fill('loup');
    await find('.cmdk-item.active').filter({ hasText: 'Loup' }).waitFor();
    await find('#cmdk-input').press('Enter');
    await find('#bestiaire.active .bnm').filter({ hasText: 'Loup' }).waitFor();
    await home();
    await burger.press('Enter');
    await find('#univers.active [data-drawer-page=synopsis]:focus').waitFor();
    await page.keyboard.press('Escape');
    await find('#burger-btn:focus').waitFor();
    await search.click();
    await find('#cmdk-input').fill('inventaire');
    await find('.cmdk-item.active').filter({ hasText: 'Mon inventaire' }).waitFor();
    await find('#cmdk-input').press('Enter');
    await find('#fiche.active #np-sheet-inventory:focus').waitFor();
    await home();

    await page.setViewportSize({ width: 390, height: 844 });
    await openUniverse();
    assert.equal(await find('#main-tabs [aria-current="page"] .au-icon:visible').count(), 1);
    assert.equal(await find('#univers.active [data-drawer-page="evenements"]').count(), 0);
    await find('#hdr-back').tap();
    await find('#accueil.active').waitFor();
    await find('#main-tabs [data-app-tab="evenements"]').tap();
    await find('.np-agenda-card').filter({ hasText: 'Expédition polaire' }).waitFor();
    assert.equal(await burger.getAttribute('aria-current'), null);
    await home();
    await checkLayout();

    await app.seed('events', [{id:'sans-date',nom:'Départ à confirmer',date:null,hidden:false,inscrits:[]}]);
    await signInAs('bob');
    await find('#s-app.is-pending .au-primary[data-au-route="premiers-pas"]').waitFor();
    assert.equal(await find('#p-accueil-c [data-au-route="premiers-pas"]').count(), 1);
    assert.equal(await find('#pending-banner button:visible').count(), 0);
    assert.equal(await links.getByRole('button',{name:'Lier ma fiche',exact:true}).getAttribute('data-au-route'), 'premiers-pas');
    assert.equal(await find('#p-accueil-c [data-au-route="evenements"]').count(), 1);
    assert.equal(await find('#p-accueil-c .au-spot, #p-accueil-c time').count(), 0);
    assert.equal((await agenda.innerText()).trim(), 'Événements');
    await checkTiles(['bestiaire','profil','serments']);
    assert.ok(await find('#fiche [data-emblem="serments"] svg path').count());
    assert.equal(await find('.au-has-sheet:visible, [data-au-route="journal"]:visible, [data-au-route="inventory"]:visible').count(), 0);
    await agenda.tap();
    await find('#evenements.active .np-agenda-card').filter({ hasText: 'Départ à confirmer' }).waitFor();
    await home();
    await openUniverse();
    await find('#univers.active').getByRole('button', { name: /^Premiers pas/ }).click();
    await find('#premiers-pas.active #p-first-steps-c').waitFor();

    for (const [role, routes] of Object.entries({
      mj: ['panel-mj', 'joueurs', 'archives'],
      admin: ['panel-mj', 'joueurs', 'database'],
      designer: ['bestiaire-admin', 'bestiaire', 'serments', 'collection']
    })) {
      await signInAs(role);
      await checkTiles(routes);
      assert.equal(await find('#p-accueil-c .au-vitals, #p-accueil-c .au-spot').count(), 0);
      const target = role === 'designer' ? 'bestiaire-admin' : 'panel-mj';
      await find('.au-tile[data-au-route="' + target + '"]').tap();
      await find('#' + target + '.active').waitFor();
    }
    await page.setViewportSize({width:1440,height:900});
    await signInAs('admin');
    assert.equal(await find('#accueil .au-campaign').isVisible(), false);
    assert.equal(await find('#accueil [data-au-route]:visible').count(),3);
    const heading = find('#accueil .au-intro h1');
    for (const [hour, greeting] of [[0,'Bonne nuit'],[6,'Bonjour'],[12,'Bon après-midi'],[18,'Bonsoir']]) {
      const localTime = await page.evaluate(h => new Date(2027,0,1,h).getTime(),hour);
      await page.clock.setFixedTime(localTime);
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      assert.equal(await heading.innerText(),greeting + ', Admin.');
    }
    await page.setViewportSize({width:390,height:844});
    assert.equal(await find('#accueil .au-campaign').isVisible(), true);
    assert.deepEqual(errors, []);
    assert.deepEqual(app.errors, []);
    console.log('Aurore · Accueil des cinq profils, clavier, tactile, fiche, recherche et agenda avec ou sans date OK.');
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
