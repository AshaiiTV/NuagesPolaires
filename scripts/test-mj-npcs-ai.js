'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { generateDraft, rewriteDraft, previewWorld } = require('../netlify/functions/_shared/mj-ai');
const { majorNpc } = require('../netlify/functions/_shared/mj-npcs-ai');

const meren = {
  id:'prive-npc', name:'Mérén', role:'Marchand', voice:'Parle par questions.', traits:'Prudent.',
  appearance:'Un gant troué.', goal:'Retrouver sa caravane.', hint:'Il tourne sa bague.',
  life:'alive', locked:false, secret:'prive-secret', portrait:'prive-portrait',
  relations:[
    {targetId:'prive-iris', name:'prive-pseudo', stance:'Reconnaissant', reason:'Iris lui a donné une corde.'},
    {targetId:'prive-autre', stance:'prive-relation', reason:'prive-autre-groupe'},
    {targetId:'prive-jo', stance:'Allié', reason:'Jo tient boutique avec lui.'},
    {targetId:'prive-iris', stance:'prive-secret-relation', shared:false}
  ],
  memories:[
    {kind:'observed',text:'Iris a déposé sa cape.'},
    {kind:'reported',text:'Iris lui a parlé du feu.'},
    {kind:'belief',text:'Il croit Iris en danger.'},
    {kind:'lie',text:'Il a menti sur le prix du blé.'},
    {kind:'promise',text:'Il doit une corde à Iris.'},
    {kind:'observed',shared:false,text:'prive-secret'}
  ]
};
const iris = {id:'prive-iris',name:'Iris',privateNotes:'prive-dossier'};
const world = {
  name:'Taverne', placeKey:'taverne', npcs:[
    meren, {id:'prive-jo',name:'Jo',life:'wounded',locked:true},
    {id:'prive-dead',name:'prive-mort',life:'dead'},
    {id:'prive-missing',name:'prive-absent',life:'missing'}
  ], npcPlayers:[iris]
};
const id='820000000000000201',authorId='820000000000000205';
const quote='Je tends la corde à Mérén.';
const observation={ref:'S1',pnj:'N1',nom:'',cible:'P1',type:'memory',fait:'Iris tend la corde à Mérén.',
  citation:quote,valeur:'',important:false};
const analysis={decision:'intervenir',appuis:[{ref:'S1',fait:quote}],observations:[],conflits:[]};
const draft={texte:'Mérén prend la corde que lui tend Iris.'};
const scene={world,automatic:true,scoped:true,players:[iris],bindings:[{playerId:iris.id,discordId:authorId}],
  messages:[{id,authorId,author:'prive-pseudo',content:quote+' ((prive-hrp))'}]};
const change=(type,citation,overrides={})=>({...observation,ref:undefined,cible:'aucun',type,citation,fait:citation,...overrides});
function mock(...answers) {
  const calls=[];
  return {calls,env:{NP_MJ_OPENAI_API_KEY:'fake'},fetchImpl:async(_url,params)=>{
    const req=JSON.parse(params.body);
    calls.push({...req,input:JSON.parse(req.input)});
    const answer=answers.shift();
    return {ok:true,json:async()=>({status:'completed',output:[
      {type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify(answer)}]}
    ]})};
  }};
}
async function preview(items, text=items.map(i=>i.citation).join(' '),place=world) {
  const fake=mock({consequences:[],changements_pnj:items});
  return (await previewWorld({text,world:place},fake)).npcItems;
}

