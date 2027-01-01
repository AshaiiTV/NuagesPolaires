'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {native,weaponDamage,levelRange,atLevel,abilitiesAtLevel,resolveBranch}=require('../assets/js/serments');

const {resourcesAtLevel}=require('../assets/js/progression');

test('Les maxima du Serment démarrent au niveau 1 et appliquent seulement les niveaux gagnés',()=>{
  for(const [name,def] of Object.entries(native)){
    for(const level of [1,2,3,6,10,20,21,50]){
      const profile=resourcesAtLevel(name,def,level);
      for(const [key,base] of [['pvN',30],['epN',50],['emN',20]]){
        assert.deepEqual(profile[key],{value:base+(level-1)*def[key],gain:def[key]});
      }
    }
  }
  assert.deepEqual(resourcesAtLevel('Duelliste',{pvN:9,emN:0},6),{
    pvN:{value:75,gain:9},epN:{value:80,gain:6},emN:{value:20,gain:0}
  });
});

// Valeurs de départ et d'arrivée de la version précédente, niveau déjà inclus.
// Un élément par portée, impact ou nombre d'actions, avant défense.
const references={
  elan:[[8,12],[28,32]], taille:[[7],[24]], feinte:[[18],[40]], pas:[[15],[34]],
  posture:[[30],[52]], fendre:[[20],[42]], sentence:[[20],[42]], spirale:[[10],[30]],
  hache:[[20],[48]], bash:[[7],[23]], rafale:[[3],[17]], dague:[[7],[27]],
  lance:[[6],[26]], tenue:[[6,12],[26,38]], salve:[[9],[25]],
  jugement:[[9,16,22],[29,38,48]], feu:[[10,7,9],[27,24,34]], foudre:[[8,6],[25,20]],
  tortue:[[6],[17]], crabe:[[7],[18]], chaine:[[6],[20]], domaine:[[16],[44]], rayon:[[22],[56]]
};
function damage(v){
  return v.shots || [v.damage,v.ranged,v.melee,v.fire,v.ice,v.comboDamage,v.thunder,v.water].filter(Number.isFinite);
}

test('Chaque variante offensive monte à tous les niveaux et conserve ses deux références',()=>{
  const seen=new Set();
  for(const definition of Object.values(native)){
    for(let n=1;n<45;n++){
      assert.equal(weaponDamage(definition,n),definition.dmg+n);
    }
    for(const branch of [definition.bA,definition.bB]){
      const [a,b]=levelRange(branch);
      assert.deepEqual([a,b],definition.hidden?[10,20]:[2,10]);
      assert.equal(atLevel(branch,a-1),null);
      let previous=[];
      for(let n=a;n<=45;n++){
        const current=atLevel(branch,n);
        assert.equal(current.niv,n);
        assert.equal(abilitiesAtLevel(branch,n).length,1);
        assert.doesNotMatch(current.desc,/NaN|undefined|[+]\s*Niv/i);
        const values=damage(current.values);
        if(['duel','soin','appel'].includes(current.id)){
          assert.deepEqual(values,[]);
          continue;
        }
        seen.add(current.id);
        const [start,end]=references[current.id];
        assert.equal(values.length,start.length);
        for(const [i,x] of values.entries()){
          const msg=current.id+' / '+n+' / '+i;
          assert.equal(x,Math.round((start[i]*(b-n)+end[i]*(n-a))/(b-a)),msg);
          if(n>a) assert.ok(x>previous[i],msg);
          assert.ok(current.desc.includes(String(x)),msg);
        }
        previous=values;
      }
    }
  }
  assert.deepEqual(seen,new Set(Object.keys(references)));
});

test('Le calcul arrondit par coup et conserve les coûts, les soins et les bornes des bonus',()=>{
  assert.deepEqual(Array.from({length:10},(_,i)=>atLevel(native.Duelliste.bA,i+2).values.ranged),
    [8,11,13,16,18,21,23,26,28,31]);
  const double=atLevel(native.Duelliste.bB,6);
  assert.equal(double.values.damage,16);
  assert.match(double.desc,/32 au total/);
  const triple=atLevel(native.Rôdeur.bA,4);
  assert.equal(triple.values.damage,7);
  assert.match(triple.desc,/21 au total/);
  assert.deepEqual(atLevel(native.Conjurateur.bB,6).values.heals,[24,35,50]);
  for(const level of [10,11,20,50,100]){
    const cost=atLevel(native.Evocateur.bB,level).values;
    assert.deepEqual([cost.emCost,cost.actCost],[4,3]);
  }
  assert.equal(atLevel(native["Lame d'Honneur"].bA,45).values.penaltyPct,90);
});

