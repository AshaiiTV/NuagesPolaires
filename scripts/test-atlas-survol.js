'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {regions,places}=require('../assets/js/atlas-lieux');
const {itinerary,create}=require('../assets/js/atlas-survol');
const start={x:.5,y:.5,lift:1.7,angle:711,pitch:42,span:96,minSpan:21,world:0,horizon:0};
const extra=[
  {key:'z1',origin:[-128,8,17]},
  {key:'s11',origin:[-171,4,43],small:true,scale:.72}
];
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b);

test('Survol · la forêt seule garde un circuit continu sur ses cinq lieux',()=>{
  const stops=itinerary({foret:regions.foret},[]);
  const forest=places.filter(p=>p.region==='foret');
  assert.equal(stops.length,5);
  assert.deepEqual(new Set(stops.map(s=>s.place)),new Set(forest.map(p=>p.key)));
  const tour=create(start,stops,'foret');
  let previous=tour.advance(0);
  const seen=new Set();
  for(let i=0;i<30*145;i++){
    const frame=tour.advance(1/30);
    assert.equal(tour.destination,'foret');
    assert.equal(tour.nearest(frame).key,'foret');
    assert.ok(Object.values(frame).every(Number.isFinite));
    assert.ok(Math.abs(frame.angle-previous.angle)<.65);
    assert.ok(Math.hypot((frame.x-previous.x)*160,(frame.y-previous.y)*112)/frame.span<.014);
    assert.ok(frame.x>.41&&frame.x<.64&&frame.y>.28&&frame.y<.65);
    for(const {key,x,y} of forest)
      if(Math.hypot((frame.x-x/1000)*160,(frame.y-y/1000)*112)<3)seen.add(key);
    previous=frame;
  }
  assert.deepEqual(seen,new Set(forest.map(p=>p.key)));
});

test('Survol · chaque combinaison de régions centrales limite les destinations et le retour manuel',()=>{
  const optional=['cite','canyon','marais'];
  for(let mask=0;mask<8;mask++){
    const keys=['foret',...optional.filter((_,bit)=>mask&(1<<bit))];
    const central=Object.fromEntries(keys.map(key=>[key,regions[key]]));
    const stops=itinerary(central,[]);
    const tour=create(start,stops,'cite');
    const seen=new Set();
    for(let i=0;i<1000;i++){
      const pose=tour.advance(.1);
      assert.ok(Object.values(pose).every(Number.isFinite));
      assert.ok(keys.includes(tour.nearest(pose).key));
      seen.add(tour.destination);
    }
    assert.deepEqual(seen,new Set(keys));
  }
});

test('Survol · rebrumer une région écarte aussi ses destinations encore chargées',()=>{
  const central={foret:regions.foret};
  const scenes=[...extra,{key:'north',origin:[5,2,-122]},{key:'z5',origin:[5,3,-180]}];
  const circuit=()=>new Set(itinerary(central,scenes).map(s=>s.key));
  assert.deepEqual(circuit(),new Set(['foret']));
  central.cite=regions.cite;
  assert.deepEqual(circuit(),new Set(['foret','cite','z1','s11']));
  delete central.cite;
  central.marais=regions.marais;
  assert.deepEqual(circuit(),new Set(['foret','marais','north','z5']));
  delete central.marais;
  assert.deepEqual(circuit(),new Set(['foret']));
});

test('Survol · départ exact depuis la caméra manuelle, même à l’horizon',()=>{
  for(const initial of [start,{...start,horizon:.9,world:1,span:363,pitch:57,angle:-755}]){
    const tour=create(initial,itinerary(regions,extra),'z1');
    assert.equal(tour.destination,'z1');
    const first=tour.advance(0);
    for(const k of Object.keys(initial))close(first[k],initial[k]);
  }
});

test('Survol · une boucle ne traverse que les étapes fournies et ne saute pas aux raccords',()=>{
  const allowed=Object.keys(regions);
  for(const added of [[],extra]){
    const stops=itinerary(regions,added);
    const tour=create(start,stops,'s11');
    assert.equal(tour.destination,added.length?'s11':'foret');
    const seen=new Set();
    let prev=tour.advance(0);
    for(let i=0;i<30*145;i++){
      const current=tour.advance(1/30);
      seen.add(tour.destination);
      assert.ok(Object.values(current).every(Number.isFinite));
      assert.ok(Math.abs(current.angle-prev.angle)<.65);
      assert.ok(Math.abs(current.pitch-prev.pitch)<.5);
      assert.ok(Math.abs(Math.log(current.span/prev.span))<.035);
      assert.ok(Math.hypot((current.x-prev.x)*160,(current.y-prev.y)*112)/current.span<.014);
      prev=current;
    }
    assert.deepEqual(seen,new Set([...allowed,...added.map(s=>s.key)]));
  }
});

test('Survol · cadrage identique à 30 et 144 images par seconde sur plusieurs tours',()=>{
  const run=fps=>{
    const tour=create(start,itinerary(regions,extra));
    let frame;
    for(let i=0;i<fps*215;i++)frame=tour.advance(1/fps);
    return frame;
  };
  const a=run(30),b=run(144);
  for(const key of Object.keys(a))close(a[key],b[key]);
});