test('même identité et même voix pour analyse, narration et variante, liens limités aux personnages présents',async()=>{
  const fake=mock({...analysis,changements_pnj:[observation],alertes_pnj:[
    {ref:'S1',pnj:'N1',type:'knowledge',raison:'prive-invente'},
    {ref:'S2',pnj:'N2',type:'presence'},
    {ref:'S1',pnj:'N1',type:'prive-invente'}
  ]},draft,draft);
  const expanded={...world,npcPlayers:[iris,{id:'prive-autre',name:'prive-intrus'}]};
  const result=await generateDraft({...scene,world:expanded},fake);
  await rewriteDraft({...result,world:expanded,direction:'En une réplique.'},fake);
  assert.deepEqual(result.npcObservations,[{name:meren.name,npcId:meren.id,kind:'memory',text:observation.fait,
    quote,sourceId:id,playerId:iris.id,important:false}]);
  assert.deepEqual(result.npcWarnings,['Mérén · Vérifie ce que ce PNJ a pu apprendre.']);
  assert.deepEqual(fake.calls.map(c=>c.text.format.name),['analyse_mj','brouillon_mj','brouillon_mj']);
  const pnj=fake.calls[0].input.pnj;
  assert.deepEqual(pnj.joueurs,[{ref:'P1',nom:'Iris'}]);
  assert.equal(pnj.personnages.length,2);
  const [a,b]=pnj.personnages;
  assert.equal(a.voix,meren.voice);
  assert.equal(a.indice,meren.hint);
  assert.equal(a.but,meren.goal);
  assert.equal(b.etat,'blessé');
  assert.equal(b.verrouille,true);
  assert.deepEqual(a.liens.map(l=>l.cible),['P1','N2']);
  assert.deepEqual(a.souvenirs.map(m=>m.nature),['observation','récit reçu','croyance','mensonge','promesse']);
  const properties=fake.calls[0].text.format.schema.properties.changements_pnj.items.properties;
  assert.deepEqual(properties.ref.enum,['S1']);
  assert.deepEqual(properties.pnj.enum,['N1','N2','nouveau']);
  assert.deepEqual(properties.cible.enum,['P1','aucun']);
  for (const call of fake.calls){
    assert.equal(call.store,false);
    assert.deepEqual(call.input.pnj,pnj);
    assert.match(call.instructions,/témoins/);
    assert.doesNotMatch(JSON.stringify(call),/prive-|820000000000000|Vérifie ce que/);
  }
});

test('la veille relève un souvenir sur RP sans narration, sauf hors jeu ou groupe ambigu',async()=>{
  for (const decision of ['laisser_jouer','hors_jeu','groupes_distincts']) {
    const fake=mock({decision,changements_pnj:[observation,observation,{...observation,ref:'S2'}],
      alertes_pnj:[{pnj:'N1',ref:'S1',type:'presence'}]});
    await assert.rejects(generateDraft(scene,fake),e=>{
      assert.equal(e.waiting,true);
      assert.equal(e.npcObservations.length,decision==='laisser_jouer'?1:0);
      assert.equal(e.npcWarnings.length,decision==='laisser_jouer'?1:0);
      return true;
    });
    assert.equal(fake.calls.length,1);
  }
});

test('aucune proposition fondée sur une référence inventée, un aparté, une rumeur ou une intention',async()=>{
  for(const sentence of ['Je tente de donner une corde à Mérén.', 'Je vais tendre la corde à Mérén.',
    'Je pense à la corde de Mérén.', 'Si je donne la corde à Mérén.', 'On raconte que Mérén tient la corde.',
    '« Je donne une corde à Mérén. »', 'Mérén prend-il la corde ?', 'Mérén ne reçoit pas la corde.',
    'La corde est dans ma main.', 'Je tends la corde à Mérén. ((prive))']) {
    const proposal={...observation,citation:sentence};
    const result=await generateDraft({...scene,messages:[{...scene.messages[0],content:sentence}]},
      mock({...analysis,changements_pnj:[proposal]},draft));
    assert.deepEqual(result.npcObservations,[],sentence);
  }
  const rejected=[{...observation,pnj:'N3'},{...observation,cible:'P2'},{...observation,ref:'S2'}];
  const result=await generateDraft(scene,mock({...analysis,changements_pnj:rejected},draft));
  assert.deepEqual(result.npcObservations,[]);
});

