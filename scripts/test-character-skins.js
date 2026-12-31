'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {test} = require('node:test');
const skins = require('../assets/js/character-skins');
const {native} = require('../assets/js/serments');

const families = {
  bastion: ['Croisé', 'Claymore', 'Sauvageon'],
  lame: ['Duelliste', 'Bretteur', "Lame d'Honneur"],
  piste: ['Rôdeur', 'Flécheur', 'Traqueur'],
  astre: ['Elementaliste', 'Evocateur', 'Conjurateur', 'Arcaniste']
};
const labels = {bastion:'Bastion du givre', lame:'Lame du couchant', piste:'Piste des brumes', astre:'Veille des astres'};
const armor = {helmet:'Heaume de givre', chest:'Plastron', legs:'Bottes'};

test('Les treize Serments natifs couvrent les douze silhouettes et priment sur une arme contradictoire', () => {
  assert.deepEqual(Object.values(families).flat().sort(), Object.keys(native).sort());
  const keys = new Set();
  for (const [family,classes] of Object.entries(families)) {
    for (const classe of classes) {
      for (const [sexe,variant] of [['féminin','f'],['masculin','m'],['neutre','n']]) {
        const result = skins.pick({classe,sexe,arme:family==='astre'?'Arc':'Orbe'});
        assert.deepEqual(result,{family,variant,key:family+'-'+variant,label:labels[family]});
        keys.add(result.key);
      }
    }
  }
  assert.equal(keys.size,12);
});

test('Seule une indication explicite du personnage détermine la variante', () => {
  for (const [field,input,expected] of [
    ['sexe','FÉMININ','f'],['sexe','  Masculin  ','m'],['sexe','féminine','f'],
    ['sex','female','f'],['gender','male','m'],['genre','Femme','f'],['genre','homme','m'],
    ['sexe','f','f'],['sexe','M','m'],['sexe','non-binaire','n'],['sexe','inconnu','n'],
    ['sexe','Femme du Nord','n'],['sexe',['m'],'n'],['sexe',{value:'f'},'n']
  ]) assert.equal(skins.variant({[field]:input}),expected);
  assert.equal(skins.variant({sexe:'neutre',gender:'female'}),'n');
  assert.equal(skins.variant({sexe:'  ',sex:'m'}),'m');
  assert.equal(skins.variant({sexe:'feminin',genre:'masculin'}),'f');
  const privateFields = new Proxy({classe:'Rôdeuse'}, {
    get(target,key) {
      if (['id','name','avatar','pronoms','account','inventory','journal','mjProfile','history'].includes(key))
        throw new Error('Donnée hors périmètre lue : '+key);
      return target[key];
    }
  });
  assert.equal(skins.pick(privateFields).key,'piste-n');
});

test('Les libellés historiques gardent leur famille malgré accents, casse et apostrophes', () => {
  assert.equal(skins.pick({class:'  ÉVOCATEUR  '}).family,'astre');
  assert.equal(skins.pick({classe:'Élémentaliste'}).family,'astre');
  assert.equal(skins.pick({classe:'Croisée'}).key,'bastion-n');
  assert.equal(skins.pick({classe:'Lame d’Honneur',arme:'Arc'}).family,'lame');
  assert.equal(skins.pick({classe:'FLECHEUR'}).family,'piste');
  assert.equal(skins.pick({classe:'Sauvageonne'}).family,'bastion');
});

test('La protection complète portée change la famille sans changer la variante et le retrait est réversible', () => {
  const player = {classe:'Arcaniste',sexe:'feminin',equipment:{...armor},inventory:Object.values(armor)};
  assert.equal(skins.pick(player).key,'bastion-f');
  player.equipment.legs=null;
  assert.equal(skins.pick(player).key,'astre-f');
  player.equipment.legs={name:'Bottes',durability:0};
  assert.equal(skins.pick(player).key,'astre-f');
  player.equipment.legs=armor.helmet;
  assert.equal(skins.pick(player).key,'astre-f');
  player.equipment.legs={nom:'Bottes',durability:1};
  assert.equal(skins.pick(player).key,'bastion-f');
});

test('Une classe personnalisée utilise l’arme liée, puis les pièces actives, sans examiner le sac', () => {
  for (const [expected,classes] of Object.entries(families)) {
    for (const classe of classes) {
      assert.equal(skins.pick({classe:'Personnalisé',arme:native[classe].arme}).family,expected,classe);
    }
  }
  const player = {classe:'Autre',equipment:{helmet:armor.helmet},arme:{name:'Arbalète'}};
  assert.equal(skins.pick(player).family,'piste');
  player.arme={nom:'Épée claire'};
  assert.equal(skins.pick(player).family,'lame');
  player.arme={nom:'Orbe',broken:true};
  assert.equal(skins.pick(player).family,'bastion');
  assert.equal(skins.pick({equipment:{helmet:{name:'Capuche'}}}).family,'piste');
  assert.equal(skins.pick({equipment:{chest:'Robe des arcanes'}}).family,'astre');
  assert.equal(skins.pick({inventory:[{name:'Orbe',qty:1}]}).family,'lame');
});

test('Une fiche vide ou malformée donne une clé stable et sûre', () => {
  for (const value of [null,undefined,{},false,{classe:'__proto__',arme:'Arcade',sexe:'../../m'}]) {
    assert.deepEqual(skins.pick(value),{family:'lame',variant:'n',key:'lame-n',label:'Lame du couchant'});
  }
});

test('Le navigateur et Node donnent le même résultat sans mémoriser le personnage précédent', () => {
  const browser={};
  for(const name of ['combat-range','combat-effects','character-skins']){
    vm.runInNewContext(fs.readFileSync(require.resolve('../assets/js/'+name),'utf8'),browser);
  }
  const player=Object.freeze({classe:'Duelliste',sexe:'m',equipment:Object.freeze({...armor})});
  const result=browser.NPCharacterSkins.pick(player);
  assert.deepEqual({...result},skins.pick(player));
  result.family='astre';
  assert.equal(browser.NPCharacterSkins.pick({}).key,'lame-n');
  assert.equal(browser.NPCharacterSkins.pick(player).family,'bastion');
});
