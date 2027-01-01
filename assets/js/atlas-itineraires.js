/* Atlas de Nuages Polaires. Les distances servent au tracé et au survol uniquement. */
(() => {
  'use strict';
  const commonJS=typeof module!=='undefined' && module.exports;
  const {places}=commonJS ? require('./atlas-lieux.js') : window.NPAtlasLieux;
  // Départ, arrivée, points de contrôle de la maquette, légendes aller et retour.
  const edges = [
    [0,1,[[190,382],[160,368]]], [0,2,[[215,345]]], [0,3,[[288,426],[311,439]]],
    [0,4,[[222,432]]], [4,5,[[185,492]]], [3,7,[[375,493],[400,484],[416,455]]],
    [7,6,[[467,475],[495,487]],'Forêt semi-dense'],
    [6,8,[[511,428],[525,379]],'Forêt qui se densifie','Forêt qui s’éclaircit'],
    [7,8,[[446,386],[484,333]],'Forêt qui se densifie','Forêt qui s’éclaircit'],
    [6,9,[[575,499]],'Forêt semi-dense'], [8,9,[[608,269],[683,304],[705,448],[683,481]],'Forêt dense'],
    [6,10,[[584,531],[553,572]],'Forêt semi-dense'],
    [9,10,[[670,537],[622,598]],'Forêt dense'], [8,11,[[502,255],[525,207]]],
    [10,12,[[639,661],[669,695],[602,743]],'De la forêt au sol rocailleux','Du sol rocailleux à la forêt'],
    [12,13,[[503,777],[476,809]],'Terre rocailleuse au bord du canyon'],
    [12,14,[[624,769],[670,782]],'Terre rocailleuse au bord du canyon']
  ];
  const valid=id=>Number.isInteger(id) && places[id]?.id===id;
  const pos=id=>[places[id].x,places[id].y];

  function graph(paths,edgeIds) {
    const links=places.map(()=>[]);
    edges.forEach(([a,b,via,forward='',backward=forward],i)=>{
      if(edgeIds&&!edgeIds.includes(i))return;
      // Privilégier les courbes échantillonnées par la maquette dès qu'elle est prête.
      const points=paths?.[i] || [pos(a),...via,pos(b)];
      let length=0;
      for (let j=1;j<points.length;j++) {
        const [u,v]=points[j-1], [x,y]=points[j];
        length+=Math.hypot((x-u)*.16,(y-v)*.112);
      }
      links[a].push({from:a,to:b,points,length,description:forward});
      links[b].push({from:b,to:a,points:points.slice().reverse(),length,description:backward});
    });
    return links;
  }

  // Dijkstra sur le réseau bidirectionnel. Un détour peut coûter moins qu'un sentier direct.
  function shortest(links,from,to) {
    const distance=links.map(()=>Infinity), previous=[], done=new Set();
    distance[from]=0;
    while (!done.has(to)) {
      let nearest=-1, best=Infinity;
      for (let i=0;i<links.length;i++) {
        if (!done.has(i) && distance[i]<best) {
          nearest=i;
          best=distance[i];
        }
      }
      if (nearest===-1) return null;
      done.add(nearest);
      for (const leg of links[nearest]) {
        const cost=distance[nearest]+leg.length;
        if (cost<distance[leg.to]) {
          distance[leg.to]=cost;
          previous[leg.to]=leg;
        }
      }
    }
    const legs=[];
    for (let id=to;id!==from;id=previous[id].from) legs.push(previous[id]);
    return legs.reverse();
  }

  function plan(from,to,{via,paths,edgeIds}={}) {
    const stops=via==null ? [from,to] : [from,via,to];
    const empty={ids:[],legs:[],length:0};
    if (!stops.every(valid)) return empty;
    const links=graph(paths,edgeIds), legs=[];
    for (let i=1;i<stops.length;i++) {
      const section=shortest(links,stops[i-1],stops[i]);
      if (!section) return empty;
      legs.push(...section);
    }
    return {ids:[from,...legs.map(leg=>leg.to)],legs,length:legs.reduce((sum,leg)=>sum+leg.length,0)};
  }

  const api={edges,plan};
  if (commonJS) module.exports=api;
  else window.NPAtlasRoutes=api;
})();
