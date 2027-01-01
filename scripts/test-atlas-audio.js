'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {mix}=require('../assets/js/atlas-audio');

const zones=[
  ['foret',13,0,39,28],['cite',-45,-12,39,33],
  ['canyon',4,36,64,23],['marais',8,-39,39,17]
].map(([climateKey,x,z,rx,rz])=>({climateKey,x,z,rx,rz,amount:1}));
const falls=[{x:1,z:14},{x:0,z:58.5},{x:-66.6,z:28}];
const hear=(frame={})=>mix({x:13,z:0,span:40,azimuth:0,night:0,dusk:0,zones,falls,...frame});

test('Atlas · le survol fait varier le vent, les roseaux et la vie en forêt',()=>{
  const [woods,city,canyon,swamp]=zones.map(({x,z})=>hear({x,z}));
  assert.ok(woods.feuilles>city.feuilles && woods.oiseaux>city.oiseaux);
  assert.ok(canyon.vent>woods.vent && swamp.roseaux>canyon.roseaux);
  const storm=hear({zones:zones.map(area=>({...area,state:{weather:'storm'}}))});
  assert.ok(storm.vent>woods.vent && storm.oiseaux<woods.oiseaux);
});

test('Atlas · au crépuscule les ambiances se croisent et le timbre de la musique change',()=>{
  const day=hear(),twilight=hear({night:.5,dusk:1}),night=hear({night:1});
  assert.equal(day.nuit,0);
  assert.equal(night.oiseaux,0);
  assert.ok(day.oiseaux>twilight.oiseaux && twilight.oiseaux>0);
  assert.ok(night.nuit>twilight.nuit && twilight.nuit>0);
  assert.ok(day.cutoff>twilight.cutoff && twilight.cutoff>night.cutoff);
  assert.ok(twilight.aurore>day.aurore && day.aurore>0);
});

test('Atlas · la cascade suit la rotation et s’éloigne quand la caméra prend de la hauteur',()=>{
  const edge={x:-8,z:14},close=hear(edge),turn=hear({...edge,azimuth:Math.PI});
  assert.ok(close.pan>0 && turn.pan<0);
  assert.equal(close.cascade,turn.cascade);
  assert.ok(close.cascade>hear({...edge,span:220}).cascade);
  assert.ok(close.cascade>hear({x:-42,z:14}).cascade);
});

test('Atlas · aucun indice sonore des régions encore sous la brume',()=>{
  const hidden={climateKey:'north',x:13,z:0,rx:40,rz:40,amount:0};
  assert.deepEqual(hear({zones:[...zones,hidden]}),hear());
  const revealed=amount=>hear({zones:[...zones,{...hidden,amount}]}).cascade;
  assert.ok(revealed(1)>revealed(.8) && revealed(.8)>revealed(0));
  const unknown=hear({zones:[],falls:[]});
  for(const key of ['feuilles','cascade','oiseaux','nuit','roseaux'])assert.equal(unknown[key],0);
  assert.ok(Object.values(unknown).every(Number.isFinite));
});
