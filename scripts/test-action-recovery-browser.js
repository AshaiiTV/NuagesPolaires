'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { engine, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp } = require('./helpers/local-app');

// Real isolated handlers. Only the transport is interrupted, either before a
// request reaches the server or after a committed action loses its response.
async function main(){
  const app = await createLocalApp({httpPreview:true});
  const browser = await engine.launch();
  const db = '**/.netlify/functions/db';
  const errors = [];
  try {
    const admin = app.players.find(p => p.id === 'p_admin');
    admin.inventory = [{id:'potion', name:'Potion boréale', category:'Consommable', qty:5}];
    const ts = Date.now() - 3000;
    admin.history = [0,1,2].map(n => ({ts:ts+n,type:'item',text:'Objet reçu '+n,by:'Maitre'}));
    await app.seed('players', app.players);
    await app.seed('events', [{
      id:'camp', nom:'Retour au camp', date:Date.now()+86400000, type:'exploration',
      inscrits:['Bob'], max:3, desc:'Au bord du lac.', createdBy:'Admin'
    }]);
    const readAdmin = async () => (await app.read('players')).value.find(p => p.id === admin.id);
    const attendees = async () => (await app.read('events')).value[0].inscrits;
    const p = await browser.newPage({viewport:{width:360,height:640}, ...touchOptions(),
      locale:'fr-FR', reducedMotion:'no-preference'});
    p.setDefaultTimeout(7500);
    p.on('pageerror', e => errors.push(e.message));
    await p.route('https://**/*', route => route.abort());
    await p.context().addCookies([{name:'np_session',value:(await app.cookie('admin')).slice('np_session='.length),
      httpOnly:true,url:app.origin}]);
    const shot = async name => {
      if(process.env.NP_TEST_OUTPUT) await p.screenshot({
        path:path.join(process.env.NP_TEST_OUTPUT,'reprise-'+name+'.png'),animations:'disabled'
      });
    };
    const dismiss = n => () => p.evaluate(stamp => deleteNotif(CU.pid, stamp), ts+n);
    const clear = () => p.evaluate(() => clearAllNotifs(CU.pid));
    // No attendance controls in the public agenda. Exercise the retained
    // staff helpers with the linked administrator and the actual local API.
    const join = () => p.evaluate(() => eventInscrit('camp'));
    const leave = () => p.evaluate(() => eventDesinscrit('camp'));
    const participant = p.locator('.np-agenda-card .np-agenda-participant-own');
    const actions = (start,key) => app.requests.slice(start).filter(r => r.key===key ||
      r.action===(key==='players' ? 'dismiss_notifications':'set_event_participation')).map(r => r.action);
    async function settle(button){
      await button();
      await p.waitForFunction(() => !document.querySelector('[aria-busy=true][data-own-player-action]'));
    }
    async function disconnect(button){
      await p.context().setOffline(true);
      try {
        await settle(button);
        await p.locator('#np-api-status-banner.show.bad').waitFor();
        assert.equal(await p.locator('.np-api-toast').count(),0);
      }
      finally { await p.context().setOffline(false); }
      await p.locator('#np-api-status-banner.show.ok').waitFor();
      assert.equal(await p.evaluate(() => npApiHardening.state().online),true);
    }
    async function loseResponse(button, action){
      let committed = false;
      const interrupt = async route => {
        if(route.request().postDataJSON().action !== action) return route.continue();
        const response = await route.fetch();
        committed = response.status() === 200;
        await route.abort();
      };
      await p.route(db,interrupt);
      try { await settle(button); }
      finally { await p.unroute(db,interrupt); }
      assert.equal(committed,true);
      assert.equal(await p.locator('#np-api-status-banner.show.bad, .np-api-toast').count(),0);
    }
    await p.goto(app.origin);
    await p.locator('#main-tabs [data-app-tab=fiche]').tap();
    await p.locator('.np-sheet-nav [aria-controls=np-sheet-inventory]').tap();
    await p.locator('#np-sheet-inventory:focus').waitFor();
    const assertReadOnly = async () => {
      assert.equal(await p.locator('#fiche :is(input,textarea,select,form,[contenteditable]), #p-inv-staff, #p-consume-card').count(),0);
      assert.equal(await p.evaluate(() => typeof window.playerConsume), 'undefined');
      assert.equal(app.requests.filter(r => r.action === 'consume_own_item').length,0);
    };
    await assertReadOnly();
    assert.match(await p.innerText('#p-inv-c'),/×5/);
    await disconnect(dismiss(0));
    assert.deepEqual((await readAdmin()).notifDeleted || [],[]);
    let start = app.requests.length;
    await settle(dismiss(0));
    assert.deepEqual(actions(start,'players'),['get','dismiss_notifications']);
    assert.deepEqual((await readAdmin()).notifDeleted,[ts]);
    await assertReadOnly();
    console.log('Alerte hors ligne puis nouvel essai. Un seul effacement après relecture.');

    await loseResponse(dismiss(1),'dismiss_notifications');
    start = app.requests.length;
    await settle(dismiss(1));
    assert.deepEqual(actions(start,'players'),['get']);
    assert.deepEqual((await readAdmin()).notifDeleted,[ts,ts+1]);
    assert.deepEqual((await readAdmin()).history,admin.history);
    await assertReadOnly();
    await shot('stock');
    console.log('Réponse perdue après effacement. Aucun doublon, historique et fiche préservés.');

    const changed = (await app.read('players')).value;
    const updated = changed.find(v => v.id === admin.id);
    updated.inventory[0].qty = 2;
    updated.history.push({ts:ts+3,type:'item',text:'Stock modifié par le MJ',by:'Maitre'});
    await app.seed('players',changed);
    await settle(clear);
    assert.equal(app.requests.filter(r => r.action==='dismiss_notifications').at(-1).status,409);
    start = app.requests.length;
    await settle(clear);
    assert.deepEqual(actions(start,'players'),['get']);
    assert.deepEqual(await readAdmin(), updated);
    assert.equal(await p.evaluate(() => gpid(CU.pid).inventory[0].qty),2);
    assert.equal(await p.evaluate(() => getPlayerNotifs(CU.pid).length),2);
    await assertReadOnly();
    console.log('Inventaire modifié en parallèle. La nouvelle alerte reste visible et la fiche en lecture seule.');

    await p.locator('#main-tabs [data-app-tab=evenements]').tap();
    await p.locator('.np-agenda-card').waitFor();
    await disconnect(join);
    assert.deepEqual(await attendees(),['Bob']);
    start = app.requests.length;
    await settle(join);
    await participant.filter({hasText:'Admin'}).waitFor();
    assert.deepEqual(actions(start,'events'),['get','set_event_participation']);
    assert.deepEqual(await attendees(),['Bob','Admin']);
    await loseResponse(leave,'set_event_participation');
    start = app.requests.length;
    await settle(leave);
    await participant.waitFor({state:'detached'});
    assert.deepEqual(actions(start,'events'),['get']);
    assert.deepEqual(await attendees(),['Bob']);
    await loseResponse(join,'set_event_participation');
    start = app.requests.length;
    await settle(join);
    await participant.filter({hasText:'Admin'}).waitFor();
    assert.deepEqual(actions(start,'events'),['get']);
    assert.deepEqual(await attendees(),['Bob','Admin']);
    await shot('participation');
    console.log('Participation et désinscription. Reprise sans doubler une action déjà confirmée.');

    await disconnect(leave);
    const events = (await app.read('events')).value;
    events[0].date += 86400000;
    await app.seed('events',events);
    start = app.requests.length;
    await settle(leave);
    assert.deepEqual(actions(start,'events'),['get']);
    assert.deepEqual(await attendees(),['Bob','Admin']);
    await p.reload();
    await participant.filter({hasText:'Admin'}).waitFor();
    assert.deepEqual(await attendees(),['Bob','Admin']);
    assert.deepEqual(await readAdmin(),updated);
    await assertReadOnly();
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Date déplacée avant reprise. Aucune action automatique sur le rendez-vous modifié.');
  } finally { await browser.close(); await app.close(); }
}
main().catch(error => {console.error(error);process.exitCode=1;});