test('aperçu unique sur le texte final, sans anciens souvenirs, et escalade des engagements',async()=>{
  const commitment=change('promise','Mérén promet une corde à Iris.',{cible:'P1'});
  const relation=change('relation','Mérén remercie Iris pour la corde.',{cible:'P1',valeur:'Reconnaissant'});
  const lie=change('life','Mérén meurt devant sa caravane.',{valeur:'dead'});
  const lantern='La lanterne éclaire le quai.';
  const fake=mock({changements_pnj:[commitment,relation,lie],consequences:[
    {sujet:'Quai',fait:lantern,citation:lantern,important:false}
  ]});
  const text=[commitment.citation,relation.citation,lantern].join(' ');
  const p=await previewWorld({text,world,previous:lie.citation},fake);
  assert.equal(fake.calls.length,1);
  const req=fake.calls[0];
  assert.equal(req.text.format.name,'consequences_mj');
  assert.equal(req.input.passage,text);
  assert.doesNotMatch(JSON.stringify(req.input),/prive-|menti|sa caravane|boutique|bague/);
  assert.equal(p.items.length,1);
  assert.deepEqual(p.npcItems.map(i=>[i.kind,i.important,i.playerId]),[['promise',true,iris.id],['relation',false,iris.id]]);
  assert.equal(p.npcItems[1].value,relation.valeur);
  assert.equal(majorNpc({...p.npcItems[1],value:'Allié'}),true);
  assert.equal(majorNpc({...p.npcItems[1],value:'Confiance absolue'}),true);
  assert.equal(majorNpc({...p.npcItems[1],value:'Méfiant'}),false);
  assert.equal(majorNpc({kind:'memory',important:false,quote:commitment.citation}),true);
});

test('les déplacements, états, révélations et buts sont toujours majeurs et vérifiables',async()=>{
  const move=change('move','Mérén rejoint la caserne.',{valeur:'Caserne'});
  const life=change('life','Mérén est blessé au bras.',{valeur:'wounded'});
  const reveal=change('reveal','Mérén révèle son vrai nom à Iris.');
  const goal=change('goal','Mérén décide de chercher sa caravane.');
  const entries=await preview([move,life,reveal]);
  assert.deepEqual(entries.map(c=>[c.kind,c.value,c.important]),[['move','caserne',true],['life','wounded',true],['reveal',undefined,true]]);
  assert.equal((await preview([goal]))[0].important,true);
  assert.deepEqual(await preview([{...move,valeur:'Taverne'},{...life,valeur:'dead'},{...move,valeur:'???'}]),[]);
});

test('ni verrou, ni identité, ni lien de joueur ne peuvent être contournés par le modèle',async()=>{
  const item=change('relation','Mérén remercie Iris.',{cible:'P1',valeur:'Reconnaissant'});
  const locked=change('life','Jo meurt dans la nuit.',{pnj:'N2',valeur:'dead'});
  assert.deepEqual(await preview([locked,{...item,cible:'aucun'},{...item,cible:'P2'}]),[]);
  const namesakes={...world,npcPlayers:[iris,{...iris,id:'autre-id'}]};
  assert.deepEqual(await preview([item],item.citation,namesakes),[]);
  assert.deepEqual(await preview([{...item,nom:'Jo'},{...item,fait:'Mérén brûle le pont.'},{...item,valeur:'<@820000000000000205>'}]),[]);
});

test('un nouveau PNJ doit être nommé et engagé, même dans un lieu sans dossier',async()=>{
  const empty={...world,npcs:[]};
  const item=change('create','Aline, la couturière, promet de réparer la veste.',{nom:'Aline',pnj:'nouveau',valeur:'Couturière'});
  const passerby=change('create','Arthur salue les clients.',{nom:'Arthur',pnj:'nouveau',valeur:'Client'});
  const player=change('create','Iris promet de réparer la veste.',{nom:'Iris',pnj:'nouveau',valeur:'Couturière'});
  const result=await preview([item,passerby,player],undefined,empty);
  assert.deepEqual(result,[{kind:'create',name:'Aline',value:'Couturière',text:item.fait,quote:item.citation,important:true}]);
  const duplicate=change('create','Mérén promet une lampe.',{nom:'Mérén',pnj:'nouveau',valeur:'Marchand'});
  assert.deepEqual(await preview([duplicate]),[]);
});

