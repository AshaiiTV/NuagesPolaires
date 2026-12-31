'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { render } = require('../assets/annonces/format');

// Dom minimal. Aucune API de navigation ni d'interprétation de HTML.
class Element {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.ownerDocument = { createElement: name => new Element(name) };
  }
  get firstChild() { return this.children[0]; }
  replaceChildren() { this.children = []; }
  appendChild(child) {
    if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child), 1);
    this.children.push(child);
    child.parent = this;
  }
  set innerHTML(_) { assert.fail('Le rendu doit rester textuel'); }
  get content() { return this.textContent ?? this.children.map(child => child.content).join(''); }
  get nodes() { return [this, ...this.children.flatMap(child => child.nodes)]; }
}
function preview(value) {
  const el = new Element('div');
  render(el, value);
  return el;
}

test('Aperçu NP · Annonces — mise en forme, imbrication et code littéral', () => {
  const el = preview('**En *route*** __vers__ ~~le sud~~ `**Nord**`');
  assert.equal(el.content, 'En route vers le sud **Nord**');
  assert.deepEqual(el.nodes.filter(n => n.tag !== 'span').map(n => n.tag),
    ['div', 'strong', 'em', 'u', 's', 'code']);
  assert.equal(el.children[0].children[1].content, 'route');
});

test('Aperçu NP · Annonces — citation, paragraphes, échappements et remplacement', () => {
  const el = preview('> **Salut**\r\n\n\\*étoile\\* \\_mot\\_');
  assert.equal(el.children[0].className, 'hori-quote');
  assert.equal(el.children[0].children[0].tag, 'strong');
  assert.deepEqual(el.children.map(n => n.tag), ['span', 'br', 'br', 'span']);
  assert.equal(el.children[3].content, '*étoile* _mot_');
  render(el, 'Une **phrase *à terminer');
  assert.equal(el.content, 'Une **phrase *à terminer');
  assert.ok(el.children.every(n => n.tag === 'span'));
  render(el, null);
  assert.equal(el.children.length, 0);
});

test('Aperçu NP · Annonces — les liens sont visuels et le HTML reste du texte', () => {
  const unsafe = '<img src=x onerror=alert(1)> [clic](javascript:alert(1))';
  const el = preview('[Guide](https://example.org/a) ' + unsafe);
  assert.equal(el.content, 'Guide ' + unsafe);
  assert.equal(el.firstChild.className, 'hori-link');
  for (const n of el.nodes.slice(1)) {
    assert.equal(n.tag, 'span');
    for (const key of ['href', 'src', 'onclick', 'target']) assert.equal(n[key], undefined);
  }
});

test('Aperçu NP · Annonces — borne UTF-16 et séquences mal formées', () => {
  assert.equal(preview('a'.repeat(4095) + '🧊x').content.length, 4095);
  assert.equal(preview('['.repeat(50000)).content.length, 4096);
  assert.equal(preview('**a '.repeat(1024)).content, '**a '.repeat(1024));
});
