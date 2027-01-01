'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {test} = require('node:test');
const skins = require('../assets/js/character-skins');
const {native} = require('../assets/js/serments');

const armor = {helmet:'Heaume de givre', chest:'Plastron', legs:'Bottes'};

test('Chaque illustration de sac ou de tenue renvoie à un WebP local du catalogue', () => {
  const browser={window:{},document:{addEventListener(){}}};
  for (const name of ['mannequin-weapons','mannequin','inventory-art']) {
    vm.runInNewContext(fs.readFileSync(require.resolve('../assets/js/'+name),'utf8'),browser);
  }
  const art=browser.window.NPInventoryArt;
  const check=(html,file)=>{
    assert.ok(html.includes('href="./assets/images/inventaire/'+file+'.webp"'),file);
    const bytes=fs.readFileSync(require.resolve('../assets/images/inventaire/'+file+'.webp'));
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
  };
  for (const name of 'bag potion mana herb food scroll key crystal gem gem-white gem-crimson gem-violet bandage coins lantern journal'.split(' ')) {
    check(art.svg(name),'sac/'+name);
  }
  for (const kind of 'sword rapier lightblade claymore axe shield dagger spear bow gauntlet staff chain orb hammer crossbow focus'.split(' ')) {
    const weapon=skins.illustration({kind},'Objet','weapon');
    check(art.gear('weapon',weapon),'armes/'+kind);
  }
  for (const slot of ['helmet','chest','legs']) for (const kind of ['cloth','plate','leather']) {
    const piece=skins.illustration({material:kind},'Objet',slot);
    check(art.gear(slot,piece),slot+'-'+kind);
  }
  for (const bad of ['../../autre','__proto__','constructor','" onload="x']) {
    assert.equal(art.gear('weapon',{kind:bad}),'');
    assert.equal(art.gear(bad,{kind:'plate'}),'');
    assert.equal(art.svg(bad),art.svg('bag'));
    assert.equal(art.gear('weapon',{kind:'sword',tone:bad}),art.gear('weapon',{kind:'sword'}));
  }
});

test('Tous les Serments partagent les mêmes trois mannequins sans équipement intégré', () => {
  for (const [sexe,variant] of [['féminin','f'],['masculin','m'],['neutre','n']]) {
    const expected={variant,key:'base-'+variant};
    for (const [classe,def] of Object.entries(native)) {
      const player={classe,sexe,equipment:{weapon:null}};
      assert.deepEqual(skins.outfit(player,def.arme),{skin:expected,helmet:null,chest:null,legs:null,weapon:null});
      assert.deepEqual(skins.pick({...player,equipment:armor}),expected);
    }
    const file=fs.readFileSync(require.resolve('../assets/images/silhouettes/'+expected.key+'.webp'));
    assert.equal(file.toString('ascii',8,12),'WEBP');
  }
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
  assert.equal(skins.pick(privateFields).key,'base-n');
});

test('Un changement de rôle ne modifie pas le mannequin sans équipement', () => {
  const neutral = skins.outfit({sexe:'neutre'});
  for(const classe of ['Croisée','Élémentaliste','Bretteuse','FLECHEUR','Inconnu']) {
    assert.deepEqual(skins.outfit({classe}),neutral);
  }
});

test('Chaque pièce est indépendante. L’armure complète conserve le Serment et la variante', () => {
  const player = {classe:'Arcaniste',sexe:'feminin',equipment:{...armor},inventory:Object.values(armor)};
  const full = skins.outfit(player);
  assert.equal(full.skin.key,'base-f');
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
  assert.equal(skins.pick(p).key,'base-n');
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

test('Une classe personnalisée garde sa base quand son arme ou son équipement change', () => {
  const p={classe:'Autre',sexe:'masculin'};
  for (const {arme} of Object.values(native)) {
    assert.deepEqual(skins.outfit({...p,arme,equipment:armor}).skin,skins.pick(p));
  }
  const inventory=[{name:'Orbe',qty:1},{name:'Casque',qty:2}];
  assert.deepEqual(skins.outfit({...p,inventory}),skins.outfit(p));
});

test('Une fiche vide ou malformée donne une clé stable et sûre', () => {
  for (const value of [null,undefined,{},false,{classe:'__proto__',arme:'Arcade',sexe:'../../m'}]) {
    assert.deepEqual(skins.pick(value),{variant:'n',key:'base-n'});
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
  result.skin.key='base-n';
  result.helmet.tone='gold';
  assert.equal(browser.NPCharacterSkins.pick({}).key,'base-n');
  assert.equal(browser.NPCharacterSkins.pick(player).key,'base-m');
  assert.equal(browser.NPCharacterSkins.outfit(player).helmet.tone,'frost');
});
