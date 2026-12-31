'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const clone = value => JSON.parse(JSON.stringify(value));
const source = fs.readFileSync(path.join(__dirname, '../assets/js/main.js'), 'utf8').replace(/\r\n/g, '\n');
function section(start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, 'Production boundaries must exist');
  return source.slice(from, to);
}
const code = [
  section('function roleKey(user){','function isAdminLike(user){'),
  section('function _dbSessionChangedError(){', 'async function _jsonPost('),
  section('function _rememberDbVersions(versions){', 'var _dbToken ='),
  section('function _dbWriteFailure(key, response){', 'function _enqueueDbWrite(key, value){'),
  section('var _OWN_PLAYER_ACTIONS=', '\nvar WEAPON_ICONS='),
  section('function _getNotifDeleted(pid){', '\nfunction notifType(n){'),
  section('function renderEventCard(ev,canEdit,isStaff,isPast){', '\nfunction openEventModal('),
  section('async function _setOwnEventParticipation(id,participating){', '\n\n// ==========================================\n// CARTE DU MONDE')
].join('\n');
const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture(role = 'mj') {
  const requests = [], notices = [], renders = [], reports = [];
  const clearButton = {
    getAttribute: () => 'notifications',
    setAttribute(name, value) { this[name] = value; }
  };
  const hero = { id: 'hero', name: 'Hero', inventory: [{ id: 'potion', name: 'Potion', qty: 2 }], history: [{ ts: 111, text: 'XP +1' }, { ts: 222, text: 'XP +2' }] };
  const stranger = { id: 'other', name: 'Other', journal: 'Preserved', inventory: [] };
  const event = { id: 'quest', nom: 'Quest', date: Date.now() + 86400000, inscrits: [], max: 3 };
  const context = {
    Date, Promise, CU: { pid: 'hero', name: 'Hero', role },
    _dbToken: true, _dbOffline: false, _dbSessionGeneration: 1, _notifPanelOpen: true,
    _dbVersions: { players: 'p1', events: 'e1' }, _dbCache: { players: [hero, stranger], events: [event] }, _DB_WRITE_QUEUE: {},
    _cloneForDb: clone, _normalizePlayerRecord: clone, _normalizeDbValueForKey: (_key,value) => clone(value),
    _reportDbWriteError: (key, error) => reports.push({ key, message: error.message }), _reportDbWriteSuccess() {},
    document: { querySelectorAll: selector => selector === '[data-own-player-action]' ? [clearButton] : [] },
    gp: () => context._dbCache.players,
    gpid: id => context._dbCache.players.find(player => player.id === id),
    getViewPid: () => context.viewPid || (context.CU && context.CU.pid),
    getEvents: () => context._dbCache.events,
    notif: (message, type) => notices.push({ message, type }),
    updateNotifBadge: () => renders.push(['badge']), renderNotifPanel: () => renders.push(['notifications']),
    renderEvents: target => renders.push(['events', target]),
    _dbCall: payload => new Promise(resolve => requests.push({ payload: clone(payload), resolve })),
    _jsonPost: (_url,payload) => new Promise(resolve => requests.push({payload: clone(payload), resolve})),
    EV_TYPES: { autre: { icon: '.', col: '#333333', label: 'Other' } },
    escHtml: String, escAttr: String, jsesc: String,
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(code, context);
  return { context, requests, notices, renders, reports, hero, stranger, event, clearButton,
    respond(index, key, value, version) { requests[index].resolve({ ok: true, status: 200, key, value: clone(value), version }); },
    fail(index, status = 503, code = undefined) { requests[index].resolve({ ok: false, status, code, error: 'Refus test' }); },
    changeSession() {
      context._dbSessionGeneration++;
      context.CU = { pid: 'new', role: 'joueur' };
      context._dbCache = { players: [{ id: 'new', name: 'New' }], events: [] };
      context._dbVersions = {};
      context._DB_WRITE_QUEUE = {};
    }
  };
}

test('La fiche ne fournit plus de déclaration de consommation, même aux comptes d’équipe', async () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.equal(/playerConsume|p-consume-card|p-cnote|p-csel|déclarer une consommation/i.test(html), false);
  assert.equal(/playerConsume|showItemReview|p-consume-card|p-cnote|p-csel/.test(source), false);
  for (const role of ['joueur','designer','mj','admin']) {
    const f = fixture(role);
    const before = clone(f.context._dbCache);
    const pending = f.context._runOwnPlayerMutation('players', {action:'consume_own_item',itemId:'potion'}, 'consume');
    await tick();
    assert.deepEqual(f.requests, [], role);
    assert.equal(await pending, false);
    assert.deepEqual(f.context._dbCache, before);
    assert.deepEqual(f.context._DB_WRITE_QUEUE, {});
  }
});

