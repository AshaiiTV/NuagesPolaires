/* Caméra d’ambiance. Les seules destinations sont les décors que la carte RP
   lui transmet. Aucun chargement de scène ni changement de visibilité ici. */
(() => {
  'use strict';
  const mix=(a,b,t)=>a+(b-a)*t;
  const distance=(a,b)=>Math.hypot((a.x-b.x)*160,(a.y-b.y)*112);
  const smooth=t=>t*t*t*(10+t*(-15+6*t));
  const deltaAngle=(a,b)=>((b-a)%360+540)%360-180;

  // Cadrages de la cité, des eaux du marais, de l’arbre et de la gorge.
  // Les portées sont en unités du relief sur le petit côté de l’écran.
  const frames={
    cite:   [8,46,-19,34],
    marais: [3,34, 14,48],
    foret:  [9,39, -7,31],
    canyon: [3,38, 17,45]
  };
  // Viser la clairière et le pont légèrement en amont du centre des régions.
  const focus={foret:[608,471],marais:[508,211],canyon:[526,722]};
  // En forêt seule, alterner les hauteurs de vue sans sortir du couvert.
  // La reprise à la main attend la région, même après un détour par un lieu.
  function forestCircuit(places){
    const views={
      'arbre-geant':frames.foret,
      'foret-aux-arbres-sombres':[5,26,17,45],
      'foret-aux-lianes':[5,27,-4,38],
      'foret-centrale':[5,23,-22,35],
      'lisiere-du-canyon':[6,27,6,50]
    };
    return Object.entries(views).map(([place,[lift,span,angle,pitch]])=>{
      const {x,y}=places.find(p=>p.key===place);
      return {key:'foret',place,x:x/1000,y:y/1000,lift,span,angle,pitch};
    });
  }
  function itinerary(regions,extra=[]){
    const {places,requiredRegions}=typeof module!=='undefined'&&module.exports?require('./atlas-lieux'):window.NPAtlasLieux;
    const zone=key=>key==='north'?'nord':key;
    const visible=new Set([...Object.keys(regions),...extra.map(({key})=>zone(key))]);
    const stops=regions.foret&&Object.keys(regions).length===1?forestCircuit(places):
      Object.entries(frames).filter(([key])=>regions[key]).map(([key,[lift,span,angle,pitch]])=>{
        const [x,y]=focus[key]||regions[key].center;
        return {key,x:x/1000,y:y/1000,lift,span,angle,pitch};
      });
    for(const {key,origin,scale=1,small} of extra){
      // Une scène peut rester en mémoire un instant après le retrait de sa région.
      if(requiredRegions(zone(key)).some(parent=>!visible.has(parent)))continue;
      const [x,y,z]=origin;
      const lake=key==='north';
      const stop={key,x:.5+x/160,y:.5+z/112,lift:y+(small?3*scale:5),
        span:small?32*scale:lake?94:68,angle:x<0?-14:12,pitch:small?36:lake?33:39};
      // Insérer chaque lieu dans le détour le plus court, sans aller-retour
      // systématique par les terres centrales.
      let where=0,cost=Infinity;
      for(let i=0;i<stops.length;i++){
        const a=stops[i],b=stops[(i+1)%stops.length];
        const detour=distance(a,stop)+distance(stop,b)-distance(a,b);
        if(detour<cost){where=i+1;cost=detour;}
      }
      stops.splice(where,0,stop);
    }
    return stops;
  }

  // Chaque cadre continue sa lente orbite pendant la transition. Aux raccords
  // les vitesses coïncident et le paysage ne s’arrête pas entre deux plans.
  function orbit(stop,time,index){
    const phase=time*.14+index*1.7;
    return {...stop,x:stop.x+Math.sin(phase)*stop.span*.074/160,
      y:stop.y+Math.cos(phase)*stop.span*.048/112,
      angle:stop.angle+Math.sin(phase)*9,pitch:stop.pitch+Math.cos(phase)*3,
      span:stop.span*(1+.055*Math.cos(phase))};
  }
  function create(initial,stops,selected){
    const nearest=point=>stops.reduce((a,b)=>distance(point,a)<=distance(point,b)?a:b);
    const first=stops.find(s=>s.key===selected)||nearest(initial);
    let index=stops.indexOf(first),previous=-1,time=0,age=0;
    function leg(){
      const a=previous<0?initial:stops[previous],b=stops[index];
      const d=distance(a,b),turn=deltaAngle(a.angle,b.angle);
      return {duration:Math.max((previous<0?8:11)+Math.min(11,d*.055),Math.abs(turn)/7),
        bend:Math.min(d*.1,9),length:d,offset:a.angle+turn-b.angle};
    }
    let segment=leg(),rotation=0;
    function advance(seconds){
      time+=seconds;age+=seconds;
      while(age>=segment.duration){
        age-=segment.duration;
        rotation+=segment.offset;
        previous=index;index=(index+1)%stops.length;
        segment=leg();
      }
      const a=previous<0?initial:orbit(stops[previous],time,previous);
      const b=orbit(stops[index],time,index);
      const t=smooth(age/segment.duration),arc=4*t*(1-t);
      const d=Math.max(1,segment.length);
      const bend=segment.bend*arc/d;
      // La caméra monte au milieu des grandes traversées. Interpoler le
      // logarithme de la portée garde une vitesse de zoom perceptuelle stable.
      const altitude=Math.max(1,segment.length*1.08/Math.sqrt(a.span*b.span));
      const span=Math.exp(mix(Math.log(a.span),Math.log(b.span),t)+arc*Math.log(altitude));
      return {x:mix(a.x,b.x,t)-(b.y-a.y)*112*bend/160,
        y:mix(a.y,b.y,t)+(b.x-a.x)*160*bend/112,
        lift:mix(a.lift,b.lift,t),angle:rotation+mix(a.angle,b.angle+segment.offset,t),
        pitch:mix(a.pitch,b.pitch,t)+arc*Math.min(11,d*.12),span,
        free:1,dx:0,dy:0,horizon:(a.horizon||0)*(1-t),world:(a.world||0)*(1-t),
        minSpan:Math.min(initial.minSpan,span*.7)};
    }
    return {advance,nearest,get destination(){return stops[index].key;}};
  }
  const api={itinerary,create};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else window.NPAtlasSurvol=api;
})();
