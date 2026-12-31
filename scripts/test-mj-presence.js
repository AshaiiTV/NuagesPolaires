'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {isPresence}=require('../netlify/functions/_shared/mj-presence');
const {places,resolve,valid}=require('../assets/js/atlas-lieux');

test('Les épingles ont des clés stables, distinctes et un nom de salon non ambigu',()=>{
  assert.equal(places.length,15);
  assert.equal(new Set(places.map(p=>p.key)).size,places.length);
  for (const point of places) {
    assert.equal(resolve(point.name),point.key);
    assert.equal(resolve('⟡│RP • '+point.key),point.key);
    assert(valid(point.key));
  }
  for(const name of ['#HRP taverne','taverne-annonces','près de la caserne','forêt calme','',null,'constructor']) {
    assert.equal(resolve(name),null);
  }
});

const groups=[
  ['Les paroles, citations et messages hors-jeu ne déplacent pas le repère',false,[
    '« Je suis sur place. »','> J’entre dans la taverne.', '— J’arrive dans la salle.',
    '« Je franchis le seuil », dit-il.', '*Je murmure : « Je suis ici. »*','Je suis ici, dis-je.',
    '// Je m’installe sur le banc.', '[HRP] Je reviens à la taverne.', '((Je franchis le seuil))',
    '~~Je suis de retour~~','||J’entre dans la taverne||','Bob entre dans la salle.',
    'Mon frère arrive dans la salle.', '*Je me demande si je devrais entrer.*','Je raconte mon arrivée.',
    '*— Je suis de retour à la taverne !* grésille la radio.', 'Le message vocal se termine ainsi. « Je suis à la taverne. »',
    '« Je suis à la taverne. » répète la radio.', 'Je suis à la taverne, répète la voix enregistrée.',
    'Je suis à la taverne, dit la voix enregistrée.', 'Le billet porte ces mots : „Je suis en route. Je suis arrivé à la taverne.“',
    'J’arrive à la taverne, précise le message enregistré.'
  ]],
  ['Annonces, détours, conditionnels et feintes ne confirment pas une arrivée',false,[
    'Je pars à la taverne.', 'Je vais dans la taverne.', 'Je prends la route pour la taverne.',
    'Je prends le chemin du canyon.', 'Je prends un détour.', 'Je me dirige vers la taverne.',
    'Je m’arrête avant d’entrer.', 'Je me tiens prêt à entrer.', 'Je tente d’entrer.',
    'Je fais semblant d’entrer.', '*Je feins de revenir à la taverne.*','J’arrive… ou pas.',
    'J’arrive devant la taverne, du moins c’est ce que je laisse croire.', 'J’arrive dans cinq minutes.',
    'Je reviens tout à l’heure.', 'Je suis de retour dans une heure.', 'J’arrive pas à la taverne.',
    'Je ne suis pas revenu.', 'J’arriverai au matin.', 'Si tout va bien, j’entre dans la taverne.',
    'Je regarde la taverne depuis la forêt.', 'J’observe la caserne de loin.', 'Je suis ici par la pensée.',
    'J’arrive à imaginer cet endroit.', 'Je me pose une question.', 'Je suis arrivé à la conclusion que tu as raison.',
    'J’entre dans la caserne.', 'Je me trouve à la caserne.', 'Je suis à la taverne ?',
    '*Je m’installe à la taverne.* En fait non, c’était un leurre.',
    'Je reviens d’ici deux petites minutes.', 'J’arrive, garde-moi une place !', 'Je reviens d’ici peu.',
    'J’arrive d’une seconde à l’autre.', 'Je m’arrête à mi-chemin et rebrousse chemin.',
    'J’entre dans la taverne… Non, je rebrousse chemin avant le seuil.', 'J’arrive !', 'Je reviens.'
  ]],
  ['Un retour effectif est accepté aussitôt, y compris après un demi-tour',true,[
    'Je viens d’arriver dans la taverne.', 'Je suis à la taverne.', 'Je rentre dans la taverne.',
    '*Je m’installe sur un banc.*', 'Je respire sous les branches.', 'Alice entre dans la salle.',
    '*Me voilà de retour à la taverne.*', '*Je suis de nouveau sur place.*',
    '*Après un détour, je reviens à la taverne.*','*Je fais demi-tour. Je reviens à la taverne.*',
    'J’arrive sans bruit dans la salle.', 'J’arrive à la taverne. Je ne vois personne.',
    '*Je reviens à la taverne et murmure « qui est là ? ».*','*Franchit le seuil.*',
    'Je m’assieds au comptoir. « On ira à la caserne demain ! »', 'Je touche le bois du comptoir.',
    'Je fais demi-tour et je franchis le seuil de la taverne.',
    'Après avoir fait demi-tour, je suis de retour à la taverne.',
    'Je rebrousse chemin. Me voilà de retour à la taverne.', '« Enfin ! » Je franchis le seuil de la taverne.'
  ]]
];
for (const [title,expected,examples] of groups) test(title,()=>{
  const mismatches=examples.filter(t=>isPresence(t,'Alice','taverne')!==expected);
  assert.deepEqual(mismatches,[]);
});
test('Une phrase ne peut pas situer le personnage dans un autre salon',()=>{
  const text='*Je reviens sur la place centrale.*';
  assert.equal(isPresence(text,'Alice','place-centrale'),true);
  assert.equal(isPresence(text,'Alice','taverne'),false);
  assert.equal(isPresence('Alice entre dans la salle.','Bob','taverne'),false);
});