test('Single-flight notification writes preserve the complete record and neighbouring characters', async () => {
  const f = fixture();
  const before = clone(f.hero);
  const pending = f.context.clearAllNotifs('hero');
  assert.equal(await f.context.clearAllNotifs('hero'), false);
  await tick();
  assert.equal(f.requests.length, 1);
  assert.deepEqual(f.requests[0].payload, { action: 'dismiss_notifications', all: true, expectedVersion: 'p1' });
  assert.deepEqual(f.context.gpid('hero'), before);
  assert.equal(f.clearButton.disabled, true);
  assert.equal(f.clearButton['aria-busy'], 'true');
  assert.equal(f.renders.length, 0);
  const saved = { ...before, notifDeleted: [111, 222] };
  f.respond(0, 'players', [saved], 'p2');
  assert.equal(await pending, true);
  assert.deepEqual(f.context.gpid('hero'), saved);
  assert.deepEqual(f.context.gpid('other'), f.stranger);
  assert.equal(f.context._dbVersions.players, 'p2');
  assert.equal(f.clearButton.disabled, false);
  assert.equal(f.clearButton['aria-busy'], 'false');
  assert.equal(f.notices.filter(notice => notice.type === 'ok').length, 1);
});

test('A failed notification write never mutates inventory, history or hidden notifications', async () => {
  const f = fixture(), before = clone(f.context._dbCache);
  const pending = f.context.clearAllNotifs('hero');
  await tick(); f.fail(0);
  assert.equal(await pending, false);
  assert.deepEqual(f.context._dbCache, before);
  assert.equal(f.clearButton.disabled, false);
  assert.equal(f.renders.length, 0);
  assert.equal(f.notices.some(notice => notice.type === 'ok'), false);
});

test('A staff member cannot clear notifications from another displayed profile', async () => {
  const f = fixture('admin'); f.context.viewPid = 'other';
  assert.equal(await f.context.deleteNotif('other', 111), false);
  assert.equal(await f.context.clearAllNotifs('other'), false);
  assert.equal(f.requests.length, 0);
});

test('Notification clearing sends only an intention and rerenders after confirmation', async () => {
  const f = fixture();
  const pending = f.context.deleteNotif('hero', 111);
  assert.equal(await f.context.clearAllNotifs('hero'), false);
  await tick();
  assert.deepEqual(f.requests[0].payload, { action: 'dismiss_notifications', timestamp: 111, expectedVersion: 'p1' });
  assert.equal(f.context.getPlayerNotifs('hero').length, 2);
  assert.equal(f.renders.length, 0);
  const saved = { ...f.hero, notifDeleted: [111] };
  f.respond(0, 'players', [saved], 'p2');
  assert.equal(await pending, true);
  assert.equal(f.context.getPlayerNotifs('hero').length, 1);
  const all = f.context.clearAllNotifs('hero'); await tick();
  assert.deepEqual(f.requests[1].payload, { action: 'dismiss_notifications', all: true, expectedVersion: 'p2' });
  assert.equal(f.requests[1].payload.expectedVersion, 'p2');
  f.respond(1, 'players', [{ ...saved, notifDeleted: [111, 222] }], 'p3');
  assert.equal(await all, true);
  assert.equal(f.context.getPlayerNotifs('hero').length, 0);
  assert.equal(f.notices.filter(notice => notice.type === 'ok').length, 1);
});