test('aucun secret ou souvenir réservé dans la narration, aucune référence technique dans le texte',async()=>{
  const memories=[{kind:'observed',text:'prive-souvenir',shared:false},{kind:'secret',text:'prive-secret'},
    {kind:'belief',private:true,text:'prive-note'},{kind:'lie',visibility:'restricted',text:'prive-exclu'}];
  const fake=mock(analysis,{texte:'N1 regarde P1.'});
  await assert.rejects(generateDraft({...scene,world:{...world,npcs:[{...meren,memories}]}},fake),/incomplète/);
  assert.doesNotMatch(JSON.stringify(fake.calls.map(c=>c.input)),/prive-/);
  assert.deepEqual(fake.calls[1].input.pnj.personnages[0].souvenirs,[]);
});

test('échec explicite si le tableau de propositions est malformé ou trop long',async()=>{
  for (const changements_pnj of [null,{},'incorrect',Array(4).fill(observation)]) {
    await assert.rejects(previewWorld({world,text:quote},mock({consequences:[],changements_pnj})),/indisponible/);
  }
  assert.deepEqual(await previewWorld({world,text:'[HRP] hors jeu'},mock()),{items:[],npcItems:[]});
});

test('discours direct attribué au PNJ, promesse personnelle et prudence sur les propos rapportés',async()=>{
  const promise=change('promise','— Je te promets une corde, Iris, murmure Mérén.',{fait:'Mérén promet une corde à Iris.'});
  const wrong=change('promise','— Je te promets une corde, Mérén, murmure Iris.');
  const reported=change('memory','Je dis à Mérén que les ruines brûlent.');
  const result=await preview([promise,wrong,reported]);
  assert.equal(result.length,1);
  assert.equal(result[0].playerId,iris.id);
  assert.equal(result[0].important,true);
  const fake=mock({...analysis,changements_pnj:[{...promise,ref:'S1'}]},draft);
  const fromRp=await generateDraft({...scene,messages:[{...scene.messages[0],content:promise.citation}]},fake);
  assert.deepEqual(fromRp.npcObservations,[]);
});

test('un témoin ne subit ni le déplacement ni la blessure ni la mort d’un autre',async()=>{
  const rejected=[
    change('life','Iris meurt devant Mérén.',{valeur:'dead'}),
    change('life','Mérén blesse Iris au bras.',{valeur:'wounded'}),
    change('move','Iris rejoint la caserne sans Mérén.',{valeur:'caserne'})
  ];
  assert.deepEqual(await preview(rejected),[]);
});

test('une cause privée et un souvenir lié ne quittent pas le tête-à-tête concerné',async()=>{
  const actor={...meren,memories:[
    {kind:'promise',text:'Une faveur à Iris.',playerId:iris.id},
    {kind:'promise',text:'prive-autre',playerId:'autre-id'},
    {kind:'observed',text:'prive-secret',shared:false}
  ]};
  for (const solo of [true,false]){
    const npcs=solo?[actor]:[actor,world.npcs[1]];
    const fake=mock(analysis,draft);
    await generateDraft({...scene,world:{...world,npcs}},fake);
    const [merchant]=fake.calls[1].input.pnj.personnages;
    assert.equal(merchant.souvenirs.length,solo?1:0);
    assert.equal(merchant.liens[0].cause,solo?meren.relations[0].reason:'');
    assert.doesNotMatch(JSON.stringify(merchant),/prive-/);
  }
});

test('le contexte PNJ reste borné et complet même pour un grand groupe',async()=>{
  const full='a'.repeat(320);
  const npcs=Array.from({length:10},(_,i)=>({...meren,id:'prive-'+i,name:'Compagnon '+i,voice:full,traits:full,
    goal:full,hint:full,appearance:full,memories:Array(12).fill({kind:'belief',text:full})}));
  const fake=mock(analysis,draft);
  await generateDraft({...scene,world:{...world,npcs}},fake);
  const people=fake.calls[1].input.pnj.personnages;
  assert.equal(people.length,6);
  assert.ok(people.every(p=>p.voix===full));
  assert.doesNotMatch(JSON.stringify(people),/…/);
  assert.ok(JSON.stringify(people).length<12000);
});
