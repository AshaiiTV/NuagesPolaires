'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const { places } = require('../assets/js/atlas-lieux.js');
const { edges, plan } = require('../assets/js/atlas-itineraires.js');

// Construire les mêmes rubans que la scène 3D sans ouvrir de contexte WebGL.
const window = {};
runInNewContext(readFileSync(require.resolve('../assets/js/cartes-maquette.js'), 'utf8'), {window});
const paths = structuredClone(window.NPAtlas3D.makePaths(places,edges).paths);
const pos = id => [places[id].x, places[id].y];
const close = (x,y) => assert.ok(Math.abs(x-y)<1e-8, x+' ≠ '+y);

test('Chaque trajet rejoint ses deux repères par le chemin le plus court de la maquette', () => {
  // Référence indépendante obtenue par fermeture transitive de la matrice des distances.
  const costs = places.map((_,a)=>places.map((_,b)=>a===b ? 0 : Infinity));
  edges.forEach(([a,b],i)=>{
    const line=paths[i];
    costs[a][b]=costs[b][a]=line.slice(1).reduce((sum,[x,y],j)=>
      sum+Math.hypot((line[j][0]-x)*.16,(line[j][1]-y)*.112),0);
  });
  const ids = places.map(p=>p.id);
  for (const k of ids) for (const a of ids) for (const b of ids)
    costs[a][b]=Math.min(costs[a][b], costs[a][k]+costs[k][b]);
  for (const a of ids) for (const b of ids) {
    const trip=plan(a,b,{paths});
    close(trip.length,costs[a][b]);
    assert.equal(trip.ids.at(-1),b);
    assert.deepEqual(trip.ids,[a,...trip.legs.map(leg=>leg.to)]);
    assert.deepEqual(plan(b,a,{paths}).ids,trip.ids.toReversed());
    trip.legs.forEach(({from,to,points},i)=>{
      assert.equal(from,trip.ids[i]);
      assert.deepEqual(points[0],pos(from));
      assert.deepEqual(points.at(-1),pos(to));
    });
  }
});

test('Les virages de la forêt changent la meilleure route sans déplacer les sentiers', () => {
  const snapshot=structuredClone(paths);
  assert.deepEqual(plan(8,9,{paths}).ids,[8,6,9]);
  const straighter=paths.slice();
  straighter[edges.findIndex(([a,b])=>a===8 && b===9)]=[pos(8),pos(9)];
  assert.deepEqual(plan(8,9,{paths:straighter}).ids,[8,9]);
  assert.deepEqual(plan(1,14,{paths}).ids,[1,0,3,7,6,10,12,14]);
  assert.deepEqual(plan(1,14).ids,plan(1,14,{paths}).ids);
  assert.deepEqual(paths,snapshot);
});

test('Une étape imposée autorise les retours et conserve le sens des descriptions', () => {
  const round=plan(10,10,{via:12,paths});
  assert.deepEqual(round.ids,[10,12,10]);
  assert.deepEqual(round.legs[0].points.toReversed(), round.legs[1].points);
  assert.deepEqual(round.legs.map(l=>l.description),['De la forêt au sol rocailleux','Du sol rocailleux à la forêt']);
  close(round.length,2*plan(10,12,{paths}).length);
  assert.deepEqual(plan(5,1,{via:0,paths}).ids,[5,4,0,1]);
  assert.deepEqual(plan(6,9,{via:8,paths}).ids,[6,8,6,9]);
  for (const via of [undefined,null,6,9]) assert.deepEqual(plan(6,9,{via,paths}).ids,[6,9]);
  assert.deepEqual(plan(9,9,{paths}), {ids:[9],legs:[],length:0});
});

test('Les lieux hors référentiel et les identifiants non numériques ne créent aucun trajet', () => {
  const empty={ids:[],legs:[],length:0};
  for (const id of [-1,places.length,0.5,'0','',false,NaN]) {
    assert.deepEqual(plan(id,1),empty);
    assert.deepEqual(plan(1,id),empty);
    assert.deepEqual(plan(1,2,{via:id}),empty);
  }
});
