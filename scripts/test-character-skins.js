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

test('Chaque pièce est indépendante. L’armure complète conserve le Serment et la variante', () => {
  const player = {classe:'Arcaniste',sexe:'feminin',equipment:{...armor},inventory:Object.values(armor)};
  const full = skins.outfit(player);
  assert.equal(full.skin.key,'astre-f');
  assert.deepEqual(full.helmet,{name:'Heaume de givre',kind:'plate',tone:'frost'});
  assert.deepEqual(full.chest,{name:'Plastron',kind:'plate',tone:'steel'});
  assert.deepEqual(full.legs,{name:'Bottes',kind:'leather',tone:'leather'});
  assert.equal(full.weapon,null);
  player.equipment.legs=null;
  assert.deepEqual(skins.outfit(player),{...full,legs:null});
  player.equipment.legs={name:'Bottes',durability:0};
  assert.deepEqual(skins.outfit(player),{...full,legs:null});
  player.equipment.legs=armor.helmet;
  assert.deepEqual(skins.outfit(player),{...full,legs:null});
  player.equipment.legs={nom:'Bottes',durability:1};
  assert.deepEqual(skins.outfit(player),full);
  player.equipment.helmet='Capuche de soie rouge';
  assert.deepEqual(skins.outfit(player),{...full,helmet:{name:player.equipment.helmet,kind:'cloth',tone:'crimson'}});
});

test('Les métadonnées et noms importés donnent des formes et teintes prédéfinies', () => {
  const {helmet,chest,legs,weapon} = skins.outfit({equipment:{
    helmet:{nom:'Heaume d’or',matière:'cuir',couleur:'verte'},
    chest:{id:'plastron-01',material:'lin',color:'noir'},
    legs:{name:'Bottes',kind:'plate',tone:'ivory'},
    weapon:{name:'Charme',kind:'staff',tone:'arcane'}
  }});
  assert.deepEqual(helmet,{name:'Heaume d’or',kind:'leather',tone:'pine'});
  assert.deepEqual(chest,{name:'plastron-01',kind:'cloth',tone:'shadow'});
  assert.deepEqual(legs,{name:'Bottes',kind:'plate',tone:'ivory'});
  assert.deepEqual(weapon,{name:'Charme',kind:'staff',tone:'arcane'});
  for (const [name,kind,tone] of [
    ['Heaume d’or','plate','gold'], ['Cuirasse en cuir vert','leather','pine'],
    ['Jambières de bronze','plate','bronze'], ['Robe des arcanes','cloth','arcane'],
    ['Bottes de fer','plate','steel'], ['Tunique des neiges','cloth','ivory']
  ]) {
    assert.deepEqual(skins.outfit({equipment:{chest:name}}).chest,{name,kind,tone});
  }
  const odd = {name:'Inconnu',kind:'</svg>',tone:'url(#abc)'};
  const fallback = skins.outfit({equipment:{helmet:odd,weapon:odd}});
  assert.deepEqual(fallback.helmet,{name:'Inconnu',kind:'plate',tone:'steel'});
  assert.deepEqual(fallback.weapon,{name:'Inconnu',kind:'focus',tone:'arcane'});
});

test('Les treize armes de Serment ont une forme distincte, y compris en repli', () => {
  const kinds = {
    'Duelliste':'sword','Bretteur':'rapier',"Lame d'Honneur":'lightblade','Claymore':'claymore',
    'Sauvageon':'axe','Croisé':'shield','Rôdeur':'dagger','Traqueur':'spear','Flécheur':'bow',
    'Elementaliste':'gauntlet','Evocateur':'staff','Conjurateur':'chain','Arcaniste':'orb'
  };
  for (const [classe,def] of Object.entries(native)) {
    const result = skins.outfit({classe},def.arme);
    assert.equal(result.weapon.kind,kinds[classe],classe);
    assert.equal(result.weapon.name,def.arme);
    assert.deepEqual(skins.outfit({classe,arme:def.arme}),result);
  }
  assert.equal(skins.outfit({arme:'Marteau du nord'}).weapon.kind,'hammer');
  assert.equal(skins.outfit({arme:'Arbalète du nord'}).weapon.kind,'crossbow');
});

test('La vraie arme portée prime et une arme explicitement retirée ou cassée reste invisible', () => {
  const p = {arme:'Arc',equipment:{weapon:{nom:'Orbe de feu'}}};
  assert.deepEqual(skins.outfit(p,'Épée').weapon,{name:'Orbe de feu',kind:'orb',tone:'crimson'});
  assert.equal(skins.pick(p,'Épée').family,'astre');
  delete p.equipment.weapon;
  assert.equal(skins.outfit(p,'Épée').weapon.kind,'bow');
  p.arme='  ';
  assert.equal(skins.outfit(p,'Épée').weapon.kind,'sword');
  for (const item of [null,'','Aucune','Sans arme','—',{name:'Arc',broken:true},{name:'Arc',active:false},
    {name:'Arc',enabled:false},{name:'Arc',disabled:true},{name:'Arc',equipped:false},{name:'Arc',durability:'0'}]) {
    const result = skins.outfit({arme:'Arc',equipment:{weapon:item,chest:item}},'Épée');
    assert.equal(result.weapon,null);
    assert.equal(result.chest,null);
    if (item) assert.equal(skins.outfit({arme:item},'Épée').weapon,null);
  }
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
  const result=browser.NPCharacterSkins.outfit(player,'Épée');
  assert.deepEqual(structuredClone(result),skins.outfit(player,'Épée'));
  result.skin.family='astre';
  result.helmet.tone='gold';
  assert.equal(browser.NPCharacterSkins.pick({}).key,'lame-n');
  assert.equal(browser.NPCharacterSkins.pick(player).family,'lame');
  assert.equal(browser.NPCharacterSkins.outfit(player).helmet.tone,'frost');
});
