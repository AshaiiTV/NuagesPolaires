'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../assets/js/first-steps.js'), 'utf8');
function fixture() {
  const target = { innerHTML: '' }, calls = [];
  const context = {
    CU: null, account: null, characters: [],
    document: { getElementById: id => ['guide', 'p-first-steps-c', 'public-first-steps-c'].includes(id) ? target : null },
    getCurrentAccount: () => context.account,
    gpid: id => context.characters.find(character => character.id === id),
    showScreen: id => calls.push(['screen', id]),
    switchDropTab: (...args) => calls.push(['tab', ...args]),
    closeMobileDrawer: () => calls.push(['close-mobile']),
    _closeAllNavDrops: () => calls.push(['close-desktop']),
    forceOpenOwnProfile: () => calls.push(['own-profile']),
    openSettings: tab => calls.push(['settings', tab]),
    location: { reload: () => calls.push(['reload']) }
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(source, context);
  return { context, target, calls, render() { context.renderFirstSteps('guide'); return target.innerHTML; } };
}

test('The guest guide preserves the rules-first registration flow and never opens the private shell', () => {
  const f = fixture();
  f.context.openFirstSteps();
  assert.ok(f.calls.some(call => call[0] === 'screen' && call[1] === 's-first-steps'));
  assert.match(f.target.innerHTML, /data-onboarding-state="guest"/);
  assert.match(f.target.innerHTML, /is-primary" data-np-help="invite"/);
  assert.match(f.target.innerHTML, /npFirstStepsGo\('register'\)">Lire le règlement HRP/);
  assert.equal((f.target.innerHTML.match(/Lire le règlement HRP/g) || []).length, 1);
  assert.match(f.target.innerHTML, /npFirstStepsGo\('login'\)">J’ai déjà un compte/);
  assert.match(f.target.innerHTML, /np-guide-link.*?Retour à l’accueil/);
  assert.equal((f.target.innerHTML.match(/<article>/g) || []).length, 2);
  f.calls.length = 0;
  for (const action of ['register', 'rules', 'character', 'account', 'events']) f.context.npFirstStepsGo(action);
  assert.deepEqual(f.calls.filter(call => call[0] === 'screen'), [['screen', 's-hrp'], ['screen', 's-hrp']]);
  assert.equal(f.calls.some(call => call[0] === 'tab' || call[0] === 'own-profile'), false);
});

test('An unlinked account is guided to the administrator without pretending reading or setup is completed', () => {
  const f = fixture();
  f.context.CU = { role: 'joueur', pid: null, pseudo: 'Nouveau' };
  f.context.account = { id: 'new', pid: null, pseudo: 'Nouveau' };
  const before = JSON.stringify(f.context.CU);
  const html = f.render();
  assert.match(html, /data-onboarding-state="pending"/);
  assert.match(html, /Le staff valide ta fiche, puis un administrateur la relie/);
  assert.match(html, /Pseudo à transmettre : <strong dir="auto">Nouveau<\/strong>/);
  assert.match(html, /Exemple de ticket.*Mon pseudo sur le Compagnon est Nouveau/);
  assert.match(html, /Garde ton mot de passe secret/);
  assert.doesNotMatch(html, /Ouvrir ma fiche|m’inscrire/);
  assert.doesNotMatch(html, /type="checkbox"|progressbar|étapes? terminée|règlement (?:lu|validé)/i);
  assert.equal(JSON.stringify(f.context.CU), before);
});

test('Invitation, ticket, compte, validation et suivi du jeu restent distincts', () => {
  const f = fixture();
  const guest = f.render();
  assert.match(guest, /traite chaque demande manuellement/);
  assert.match(guest, /#modèle-fiche.*ticket privé.*pseudo et un mot de passe.*Discord ou Google sont facultatives/);
  assert.match(guest, /staff valide.*administrateur.*administrateur relie aussi le compte Discord.*maître du jeu/);
  assert.match(guest, /salons RP suivis.*sans commande.*\/mj.*IA.*href="\/confidentialite\/".*<blockquote>/);
  assert.doesNotMatch(guest, /discord\.(gg|com)|https?:|@everyone/);
  assert.equal((guest.match(/is-primary/g) || []).length, 1);
  f.context.CU = { role:'joueur', name:'PRIVE_nom', id:'PRIVE_compte', discordId:'PRIVE_discord' };
  f.context.account = { pid:null, pass:'PRIVE_pass', token:'PRIVE_token' };
  assert.doesNotMatch(f.render(), /PRIVE_|np-steps-account/);
  f.context.account.pid = 'PRIVE_fiche';
  f.context.characters.push({ id:'PRIVE_fiche', name:'Aube', discordId:'PRIVE_discord' });
  const linked = f.render();
  assert.match(linked, /confirmer la liaison Discord.*Ouvrir ma fiche.*Avant d’écrire.*<blockquote>.*np-steps-route/);
  assert.doesNotMatch(linked, /PRIVE_|Discord (?:lié|relié|connecté)|Exemple de ticket/);
  for (const discordLinked of [false, true]) {
    f.context.account.discordLinked = discordLinked;
    assert.equal(f.render(), linked, 'La fiche ne renseigne pas sur la liaison du MJ');
  }
  f.context.npFirstStepsGo('character');
  assert.deepEqual(f.calls.at(-1), ['own-profile']);
});

test('Current account linking wins over a stale session and every render reflects the new state', () => {
  const f = fixture();
  f.context.CU = { role: 'joueur', pid: null, pending: true };
  f.context.account = { pid: null };
  assert.match(f.render(), /data-onboarding-state="pending"/);
  f.context.account.pid = 'linked';
  assert.match(f.render(), /data-onboarding-state="unavailable"/);
  assert.doesNotMatch(f.target.innerHTML, /data-onboarding-state="pending"/);
  f.context.characters.push({ id: 'linked', name: 'Aurore' });
  assert.match(f.render(), /data-onboarding-state="linked"/);
  assert.match(f.target.innerHTML, /Aurore, ta fiche est prête/);
  f.context.account.pid = null;
  f.context.CU.pid = 'linked';
  assert.match(f.render(), /data-onboarding-state="pending"/, 'The authoritative unlinked account must beat the stale CU.pid');
});

test('Staff viewing another character do not inherit that player’s onboarding state', () => {
  const f = fixture();
  f.context.characters.push({ id: 'other', name: 'Secret personnage' });
  for (const role of ['admin', 'mj', 'designer']) {
    f.context.CU = { role, pid: 'other', pending: true };
    assert.match(f.render(), /data-onboarding-state="staff"/);
    assert.doesNotMatch(f.target.innerHTML, /Secret personnage|data-onboarding-state="pending"/);
    assert.equal(f.context.renderFirstStepsHome(), '');
  }
});

test('Account names and character names are escaped in the guide and the dashboard invitation', () => {
  const f = fixture();
  f.context.CU = { role: 'joueur', pid: null, pseudo: '<img src=x onerror=alert(1)>' };
  assert.match(f.render(), /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(f.context.renderFirstStepsHome(), /<img/);
  f.context.CU.pid = 'test';
  f.context.characters.push({ id: 'test', name: '<script>alert(1)</script>' });
  assert.match(f.render(), /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(f.target.innerHTML, /<script>/);
});

test('A guide already rendered before logout cannot navigate into private account or character views', () => {
  const f = fixture();
  f.context.CU = { role: 'joueur', pid: 'alice' };
  f.context.characters.push({ id: 'alice', name: 'Alice' });
  f.render();
  f.context.CU = null;
  f.context.npFirstStepsGo('character');
  f.context.npFirstStepsGo('account');
  assert.equal(f.calls.some(call => call[0] === 'own-profile' || call[0] === 'settings'), false);
  assert.match(f.render(), /data-onboarding-state="guest"/);
  assert.doesNotMatch(f.target.innerHTML, /Alice/);
});

test('Unknown actions are ignored and ordinary guide navigation delegates to the existing tab lifecycle', () => {
  const f = fixture();
  f.context.CU = { role: 'joueur' };
  f.context.npFirstStepsGo('constructor');
  f.context.npFirstStepsGo('database');
  assert.equal(f.calls.some(call => call[0] === 'tab'), false);
  f.context.openFirstSteps();
  assert.ok(f.calls.some(call => call[0] === 'tab' && call[1] === 'premiers-pas'));
  f.context.npFirstStepsGo('events');
  assert.ok(f.calls.some(call => call[0] === 'tab' && call[1] === 'evenements'));
  assert.equal(f.context.renderFirstSteps('missing'), false);
});