test('Un effacement non confirmé est relu sans masquer une alerte arrivée entre les essais', async () => {
  const f=fixture();
  const first=f.context.clearAllNotifs('hero');
  await tick(); f.fail(0);
  assert.equal(await first,false);
  const next=f.context.clearAllNotifs('hero');
  await tick();
  assert.deepEqual(f.requests[1].payload,{action:'get',key:'players'});
  const updated={...f.hero,notifDeleted:[111,222],history:[...f.hero.history,{ts:333,text:'Sortie au phare'}]};
  f.respond(1,'players',[updated],'p2');
  assert.equal(await next,false);
  assert.equal(f.requests.length,2);
  assert.equal(f.context.getPlayerNotifs('hero')[0].ts,333);
  assert.match(f.notices.at(-1).message,/nouvelles notifications/);
  const last=f.context.clearAllNotifs('hero');
  await tick();
  assert.deepEqual(f.requests[2].payload,{action:'dismiss_notifications',all:true,expectedVersion:'p2'});
  f.respond(2,'players',[{...updated,notifDeleted:[111,222,333]}],'p3');
  assert.equal(await last,true);
});

test('Une notification déjà effacée ne provoque pas de nouvelle écriture', async () => {
  const f=fixture();
  const first=f.context.deleteNotif('hero',111);
  await tick(); f.fail(0);
  assert.equal(await first,false);
  const next=f.context.deleteNotif('hero',111);
  await tick();
  f.respond(1,'players',[{...f.hero,notifDeleted:[111]}],'p2');
  assert.equal(await next,true);
  assert.equal(f.requests.length,2);
  assert.equal(f.context.getPlayerNotifs('hero').length,1);
});

test('Participation sends only event ID and intention and never mutates an unconfirmed event', async () => {
  const f = fixture();
  const pending = f.context.eventInscrit('quest');
  assert.equal(await f.context.eventInscrit('quest'), false); await tick();
  assert.deepEqual(f.requests[0].payload, { action: 'set_event_participation', eventId: 'quest', participating: true, expectedVersion: 'e1' });
  assert.deepEqual(f.event.inscrits, []);
  f.respond(0, 'events', [{ ...f.event, inscrits: ['Hero'] }], 'e2');
  assert.equal(await pending, true);
  const leave = f.context.eventDesinscrit('quest'); await tick();
  assert.deepEqual(f.requests[1].payload, { action: 'set_event_participation', eventId: 'quest', participating: false, expectedVersion: 'e2' });
  f.fail(1, 409, 'VERSION_CONFLICT');
  assert.equal(await leave, false);
  assert.deepEqual(clone(f.context.getEvents()[0].inscrits), ['Hero']);
  assert.equal(f.notices.filter(notice => notice.type === 'ok').length, 1);
});

for (const pid of [null, 'hero']) {
  test('Le compte joueur ' + (pid ? 'lié' : 'en attente') + ' peut lire, sans écrire ni modifier le cache', async () => {
    const f = fixture('joueur'), c = f.context;
    c.CU.pid = pid;
    const before = clone(c._dbCache);
    for (const inscrits of [[], ['Hero', 'Other']]) {
      const card = c.renderEventCard({ ...f.event, inscrits }, false, false, false);
      assert.match(card, /Quest/);
      assert.doesNotMatch(card, /onclick|<button|np-agenda-actions|pour participer|Inscriptions ouvertes/);
      assert.equal(c.renderEventCard({ ...f.event, inscrits }, true, true, false), card);
      if (inscrits.length) {
        assert.match(card, /Other/);
        assert.equal(card.includes('Tu participes'), Boolean(pid));
      }
    }
    assert.equal(typeof c.playerConsume, 'undefined');
    assert.equal(await c.deleteNotif('hero',111), false);
    assert.equal(await c.clearAllNotifs('hero'), false);
    assert.equal(await c.eventInscrit('quest'), false);
    assert.equal(await c.eventDesinscrit('quest'), false);
    assert.equal(await c._runOwnPlayerMutation('players', {action:'consume_own_item'}, 'consume'), false);
    await assert.rejects(c._enqueueDbMutation('players', {action:'set'}), /lecture seule/);
    await tick();
    assert.deepEqual(c._dbCache, before);
    assert.deepEqual(c._DB_WRITE_QUEUE, {});
    assert.equal(f.requests.length, 0);
    assert.equal(f.renders.length, 0);
    assert.equal(f.notices.length, 0);
  });
}

