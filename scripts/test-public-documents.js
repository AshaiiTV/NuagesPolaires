'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const documents = require('./public-documents')();
const rules = require('../assets/js/rules');
const root = path.join(__dirname, '..');

test('Les quatre documents sont autonomes, structurés et accessibles sans session', () => {
  assert.deepEqual(Object.keys(documents).sort(), ['confidentialite','cookies','mentions-legales','reglement']);
  for (const [slug, html] of Object.entries(documents)) {
    assert.match(html, /<html lang="fr">/);
    assert.equal(html.match(/<h1>/g).length, 1, slug);
    assert.equal(html.match(/<div[\s>]/g).length, html.match(/<\/div>/g).length, slug);
    assert.equal(html.match(/aria-current="page"/g).length, 1);
    assert.doesNotMatch(html, /<script\b|onclick=|javascript:|<form\b/i);
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(ids.length, new Set(ids).size);
    for (const [,url] of html.matchAll(/ (?:href|src)="([^"]+)"/g)) {
      if (/^(https:|tel:|mailto:)/.test(url) || url === '/') continue;
      if (url.startsWith('/assets/')) {
        assert.ok(fs.existsSync(path.join(root, url)), url);
        continue;
      }
      const [route, anchor] = url.split('#');
      const target = route ? documents[route.slice(1, -1)] : html;
      assert.ok(target, url);
      if (anchor) assert.ok(target.includes(' id="'+anchor+'"'), url);
    }
  }
});

test('Les notices couvrent la collecte RP, les tiers, les droits et les limites de la suppression', () => {
  assert.equal((rules('hrp-content').match(/<div class="rsec">/g)||[]).length, 8);
  assert.ok(rules('hrp-content').includes(rules.privacy()));
  assert.ok(rules('reglement').includes(rules.legal()));
  const legal = documents['mentions-legales'];
  assert.match(legal, /id="contact"/);
  assert.match(legal, /href="mailto:[^"]+@[^"]+"/);
  assert.match(legal, /non professionnel/);
  for (const token of ['Discord','Google','Netlify','Neon','OpenAI','/mj','HRP','HoriBot','CNIL',
    'portabilité','un mois','deux mois','intérêt légitime','effacement','restent conservés','hors de l’Espace économique européen']) {
    assert.ok(documents.confidentialite.includes(token), token);
  }
  for (const token of ['np_session','__Host-np_oauth','30 jours','dix minutes','stockage local','brouillons']) {
    assert.ok(documents.cookies.includes(token), token);
  }
});

test('Le portail ne déclenche pas de connexion à Google Fonts', () => {
  for (const file of ['index.html','netlify.toml']) {
    assert.doesNotMatch(fs.readFileSync(path.join(root,file),'utf8'), /fonts\.(?:googleapis|gstatic)\.com/);
  }
});