test('Les anciennes copies intactes des techniques sont actualisées sans écriture sur la fiche',()=>{
  const branch={
    "nom": "Branche B — Taille Double",
    "paliers": [
      {
        "niv": 2,
        "nom": "Taille Double",
        "cout": "5 EM — 1 action",
        "desc": "2 frappes consécutives traitées individuellement. L'adversaire doit dépenser une défense séparée pour chacune. 5+Niv par frappe (total : 10+Niv×2)."
      },
      {
        "niv": 5,
        "nom": "Taille Double",
        "cout": "5 EM — 1 action",
        "desc": "8+Niv par frappe (total : 16+Niv×2)."
      },
      {
        "niv": 7,
        "nom": "Taille Double",
        "cout": "5 EM — 1 action",
        "desc": "11+Niv par frappe (total : 22+Niv×2)."
      },
      {
        "niv": 10,
        "nom": "Taille Double",
        "cout": "5 EM — 1 action",
        "desc": "14+Niv par frappe (total : 28+Niv×2)."
      }
    ]
  };
  const before=JSON.stringify(branch);
  assert.equal(resolveBranch(branch).progression,'taille');
  assert.deepEqual(atLevel(branch,4),atLevel(native.Duelliste.bB,4));
  assert.equal(JSON.stringify(branch),before);
  branch.paliers[1].cout='9 EM';
  assert.equal(resolveBranch(branch),branch);
  assert.equal(atLevel(branch,6).cout,'9 EM');
  assert.equal(atLevel(branch,6).values,undefined);
});

test('Les techniques personnalisées gardent leurs accès, leur texte libre et leur coût',()=>{
  const branch={paliers:[
    {niv:10,nom:'Vent',desc:'À distance 18+Niv. Au contact 22+Niv.',cout:'6 EM'},
    {niv:2,nom:'Vent',desc:'À distance 6+Niv. Au contact 10+Niv.',cout:'6 EM'},
    {niv:5,nom:'Vent',desc:'À distance 10+Niv. Au contact 14+Niv.',cout:'6 EM'},
    {niv:4,nom:'Abri',desc:'Protège un allié pendant 2 tours.',values:{damage:10000},id:'rayon'}
  ]};
  assert.deepEqual(levelRange(branch),[2,10]);
  assert.equal(atLevel(branch,1),null);
  assert.equal(atLevel(branch,3).desc,'À distance 11. Au contact 15.');
  const result=abilitiesAtLevel(branch,6);
  assert.equal(result.length,2);
  assert.equal(result[0].desc,'À distance 18. Au contact 22.');
  assert.equal(result[1].desc,'Protège un allié pendant 2 tours.');
  assert.ok(result.every(v=>!v.values&&!v.id));
  assert.equal(atLevel(branch,11).desc,'À distance 31. Au contact 35.');
  assert.deepEqual(abilitiesAtLevel(null,5),[]);
});

test('Un réglage MJ ne modifie que les valeurs autorisées et doit conserver au moins un point par niveau',()=>{
  const {references,validReference}=require('../assets/js/serments');
  const br={...native.Duelliste.bA,linear:{ranged:[8,36],melee:[10,12],emCost:[1,20]}};
  assert.equal(validReference([8,15],8),false);
  assert.equal(validReference([8,16],8),true);
  assert.equal(validReference([8,16.5],8),false);
  assert.equal(validReference([8,null],8),false);
  assert.equal(references(br)[0].last,28);
  assert.deepEqual(atLevel(br,6).values,{ranged:22,melee:22,emCost:6});
  assert.equal(atLevel(native.Duelliste.bA,6).values.ranged,18);
  const shots={...native.Flécheur.bB,linear:{shots1:[18,42]}};
  assert.deepEqual(atLevel(shots,6).values.shots,[19,30,35]);
  assert.match(atLevel(shots,6).desc,/19, 30 ou 35/);
});