test('Hidden, past and undated events offer no participation action', () => {
  const f = fixture('joueur');
  for (const [event, past] of [[{ ...f.event, hidden: true }, false], [{ ...f.event, date: null }, false], [{ ...f.event, date: Date.now() - 2000 }, true]]) {
    assert.doesNotMatch(f.context.renderEventCard(event, false, false, past), /onclick="event(?:Inscrit|Desinscrit)/);
  }
});

for (const action of ['notifications', 'participation']) {
  test(`A late ${action} response cannot affect a new session or show success`, async () => {
    const f = fixture();
    const pending = action === 'notifications' ? f.context.clearAllNotifs('hero') : f.context.eventInscrit('quest');
    await tick(); f.changeSession();
    const key = action === 'participation' ? 'events' : 'players';
    f.respond(0, key, key === 'events' ? [f.event] : [f.hero], 'old');
    assert.equal(await pending, false);
    assert.equal(f.context._dbCache.players[0].id, 'new');
    assert.equal(f.context._dbVersions[key], undefined);
    assert.deepEqual(f.context._DB_WRITE_QUEUE, {});
    assert.equal(f.notices.length, 0);
    assert.equal(f.renders.length, 0);
  });
}

test('A confirmed business refusal allows another action but does not advance the version', async () => {
  const f = fixture();
  const first = f.context.eventInscrit('quest'); await tick(); f.fail(0, 409, 'EVENT_FULL');
  assert.equal(await first, false);
  assert.equal(f.context._dbVersions.events, 'e1');
  assert.equal(f.context._DB_WRITE_QUEUE.events, undefined);
  const second = f.context.eventDesinscrit('quest'); await tick();
  assert.equal(f.requests.length, 2);
  assert.equal(f.requests[1].payload.expectedVersion, 'e1');
  f.respond(1, 'events', [f.event], 'e2');
  assert.equal(await second, true);
});

test('A revision conflict keeps later writes blocked until data is refreshed', async () => {
  const f = fixture();
  const first = f.context.deleteNotif('hero',111); await tick(); f.fail(0, 409, 'VERSION_CONFLICT');
  assert.equal(await first, false);
  const clear=f.context.clearAllNotifs('hero');
  await tick();
  assert.deepEqual(f.requests[1].payload,{action:'get',key:'players'});
  f.fail(1,503);
  assert.equal(await clear, false);
  assert.equal(f.requests.length, 2);
  assert.equal(f.requests.filter(r=>r.payload.action==='dismiss_notifications').length,1);
  assert.equal(f.context._dbVersions.players, 'p1');
  assert.equal(f.context.getPlayerNotifs('hero').length, 2);
});

test('A lost notification response is rechecked even after a separate journal refresh', async () => {
  const f = fixture();
  const pending = f.context.deleteNotif('hero',111);
  await tick(); f.fail(0,0);
  assert.equal(await pending,false);
  f.context._rememberDbVersions({players:'after-journal'});
  const retry = f.context.deleteNotif('hero',111);
  assert.equal(await f.context.deleteNotif('hero',111),false);
  assert.deepEqual(f.requests[1].payload,{action:'get',key:'players'});
  const updated = {...f.hero, journal:'Updated', notifDeleted:[111]};
  f.respond(1,'players',[updated,f.stranger], 'after-journal');
  assert.equal(await retry,true);
  assert.equal(f.requests.length,2);
  assert.deepEqual(f.context.gpid('hero'),updated);
  assert.deepEqual(f.context.gpid('other'),f.stranger);
});

for (const key of ['players','events']) {
  test('A late recovery read cannot cross sessions for ' + key, async () => {
    const f = fixture();
    const run = () => key==='players' ? f.context.clearAllNotifs('hero') : f.context.eventInscrit('quest');
    const attempt = run();
    await tick(); f.fail(0,0);
    assert.equal(await attempt,false);
    const noticeCount = f.notices.length;
    const retry = run();
    await tick();
    assert.deepEqual(f.requests[1].payload,{action:'get',key});
    f.changeSession();
    f.respond(1,key,key==='players'?[f.hero]:[f.event],'stale');
    assert.equal(await retry,false);
    assert.equal(f.requests.length,2);
    assert.equal(f.context._dbCache.players[0].id,'new');
    assert.equal(f.context._dbVersions[key],undefined);
    assert.deepEqual(f.context._DB_WRITE_QUEUE, {});
    assert.equal(f.notices.length,noticeCount);
  });
}

for (const key of ['players', 'events']) {
  test(`A queued staff ${key} snapshot cannot undo a just-confirmed own-player action`, async () => {
    const f = fixture();
    const staleSnapshot = clone(f.context._dbCache[key]);
    const ownAction = key === 'players' ? f.context.clearAllNotifs('hero') : f.context.eventInscrit('quest');
    const overwrite = f.context._enqueueDbMutation(key, { action: 'set', key, value: staleSnapshot });
    const rejected = assert.rejects(overwrite, { code: 'VERSION_CONFLICT' });
    await tick();
    const saved = key === 'players'
      ? [{ ...f.hero, notifDeleted: [111,222] }]
      : [{ ...f.event, inscrits: ['Hero'] }];
    f.respond(0, key, saved, 'new-revision');
    assert.equal(await ownAction, true);
    await rejected;
    assert.equal(f.requests.length, 1, 'The old snapshot must never reach the API');
    assert.equal(f.context._dbVersions[key], 'new-revision');
    if (key === 'players') assert.equal(f.context.getPlayerNotifs('hero').length, 0);
    else assert.deepEqual(clone(f.context.getEvents()[0].inscrits), ['Hero']);
  });
}

test('Snapshot protection also crosses another queued own-player command', async () => {
  const f = fixture();
  const stale = clone(f.context._dbCache.players);
  const journal = f.context._enqueueDbMutation('players', {action:'patch_own_player', patch:{journal:'Updated'}});
  const clear = f.context.clearAllNotifs('hero');
  const overwrite = f.context._enqueueDbMutation('players', { action: 'set', key: 'players', value: stale });
  const rejected = assert.rejects(overwrite, { code: 'VERSION_CONFLICT' });
  await tick();
  const saved = { ...f.hero, journal: 'Updated' };
  f.respond(0, 'players', [saved], 'p2');
  assert.equal((await journal).version, 'p2');
  await tick();
  assert.equal(f.requests[1].payload.expectedVersion, 'p2');
  f.respond(1, 'players', [{ ...saved, notifDeleted: [111, 222] }], 'p3');
  assert.equal(await clear, true);
  await rejected;
  assert.equal(f.requests.length, 2);
  assert.equal(f.context.gpid('hero').journal, 'Updated');
  assert.equal(f.context.getPlayerNotifs('hero').length, 0);
});

test('An error payload arriving in another session cannot report a save failure there', async () => {
  const f = fixture();
  const pending = f.context.clearAllNotifs('hero');
  await tick(); f.changeSession();
  f.fail(0, 503);
  assert.equal(await pending, false);
  assert.deepEqual(f.reports, []);
  assert.deepEqual(f.notices, []);
  assert.equal(f.context._dbCache.players[0].id, 'new');
});

test('Old queued commands stop silently before issuing a request in the new session', async () => {
  const f = fixture();
  const journal = f.context._enqueueDbMutation('players', {action:'patch_own_player', patch:{journal:'Updated'}});
  const clear = f.context.clearAllNotifs('hero');
  await tick(); f.changeSession();
  f.respond(0, 'players', [f.hero], 'old');
  await assert.rejects(journal, {code:'SESSION_CHANGED'});
  assert.equal(await clear, false);
  assert.equal(f.requests.length, 1);
  assert.deepEqual(f.reports, []);
  assert.deepEqual(f.notices, []);
});
