/* Atlas de Nuages Polaires. La position personnelle reste en mémoire pendant la consultation. */
(() => {
  'use strict';
  const moduleURL = document.currentScript.src;
  const northURL='/.netlify/functions/atlas-nord';
  // Le menu et la carte peuvent demander un même script au changement d’onglet.
  // Partager le chargement, jamais le moteur WebGL ou sa caméra.
  const loading=new Map();
  function loadScript(url,read){
    if(read())return Promise.resolve(read());
    if(loading.has(url))return loading.get(url);
    const request=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      const timeout=setTimeout(()=>done(false),15000);
      function done(ok){
        clearTimeout(timeout);
        script.onload=script.onerror=null;
        script.remove();
        if(ok&&read())resolve(read());
        else reject(new Error('Ressource de l’atlas indisponible.'));
      }
      script.src=url;
      script.onload=()=>done(true);
      script.onerror=()=>done(false);
      document.head.append(script);
    }).finally(()=>loading.delete(url));
    loading.set(url,request);
    return request;
  }
  function loadModel() {
    // Au deuxième essai, ne redemander que les modules qui n'ont pas chargé.
    const modules={THREE:'../vendor/three/three-0.160.1.min.js',NPAtlas3D:'cartes-maquette.js',
      NPCite:'cartes-cite.js',NPArbres:'cartes-arbres.js',NPAtmosphere:'cartes-atmosphere.js',
      NPAtlasSites:'cartes-lisieres.js',NPAtlasMeteo:'cartes-meteo.js',NPAtlasLointains:'cartes-lointains.js',NPAtlasHorizon:'cartes-horizon.js',NPAtlasAurores:'cartes-aurores.js'};
    return Promise.all(Object.keys(modules).filter(name=>!window[name]).map(name=>
      loadScript(new URL(modules[name],moduleURL).href,()=>window[name])));
  }
  const {regions,places,siteParents,siteGroups}=window.NPAtlasLieux;
  const {regionalFog,requiredRegions}=window.NPAtlasLieux;
  const isCentral=key=>Object.hasOwn(regions,key);
  const homeRegions=Object.keys(regions);
  const centralScenes=Object.fromEntries(Object.entries(regions).map(([key,r])=>[key,{
    ...r,origin:[(r.center[0]-500)*.16,3,(r.center[1]-500)*.112]
  }]));
  const siteKeys=Object.keys(siteParents);
  const isSite=key=>Object.hasOwn(siteParents,key);
  const prerequisites=zone=>requiredRegions(zone);
  const {edges,plan}=window.NPAtlasRoutes;
  // La marche s’arrête dans la couronne publique. Sa géométrie est indépendante
  // de celle de la région secrète que le serveur délivrera à la dernière étape.
  const trails={
    nord:[3,-37,5,-69], z1:[-53,21,-88,18], z2:[48,7,85,13],
    z3:[21,-45,63,-52], z4:[0,34,2,70], z5:[15,-159,15,-199]
  };
  // Seul le début des petites pistes est disponible avant l'ouverture.
  const starts=[
    [-66,-20,-78,-28],[-47,-30,-57,-40],[54,-7,65,-13],[45,16,56,26],
    [18,-43,32,-45],[-8,-43,-19,-48],[-29,36,-40,43],[25,39,33,48]
  ];
  // Départs publics des pistes suivantes, relatifs au terrain déjà ouvert.
  // Les coordonnées d'arrivée restent dans le décor privé.
  const spurs={
    cite:[[-70,-27,-13,-5],[-59,-35,-8,-12],[-58,-13,-13,-4]],
    foret:[[58,-4,14,-4],[49,21,10,10],[41,21,5,14]],
    marais:[[-16,-44,-10,-11],[21,-48,10,-10],[28,-43,14,-4],
      [5,-39,-9,-1],[6,-41,-5,-4],[9,-37,-5,1],[11,-42,3,-2],[13,-39,4,2]],
    canyon:[[-46,35,-11,9],[-30,42,-8,12],[21,43,4,14]],
    nord:[[-74,-13,-14,-3],[59,-28,9,-12],[-23,-28,-8,-11]],
    z1:[[-35,1,-14,-2],[-24,19,-11,9],[-13,28,-5,13]],
    z2:[[32,20,10,10],[10,29,6,13],[33,-2,14,1]],
    z3:[[33,-20,13,-6],[16,-28,8,-12],[-1,-25,0,-14]],
    z4:[[-29,19,-13,7],[1,30,0,14],[32,16,13,5]],
    z5:[[-34,-18,-10,-10],[1,-27,0,-14],[32,-17,10,-9]]
  };
  function trailFor(zone){
    if(!isSite(zone))return trails[zone];
    const parent=siteParents[zone],i=siteKeys.indexOf(zone),side=i%2?1:-1;
    const slot=siteGroups[parent].indexOf(zone);
    if(slot>=2){
      const [x,,z]=source(parent)?.origin||(parent==='nord'?[5,2,-122]:[0,0,0]);
      const [a,b,u,v]=spurs[parent][slot-2];
      return [x+a,z+b,x+a+u,z+b+v];
    }
    if(i<8)return starts[i];
    const [x,,z]=source(parent)?.origin||[5,2,-122];
    const dx=['nord','z1'].includes(parent)?-1:['z2','z3'].includes(parent)?1:side;
    const dz=parent==='nord'?-Number(side>0)*.62:parent==='z3'?-(side+1)*.55:
      parent==='z4'?.6:parent==='z5'?-.5:side*(parent==='z2'?-.55:.55);
    const dist=parent==='nord'?66:32;
    return [x+dist*dx,z+dist*dz,x+(dist+12)*dx,z+(dist+12)*dz];
  }
  const validZone=zone=>Object.hasOwn(trails,zone)||isSite(zone)||(regionalFog&&zone!=='foret'&&isCentral(zone));
  const nameOf=zone=>zone==='nord'?'north':zone;
  const zoneOf=key=>key==='north'?'nord':key;
  const bearing=([x,z,u,v])=>Math.atan2(x-u,z-v)*180/Math.PI;
  const ease=t=>t*t*(3-2*t);
  const blend=(a,b,t)=>a+(b-a)*t;
  const limit=(v,min,max)=>Math.max(min,Math.min(max,v));
  const source=zone=>isCentral(zone)?centralScenes[zone]:zone==='nord'?window.NPAtlasNorth:window.NPAtlasZones?.[zone];
  const discoveredName=zone=>validZone(zone)?source(zone)?.name||'':'';
  function loadScene(zone){
    if(isCentral(zone))return Promise.resolve(centralScenes[zone]);
    window.NPAtlasZones ||= Object.create(null);
    return loadScript(northURL+(zone==='nord'?'':'?zone='+zone),()=>source(zone));
  }
  const duration=7200;
  const ramp=(u,a,b)=>ease(limit((u-a)/(b-a),0,1));
  const discoveryMessage='Une nouvelle Zone de l’Atlas vient d’être découverte';
  // Le carton et la caméra partagent la même horloge, même après une pause
  // en arrière-plan ou une relecture. Le nom arrive une fois la brume dissipée.
  function discoveryIntro(host){
    const veil=document.createElement('div');
    veil.className='np-at-overture';
    veil.hidden=true;
    veil.setAttribute('aria-hidden','true');
    const split=discoveryMessage.indexOf(' vient');
    veil.innerHTML='<div class="np-at-verse">'+
      '<div class="np-at-glint"><svg viewBox="-32 -32 64 64" fill="none" stroke="currentColor">'+
        '<path d="M-23 0 0-23 23 0 0 23Z" stroke-width=".75" opacity=".65"/>'+
        '<path d="M0-32C2-5 4-2 23 0 4 2 2 5 0 32-2 5-4 2-23 0-4-2-2-5 0-32Z" fill="currentColor" stroke="none"/>'+
        '<path d="M-11-11 11 11M-11 11 11-11" stroke-width="1.25"/></svg></div>'+
      '<span>'+discoveryMessage.slice(0,split)+'</span> <em>'+discoveryMessage.slice(split+1)+'</em></div>';
    host.prepend(veil);
    // Deux gerbes légères prolongent les filets dorés lorsqu’ils s'écartent.
    for(let i=0;i<32;i++){
      const spark=document.createElement('i');
      const side=i%2?1:-1;
      spark.style.setProperty('--x',side*(1+(i*17%31))+'cqw');
      spark.style.setProperty('--y',Math.sin(i*3.7)*6+'cqh');
      spark.style.setProperty('--drift',side*(4+i*13%21)+'cqw');
      spark.style.setProperty('--rise',-(4+i*7%23)+'cqh');
      spark.style.setProperty('--size',(1+i%3)+'px');
      veil.append(spark);
    }
    return u=>{
      veil.hidden=u>=.56;
      if(veil.hidden)return;
      const set=(name,value)=>veil.style.setProperty('--'+name,value.toFixed(4));
      set('first',ramp(u,.015,.085));
      set('second',ramp(u,.052,.125));
      set('drift',ramp(u,0,.56));
      set('lift',ramp(u,.413,.535));
      set('gleam',ramp(u,.31,.423)*(1-ramp(u,.423,.56)));
      set('scatter',ramp(u,.355,.56));
    };
  }
  function landing(key,region,width){
    if(key==='north')return {x:.54,y:-.635,z:1.42,angle:6,pitch:37};
    const [x,,z]=region.origin;
    if(isCentral(key))return {x:.5+x/160,y:.5+z/112,z:width<620?2.54:region.scale*1.1,angle:-7,pitch:width<620?54:42};
    if(region.inset)return {x:.5+x/160,y:.5+z/112,z:4.15,angle:-11,pitch:width<620?54:45};
    if(isSite(key))return {x:.5+x/160,y:.5+z/112,z:3.6,angle:-9,pitch:width<620?46:38};
    return {x:.5+x/160,y:.5+z/112,z:1.43,angle:-7,pitch:width<620?49:41};
  }
  function unveil(model,key,amount){
    if(key==='north')model.opening.value=amount;
    else model.reveal(key,amount);
  }
  // Tout le secteur est dans le champ avant le fondu, puis la caméra se pose.
  function discoveryFrame(model,key,pose,camera,u){
    const small=isSite(key),region=source(zoneOf(key));
    const [x,y,z]=region.origin||[5,2,-122];
    const [ax,az]=region.link||[x,z],scale=region.scale||1;
    const depth=region.inset?0:Math.hypot(ax-x,az-z);
    const pull=region.inset?0:small?.38:.16;
    const span=small?Math.max(51*scale,depth*1.52+28*scale):key==='north'?201:isCentral(key)?91:148;
    const travel=ramp(u,.48,.99),turn=ramp(u,.06,.98);
    const arc=Math.sin(Math.PI*travel);
    Object.assign(camera,pose,{
      x:blend(.5+blend(x,ax,pull)/160,pose.x,travel)+.021*arc*scale,
      y:blend(.5+blend(z,az,pull)/112,pose.y,travel),
      free:blend(1,pose.free||0,travel),
      span:pose.free?blend(span,pose.span,travel):span,
      lift:blend(y+3*scale,pose.lift||0,travel),
      z:blend(small?2.16:1.04,pose.z,travel),
      angle:pose.angle-17*(1-turn),
      pitch:blend(59,pose.pitch,turn)
    });
    const amount=ramp(u,.09,.78);
    unveil(model,key,amount);
    return amount;
  }
  // Le menu fournit un canevas propre à chaque séance. La dernière image reste
  // redimensionnable jusqu’à l’annulation, même une fois la promesse résolue.
  function projectDiscovery(canvas,{zone,zones,signal,still=false,onReady,onProgress}){
    return new Promise((resolve,reject)=>{
      if(!/^https?:$/.test(location.protocol)||typeof zone!=='string'||!validZone(zone)||
          !Array.isArray(zones)||!zones.includes(zone)||prerequisites(zone).some(id=>!zones.includes(id))){
        reject(new Error('Cette région n’est pas encore accessible.'));return;
      }
      const key=nameOf(zone),camera={dx:0,dy:0,horizon:0,world:0};
      let model,region,gl,frame=0,last=0,age=still?duration:0;
      let closed=false,ready=false,finished=false;
      const observer=new ResizeObserver(wake);
      function stop(error){
        if(closed)return;
        closed=true;
        cancelAnimationFrame(frame);
        observer.disconnect();
        document.removeEventListener('visibilitychange',visibility);
        canvas.removeEventListener('webglcontextlost',lost);
        signal.removeEventListener('abort',cancel);
        reject(error);
        try{model?.dispose();}
        finally{
          if(gl&&!gl.isContextLost())gl.getExtension('WEBGL_lose_context')?.loseContext();
          model=gl=null;
        }
      }
      function cancel(){stop(new DOMException('Projection interrompue.','AbortError'));}
      function lost(){stop(new Error('Le rendu de la carte a été interrompu.'));}
      function visibility(){
        last=0;
        if(document.hidden){cancelAnimationFrame(frame);frame=0;}
        else wake();
      }
      function wake(){
        if(!closed&&model&&!frame&&!document.hidden)frame=requestAnimationFrame(draw);
      }
      function draw(now){
        frame=0;
        if(closed||document.hidden)return;
        const w=canvas.clientWidth,h=canvas.clientHeight;
        if(!w||!h){last=0;return;}
        if(last&&!finished){
          if(now-last<30){wake();return;}
          age=Math.min(duration,age+Math.min(200,now-last));
        }
        last=now;
        const u=age/duration;
        try{
          const amount=discoveryFrame(model,key,landing(key,region,w),camera,u);
          // La lumière traverse le brouillard avant d’atteindre la vallée.
          const light=ramp(u,.09,.84);
          model.setLight(.24*(1-light),.65-.57*light);
          model.draw(camera,w,h,age*.001);
          if(!ready){ready=true;onReady?.(region.name);}
          if(closed||finished)return;
          onProgress?.(u,amount);
          if(u===1){finished=true;resolve();}
          else wake();
        }catch(error){stop(error);}
      }
      if(signal.aborted){cancel();return;}
      signal.addEventListener('abort',cancel,{once:true});
      // Ne demander que les terrains qui portent effectivement le lieu.
      const parents=prerequisites(zone).filter(id=>!isCentral(id));
      Promise.all([loadScene(zone),Promise.all(parents.map(loadScene)),loadModel()]).then(([scene,support])=>{
        if(closed)return;
        region=scene;
        canvas.addEventListener('webglcontextlost',lost);
        const central=regionalFog?homeRegions.filter(id=>id==='foret'||zones.includes(id)):homeRegions;
        model=window.NPAtlas3D.create(canvas,places,edges,central);
        if(!model)throw new Error('WebGL indisponible.');
        gl=canvas.getContext('webgl2')||canvas.getContext('webgl');
        parents.forEach((id,i)=>{
          if(id==='nord'){model.extend(support[i]);model.opening.value=1;}
          else{model.attach(id,support[i]);model.reveal(id,1);}
        });
        if(zone==='nord')model.extend(scene);
        else if(!isCentral(key))model.attach(key,scene);
        model.setClimate('auto','auto',still);
        observer.observe(canvas);
        document.addEventListener('visibilitychange',visibility);
        wake();
      }).catch(stop);
    });
  }
  const glyphs = {
    find:'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM16 16l6 6',
    fly:'M3 11 22 2l-9 20-2-9Z M11 13 22 2',
    day:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4.2 4.2l1.5 1.5m12.6 12.6 1.5 1.5m0-15.6-1.5 1.5M5.7 18.3l-1.5 1.5',
    night:'M20.7 14.2A9 9 0 0 1 9.8 3.3a9 9 0 1 0 10.9 10.9ZM17 3v6m-3-3h6',
    sky:'M5 18a4 4 0 0 1 0-8 6.5 6.5 0 0 1 13-.5A4.3 4.3 0 0 1 18 18H5Z',
    rain:'M5 14a3 3 0 0 1 1-6 6 6 0 0 1 12 0 3 3 0 0 1 1 6M8 13l-2 5m7-3-2 6m7-8-2 5',
    storm:'M5 14a3 3 0 0 1 1-6 6 6 0 0 1 12 0 3 3 0 0 1 1 6m-7-4-4 6h7l-4 6',
    snow:'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l3-1-1-4m12 14-1-4 3-1M4 14l3 1-1 4M18 5l-1 4 3 1',
    mist:'M3 7h12m4 0h2M6 12h15M3 17h4m4 0h8',
    pause:'M8 5v14m8-14v14',play:'M7 4v16l13-8Z',
    sound:'M3 9h4l5-4v14l-5-4H3ZM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9.2 9.2 0 0 1 0 13',
    quiet:'M3 9h4l5-4v14l-5-4H3ZM16 9l6 6m0-6-6 6',
    labels:'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13ZM9 9a3 3 0 1 0 6 0 3 3 0 0 0-6 0Z',
    cite:'M3 21V8h3v3h3V8h2V4l2-2 2 2v4h2v3h2V8h2v13H3Zm7 0v-4a2 2 0 0 1 4 0v4M7 15v2m10-2v2',
    foret:'M12 2 6 10h3l-5 5h4l-4 4h16l-4-4h4l-5-5h3ZM12 19v3',
    marais:'M3 18q3-2 6 0t6 0 6 0M3 21q3-2 6 0t6 0 6 0M12 17V5m-4 12Q8 10 4 8m11 10q0-5 4-9M11 3a1 1 0 0 1 2 0v4a1 1 0 0 1-2 0ZM6 16l-3-3m14 4 4-4',
    canyon:'M2 5h7l-2 7 3 2-2 3 3 4H2m20-16h-5l-2 5 2 2-3 5 2 4h6M3 9h4M2 13h5m10-3h4m-5 6h6',
    routes:'M5 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm14 14a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8 5h9a3.5 3.5 0 0 1 0 7H7a3.5 3.5 0 0 0 0 7h9',
    north:'m3 12 6-9 5 8 3-5 4 6M2 16q2.5-2 5 0t5 0 5 0 5 0M2 20q2.5-2 5 0t5 0 5 0 5 0',
    expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
    places:'M3 5.5 9 3l6 2.5L21 3v15.5L15 21l-6-2.5L3 21ZM9 3v15.5m6-13V21',
    globe:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18Z',
    shrink:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
    plus:'M5 12h14M12 5v14', minus:'M5 12h14', close:'M6 6 18 18M6 18 18 6',
    reset:'M12 2v4m0 12v4M2 12h4m12 0h4M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0Zm-6 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
    arrow:'M4 12h16m-6-6 6 6-6 6', swap:'M3 8h17l-5-5m6 13H4l5 5', back:'M20 12H4m6-6-6 6 6 6'
  };
  function icon(key) {
    return '<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="'+glyphs[key]+'"/></svg>';
  }
  const climates={auto:['Auto','sky'],clear:['Clair','day'],rain:['Pluie','rain'],storm:['Orage','storm'],snow:['Neige','snow'],mist:['Brume','mist']};
  function climateControls(){
    return '<label>Saison<select data-season-choice aria-label="Saison">'+
      '<option value="auto">Calendrier</option><option value="spring">Printemps</option><option value="summer">Été</option>'+
      '<option value="autumn">Automne</option><option value="winter">Hiver</option></select></label>'+
      '<div class="np-at-skies" role="group" aria-label="Météo">'+Object.entries(climates).map(([v,[label,glyph]])=>
        '<button type="button" data-weather-choice="'+v+'" aria-pressed="'+(v==='auto')+'">'+icon(glyph)+label+'</button>').join('')+'</div>'+
      '<div class="np-at-forecast"></div><button type="button" data-action="live-weather" hidden>Revenir à la météo du monde</button>';
  }
  function compass() {
    return '<svg class="np-compass" viewBox="-70 -70 140 140" aria-hidden="true">'+
      '<g fill="none" stroke="currentColor" stroke-width=".8"><circle r="42"/><circle r="38" stroke-dasharray="1 3.974"/><circle r="27"/></g>'+
      [0,90,180,270].map(a=>'<g transform="rotate('+a+')"><path fill="currentColor" d="M0-51 8-18 0-9-8-18Z M27-27 17-9 8-8 9-17Z"/><path fill="#896739" d="M0-51V-9L-8-18Z"/><path fill="#fffbea" d="M27-27 8-8 9-17Z"/></g>').join('')+
      '<path fill="currentColor" d="M0-6 6 0 0 6-6 0Z"/><g text-anchor="middle" fill="currentColor" font-size="12" font-family="Cinzel,serif"><text y="-55">N</text><text x="60" y="4">E</text><text y="64">S</text><text x="-60" y="4">O</text></g></svg>';
  }
  function tool(action,symbol,label,caption,pressed) {
    return '<button type="button" class="np-at-tool" data-action="'+action+'" aria-label="'+label+'" title="'+label+'"'+
      (pressed===undefined?'':' aria-pressed="'+pressed+'"')+'>'+icon(symbol)+(caption?'<span>'+caption+'</span>':'')+'</button>';
  }
  function field(key,label,regions,places) {
    return '<label>'+label+'<select data-point="'+key+'"><option value="">'+(key==='via'?'Sans détour':'Choisir un lieu')+'</option>'+
      Object.entries(regions).map(([id,r])=>'<optgroup label="'+r.name+'">'+places.filter(p=>p.region===id)
        .map(p=>'<option value="'+p.id+'">'+p.name+'</option>').join('')+'</optgroup>').join('')+'</select></label>';
  }
  function markup(regions,places,edgeIds) {
    const select=(key,label)=>field(key,label,regions,places);
    return '<section data-atlas data-ui="polar" aria-label="Atlas de Nuages Polaires">'+
      '<div class="np-at-scene">'+
        '<div class="np-at-status"><p role="status">Chargement de la carte 3D…</p>'+
          '<button type="button" class="np-at-tool" data-action="retry" hidden>Réessayer la 3D</button></div>'+
        '<div class="np-at-view" aria-label="Carte interactive. Glissez ou utilisez les flèches pour explorer. Maintenez Maj pour orienter la carte. Zoomez avec la molette, deux doigts ou les touches plus et moins. Début recentre la vue." tabindex="0" role="group">'+
          '<div class="np-at-sky" aria-hidden="true"></div>'+
          '<canvas class="np-at-three" aria-hidden="true"></canvas>'+
          '<svg class="np-at-lines" aria-hidden="true">'+edgeIds.map(()=>'<path/>').join('')+'</svg>'+
          '<div class="np-at-pins">'+Object.entries(regions).map(([key,r])=>
            '<button type="button" class="np-at-pin" data-region="'+key+'"><i>'+icon(r.symbol)+'</i><span>'+r.name+'</span></button>').join('')+
          places.map(p=>'<button type="button" data-place="'+p.id+'" aria-label="'+p.name+'"><span>'+p.name+'</span></button>').join('')+'</div>'+
          '<div data-player-marker hidden aria-hidden="true">'+
            '<svg viewBox="0 0 36 44" fill="none"><path d="M18 42C15 36 2 29 2 18a16 16 0 1 1 32 0c0 11-13 18-16 24Z" fill="#092536" stroke="#adfff2" stroke-width="2"/>'+
            '<circle cx="18" cy="18" r="12.5" stroke="#62e0d4" stroke-opacity=".52"/>'+
            '<circle cx="18" cy="15" r="3.6" fill="#feefc8"/><path d="M11 25q1-6 7-6t7 6q-7 5-14 0Z" fill="#feefc8"/></svg></div>'+
        '</div>'+
        '<div class="np-at-mast">'+
        '<div class="np-at-caption">'+compass()+'<div class="np-at-heading"><h1>Atlas du monde</h1></div></div>'+
        '<div class="np-at-context">'+
        '<div class="np-at-position" hidden aria-live="polite" aria-atomic="true">'+
          '<button type="button" data-action="locate" disabled>'+
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">'+
          '<circle cx="12" cy="12" r="7.5"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>'+
          '<span><small>Ma position</small><span data-position-label></span></span></button></div>'+
        '</div><div class="np-at-timebar"><div class="np-at-clock"><button type="button" class="np-at-tool" data-action="clock" aria-expanded="false" aria-label="Heure, météo et saisons" title="Heure, météo et saisons">'+
          icon('day')+'<time>16:30</time>'+icon('sky')+'</button>'+
          '<div class="np-at-sky-panel" hidden><div class="np-at-light" role="group" aria-label="Éclairage de la carte">'+
            '<button type="button" data-action="day" aria-pressed="false">Jour</button>'+
            '<button type="button" data-action="auto" aria-pressed="true" title="Un jour en deux minutes">Cycle</button>'+
            '<button type="button" data-action="night" aria-pressed="false">Nuit</button>'+
          '</div>'+climateControls()+'</div></div>'+
        '<div class="np-at-display"><div class="np-at-master">'+tool('sound','quiet','Activer le son',null,false)+'</div>'+
          '<div class="np-at-window">'+tool('motion','pause','Animations du paysage',null,true)+tool('expand','expand','Plein écran')+'</div></div></div></div>'+
        '<div class="np-at-dock" role="group" aria-label="Explorer la carte">'+
          '<div class="np-at-browse">'+tool('find','find','Trouver un lieu','Trouver')+
          '<button class="np-at-tool" data-action="regions" type="button" aria-expanded="false" aria-label="Régions et lieux" title="Régions et lieux" hidden>'+icon('places')+'<span>Lieux</span></button>'+
          tool('routes','routes','Trajet et itinéraires','Trajet',false)+'</div>'+
          '<div class="np-at-scale">'+tool('zoom-out','minus','Zoom arrière')+tool('reset','reset','Recentrer la carte')+tool('zoom-in','plus','Zoom avant')+'</div>'+
        '</div>'+
        '<div class="np-at-search" hidden><div>'+icon('find')+
          '<input type="search" role="combobox" aria-controls="np-at-matches" aria-expanded="true" aria-autocomplete="list" aria-label="Chercher un lieu" placeholder="Chercher un lieu…" autocomplete="off">'+
          tool('cancel-find','close','Fermer la recherche')+'</div><ul id="np-at-matches" role="listbox" aria-label="Lieux"></ul></div>'+
        '<div class="np-at-flight" hidden>'+tool('fly','fly','Survoler le trajet')+
          '<label><span>Survoler le trajet</span><input type="range" min="0" max="1000" value="0" data-progress aria-label="Progression du survol"></label>'+
          tool('fit','expand','Cadrer le trajet')+'</div>'+
        '<div class="np-at-directory" hidden><div class="np-at-head"><strong>Régions et lieux</strong>'+tool('close-regions','close','Fermer les régions')+'</div>'+
          '<select data-site-filter aria-label="Filtrer les lieux par région" hidden></select><div class="np-at-list"></div></div>'+
        '<div class="np-at-info" hidden></div>'+
        '<div class="np-at-reel" hidden><div role="status"><small aria-hidden="true">✦</small><strong></strong></div>'+
          '<div class="np-at-master">'+tool('reel-sound','quiet','Activer le son',null,false)+'</div>'+
          '<button type="button" class="np-at-tool" data-action="skip">'+icon('play')+'Passer</button></div>'+
      '</div>'+
      '<div class="np-at-journey" hidden><div class="np-at-fields">'+select('from','Départ')+tool('swap','swap','Inverser le trajet')+select('to','Arrivée')+select('via','Étape')+
       tool('end','close','Fermer les itinéraires')+'</div><div class="np-at-directions" aria-live="polite"></div></div>'+
      '</section>';
  }

  function render(host) {
    if (!host) return;
    if (host.firstElementChild?.matches('[data-atlas]')) {
      host.firstElementChild.dispatchEvent(new Event('np:show'));
      return;
    }
    const inspection=window.NPAtlasAdminReady===true&&window!==window.top;
    const atlas=window.NPAtlasLieux;
    let regions,places,visiblePlaces,edgeIds,central;
    function selectCentral(ids){
      central=homeRegions.filter(key=>key==='foret'||ids.includes(key));
      regions=Object.fromEntries(central.map(key=>[key,atlas.regions[key]]));
      // Garder les indices de la maquette et des positions RP, même sous la brume.
      places=atlas.places.map(p=>!regions.canyon&&p.key==='lisiere-du-canyon'?{...p,name:'Lisière sud'}:p);
      visiblePlaces=places.filter(p=>regions[p.region]);
      edgeIds=edges.flatMap(([a,b],i)=>regions[places[a].region]&&regions[places[b].region]?[i]:[]);
    }
    selectCentral(inspection||!regionalFog?homeRegions:['foret']);
    host.innerHTML=markup(regions,visiblePlaces,edgeIds);
    const root=host.firstElementChild;
    root.dataset.central=central.join(' ');
    const get=s=>root.querySelector(s), all=s=>Array.from(root.querySelectorAll(s));
    const action=name=>get('[data-action="'+name+'"]');
    const view=get('.np-at-view'), info=get('.np-at-info'), heading=get('.np-at-heading');
    const instructions=view.getAttribute('aria-label');
    const modelCanvas=get('.np-at-three'), compassRose=get('.np-compass');
    const status=get('.np-at-status p'), retry=action('retry');
    let model=null, starting=false;
    let north=null, panorama=false, synchronized=false, film=null,requestedVisit=null,tour=null;
    const sound=inspection?null:window.NPAtlasAudio?.create(root,()=>{
      const frame=model?.soundFrame();
      if(frame&&film)frame.discovery=film;
      return frame;
    },icon);
    if(!sound)action('sound').hidden=action('reel-sound').hidden=true;
    const discovered=new Map(), pending=new Map(), worldPins=[], sitePins=new Map();
    const confined=()=>central.length===1&&!north&&!discovered.size;
    let permitted=new Set();
    const directory=get('.np-at-directory'), directoryList=get('.np-at-list');
    const regionToggle=action('regions');
    const reel=get('.np-at-reel'), skip=action('skip');
    const intro=discoveryIntro(reel);
    reel.setAttribute('aria-label',discoveryMessage);
    const marches=[...Object.keys(trails),...siteKeys].map(key=>({key,points:null,level:0,value:0}));
    function trace(dt){
      marches.forEach((m,index)=>{
        if(!m.level&&!m.value&&!m.points)return;
        m.points=trailFor(m.key);
        const goal=m.level*.5;
        if(!dt||!motion||reduceMotion||Math.abs(m.value-goal)<.001)m.value=goal;
        else m.value+=Math.sign(goal-m.value)*Math.min(Math.abs(goal-m.value),dt/2800);
        model.scout(index,m.points,m.value);
        if(!goal)m.points=null;
      });
    }
    const identifiers=['z1','z2','z3','z4','z5'];
    const symbol=key=>isSite(key)?'labels':({z1:'marais',z2:'foret',z3:'marais',z4:'canyon',z5:'north'})[key]||key;
    const known=key=>key==='north'?north:discovered.get(key);
    const allKnown=()=>[...(north?['north']:[]),...[...identifiers,...siteKeys].filter(key=>discovered.has(key))];
    root.addEventListener('np:visit-discovery',({detail})=>{
      const zone=detail?.zone;
      if(typeof zone!=='string'||!validZone(zone))return;
      requestedVisit=nameOf(zone);
      if(regions[requestedVisit]||known(requestedVisit))visitRequested();
    });
    function visitRequested(){
      const key=requestedVisit;
      requestedVisit=null;
      activity();
      endDiscovery();
      openClock(false);openSearch(false);openDirectory(false);
      if(model)unveil(model,key,1);
      visit(key);
    }
    const siteFilter=get('[data-site-filter]');
    function filterDirectory(){
      const parent=siteFilter.value;
      for(const row of directoryList.children){
        const id=row.dataset.visit||row.dataset.replay;
        row.hidden=!!parent&&siteParents[id]!==parent;
      }
      directoryList.scrollTop=0;
    }
    siteFilter.addEventListener('change',filterDirectory);
    function openDirectory(show){
      directory.hidden=!show;
      regionToggle.setAttribute('aria-expanded',String(show));
      if(show){
        pauseFlight();openClock(false);openSearch(false);
        siteFilter.value='';
        filterDirectory();
        const current=directoryList.querySelector('[aria-current]');
        (siteFilter.hidden ? current || directoryList.querySelector('button') : siteFilter)?.focus({preventScroll:true});
        if(current)directoryList.scrollTop=Math.max(0,current.offsetTop+current.offsetHeight-directoryList.clientHeight);
      }
    }
    function makeDirectory(){
      regionToggle.hidden=!north&&!discovered.size&&(!regionalFog||central.length===1);
      if(regionToggle.hidden)action('world')?.remove();
      if(!action('world')&&!regionToggle.hidden){
        get('.np-at-browse').insertAdjacentHTML('beforeend',tool('world','globe','Voir le monde entier','Monde'));
      }
      for(const pin of worldPins) pin.remove();
      worldPins.length=0;
      directoryList.replaceChildren();
      const selected=siteFilter.value;
      const options=[new Option('Toutes les régions','')];
      for(const [parent,ids] of Object.entries(siteGroups)){
        const n=ids.filter(known).length;
        if(!n)continue;
        const title=(regions[parent]||known(nameOf(parent))).name;
        options.push(new Option(title+' · '+n,parent));
      }
      siteFilter.replaceChildren(...options);
      siteFilter.hidden=options.length<3;
      if(options.some(o=>o.value===selected))siteFilter.value=selected;
      const groups=['home',...(regionalFog?central:[]),...allKnown().filter(k=>!isSite(k))];
      const children=key=>(key==='home'?(regionalFog?[]:central.flatMap(id=>siteGroups[id])):siteGroups[zoneOf(key)]).filter(known);
      for(const key of ['world',...groups.flatMap(k=>[k,...children(k)])]){
        const region=regions[key]||known(key);
        const title=region?.name || (key==='home'?'Terres centrales':'Voir le monde entier');
        const b=document.createElement('button');
        b.type='button'; b.dataset.visit=key;
        if(key==='north')b.dataset.action='north';
        b.innerHTML=icon(key==='world'?'expand':key==='home'?'cite':symbol(key))+'<span></span>'+icon('arrow');
        b.querySelector('span').textContent=title;
        if(isSite(key)){
          const parent=siteParents[key],legend=document.createElement('small');
          legend.textContent=(regions[parent]||known(nameOf(parent))).name;
          b.querySelector('span').prepend(legend);
          if(!sitePins.has(key)){
            const pin=document.createElement('button');
            pin.type='button';pin.hidden=true;pin.dataset.sitePin=key;
            pin.setAttribute('aria-label',title);
            pin.innerHTML='<i aria-hidden="true"></i><span></span>';
            pin.lastElementChild.textContent=title;
            get('.np-at-pins').append(pin);
            sitePins.set(key,pin);
          }
        }
        directoryList.append(b);
        if(region&&key!=='foret'){
          const replay=document.createElement('button');
          replay.type='button';replay.dataset.replay=key;
          replay.title='Revoir la découverte de '+title;
          replay.setAttribute('aria-label',replay.title);
          replay.innerHTML=icon('play');
          directoryList.append(replay);
        }
        if(key==='world'||isSite(key)||(regionalFog&&key==='home'))continue;
        const pin=document.createElement('button');
        pin.type='button'; pin.hidden=true; pin.className='np-at-worldpin';
        pin.dataset.worldPlace=key;
        const label=document.createElement('span');
        label.textContent=title;pin.append(label);
        get('.np-at-pins').append(pin);
        worldPins.push(pin);
      }
      if(selected)filterDirectory();
      markDirectory();
      if(inspection)root.dispatchEvent(new Event('np:atlas-directory'));
    }
    function markDirectory(){
      for(const b of directoryList.children){
        if(b.dataset.visit===(panorama?'world':known(active)||regionalFog&&regions[active]?active:'home')) b.setAttribute('aria-current','location');
        else b.removeAttribute('aria-current');
      }
    }
    // Une scène par réponse. Aucun regroupement qui pourrait distribuer une zone voisine.
    window.NPAtlasZones ||= Object.create(null);
    function mountNorth(){
      root.dataset.north='open';
    }
    function prepareInspection(){
      // L'unique réponse administrative est déjà chargée dans cette fenêtre.
      // Aucun événement de campagne, aucune confirmation de découverte.
      north=window.NPAtlasNorth;
      mountNorth();
      for(const id of [...identifiers,...siteKeys])discovered.set(id,source(id));
      root.dataset.sites=siteKeys.join(' ');
      root.dataset.zones=identifiers.join(' ');
      skies='clear';
      const title='Régions et lieux';
      get('.np-at-head strong').textContent=title;
      regionToggle.title=title;
      regionToggle.setAttribute('aria-label',title);
      makeDirectory();
    }
    function forgetScene(key){
      if(key==='north')delete window.NPAtlasNorth;
      else delete window.NPAtlasZones[key];
    }
    function restoreFog(){
      const removed=allKnown().filter(key=>!permitted.has(zoneOf(key)));
      if(requestedVisit&&!permitted.has(zoneOf(requestedVisit)))requestedVisit=null;
      if(!removed.length)return;
      // Abandonner le parcours avant de retirer la géométrie et les repères.
      stopTour(false);
      endDiscovery();
      pauseFlight();
      for(const key of removed){
        sound?.conceal(zoneOf(key));
        if(key==='north'){
          north=null;
          action('north')?.remove();
          delete root.dataset.north;
        }else{
          discovered.delete(key);
          sitePins.get(key)?.remove();
          sitePins.delete(key);
        }
        forgetScene(key);
      }
      root.dataset.sites=siteKeys.filter(id=>discovered.has(id)).join(' ');
      root.dataset.zones=identifiers.filter(id=>discovered.has(id)).join(' ');
      // Reconstituer le terrain public : la géométrie, les sentiers et les
      // limites du dézoom dépendent de toutes les scènes encore autorisées.
      const rebuild=!!model;
      if(rebuild){
        cancelAnimationFrame(frame);
        frame=last=0;
        model.dispose();model=null;
      }
      openDirectory(false);
      openClock(false);forecast.replaceChildren();
      openSearch(false);matches=[];query.value='';list.replaceChildren();
      reel.querySelector('strong').textContent='';
      if(removed.includes(active)||panorama||target.free){
        if(north||discovered.size)visit('world');
        else overview();
      }
      makeDirectory();
      if(rebuild)initModel();
    }
    function loadRegion(key,firstVisit) {
      if(!permitted.has(zoneOf(key)))return Promise.resolve();
      if(known(key))return Promise.resolve();
      if(pending.has(key))return pending.get(key);
      const isNorth=key==='north';
      const task=(async()=>{
        const region=await loadScene(zoneOf(key));
        // Une réponse lancée avant la correction ne doit pas rouvrir le lieu.
        if(!permitted.has(zoneOf(key))){forgetScene(key);return;}
        if(!root.isConnected)return;
        if(isNorth){
          model?.extend(region);north=region;
          mountNorth();
        }else{
          if(key==='z5'&&!north)return;
          model?.attach(key,region);discovered.set(key,region);
          if(isSite(key))root.dataset.sites=siteKeys.filter(id=>discovered.has(id)).join(' ');
          else root.dataset.zones=identifiers.filter(id=>discovered.has(id)).join(' ');
        }
        root.dispatchEvent(new CustomEvent('np:region-ready',{detail:{zone:zoneOf(key)}}));
        makeDirectory();
        bulletin();
        if(!search.hidden) results();
        if(requestedVisit===key)visitRequested();
        else if(firstVisit&&!requestedVisit&&visible&&!document.hidden&&search.hidden&&modes.hidden&&directory.hidden&&
          !routes&&!film&&!chosen&&model&&motion&&!reduceMotion) playDiscovery(key);
        else if(model) unveil(model,key,1);
        if(tour)tour.refresh=true;
        refresh();
      })().catch(()=>{
        // Une scène interrompue sera redemandée lors de la prochaine synchronisation.
      }).finally(()=>pending.delete(key));
      pending.set(key,task);
      return task;
    }
    function syncCentral(ids,live){
      const added=ids.filter(id=>!regions[id]),removed=central.filter(id=>!ids.includes(id));
      if(!added.length&&!removed.length)return;
      const wasFree=search.hidden&&directory.hidden&&!tour&&!routes&&!film&&!chosen;
      // Ne pas laisser un trajet ou un survol actif pointer sous la brume.
      stopTour(false);
      endDiscovery();
      if(routes||removed.length)clearRoute();
      for(const key of removed)sound?.conceal(key);
      selectCentral(ids);
      model?.setCentral(central);
      root.dataset.central=central.join(' ');
      // Actualiser seulement les éléments qui dépendent des régions. Le canevas,
      // le plein écran, la caméra et le lecteur audio restent en place.
      const next=document.createElement('template');
      next.innerHTML=markup(regions,visiblePlaces,edgeIds);
      const pick=s=>next.content.querySelector(s);
      for(const pin of [...pins,...points])pin.remove();
      pins=[...next.content.querySelectorAll('.np-at-pin')];
      points=[...next.content.querySelectorAll('[data-place]')];
      pinsLayer.append(...pins,...points);
      lines=[...next.content.querySelectorAll('.np-at-lines path')];
      get('.np-at-lines').replaceChildren(...lines);
      for(const select of [from,via,to]){
        const fresh=pick('[data-point="'+select.dataset.point+'"]');
        select.replaceChildren(...fresh.children);
      }
      if(lastPosition){
        positionStamp='';
        displayPosition(lastPosition);
      }
      matches=[];list.replaceChildren();query.value='';
      openSearch(false);openDirectory(false);
      info.replaceChildren();info.hidden=true;chosen=null;
      reel.querySelector('strong').textContent='';
      makeDirectory();
      if(!live||routes||removed.includes(active)||confined()||active==='foret'&&added.length)overview();
      else updateView();
      size();
      if(requestedVisit&&regions[requestedVisit])visitRequested();
      else if(live&&added.length&&wasFree&&visible&&!document.hidden&&model&&motion&&!reduceMotion)
        playDiscovery(added[0]);
      if(immersive)activity();
    }
    root.addEventListener('np:discovery',async ({detail})=>{
      if(inspection||!/^https?:$/.test(location.protocol)||typeof detail?.discovered!=='boolean')return;
      if(regionalFog&&(!Array.isArray(detail.central)||!detail.central.includes('foret')))return;
      const live=synchronized;
      synchronized=true;
      const ids=regionalFog?(detail.removeOnly?central:homeRegions).filter(key=>detail.central.includes(key)):homeRegions;
      const open=new Set([...ids,...(detail.discovered?['nord']:[]),
        ...identifiers.filter(id=>detail.zones?.includes(id)),...siteKeys.filter(id=>detail.sites?.includes(id))]);
      for(const id of open)if(prerequisites(id).some(p=>!open.has(p)))open.delete(id);
      permitted=open;
      restoreFog();
      syncCentral(ids,live&&!detail.removeOnly);
      for(const m of marches){
        const level=detail.progress?.[m.key];
        m.level=prerequisites(m.key).every(p=>open.has(p))&&(level===1||level===2)&&!known(nameOf(m.key))&&
          (m.key!=='z5'||detail.discovered)?level:0;
        if(!live||!m.level)m.value=m.level*.5;
      }
      if(model&&!motion)trace(0);
      refresh();
      if(detail.removeOnly)return;
      const tasks=new Map();
      for(const id of open){
        if(isCentral(id))continue;
        const parents=prerequisites(id).filter(p=>!isCentral(p));
        tasks.set(id,Promise.all(parents.map(p=>tasks.get(p))).then(()=>{
          if(parents.every(p=>known(nameOf(p))))return loadRegion(nameOf(id),live);
        }));
      }
    });
    root.addEventListener('np:scout',({detail})=>{
      if(prerequisites(detail?.zone).some(key=>!permitted.has(key)))return;
      const m=marches.find(m=>m.key===detail?.zone);
      if(!m||known(nameOf(m.key))||!model||film)return;
      m.points=trailFor(m.key);
      const [x,z,u,v]=m.points;
      const fraction=m.level*.27;
      openSearch(false);openClock(false);overview();move(0,0);
      orient(bearing(m.points),38);
      aim(.5+blend(x,u,fraction)/160,.5+blend(z,v,fraction)/112,w<620?2.45:2.1);
      view.focus({preventScroll:true});
    });
    const pinsLayer=get('.np-at-pins'),mast=get('.np-at-mast'),dock=get('.np-at-dock');
    let pins=all('.np-at-pin'), points=all('[data-place]'), lines=all('.np-at-lines path');
    let titleOffsets=[];
    const marker=get('[data-player-marker]'), locator=get('.np-at-position'), locate=action('locate');
    const locationLabel=get('[data-position-label]'), locationCaption=locate.querySelector('small');
    let playerPlace=null, positionStamp='', tracking=false;
    function locatePlayer() {
      if (!playerPlace) return;
      manual();
      const {x,y,region}=playerPlace;
      if (!routes) {
        preview=false;fromWorld=panorama;
        active=region;
        chosen=null;
        updateView();
      }
      aim(x/1000,y/1000,Math.max(2.45,target.z));
      tracking=true;
    }
    let lastPosition;
    root.addEventListener('np:position',({detail})=>displayPosition(detail));
    function displayPosition(detail){
      lastPosition=detail;
      const {state,position:fix}=detail;
      const next=visiblePlaces.find(p=>p.key===fix?.key) || null;
      const signature=[state,next?.key,fix?.at].join('|');
      if (signature===positionStamp) return;
      positionStamp=signature;
      const changed=next!==playerPlace;
      playerPlace=next;
      locator.hidden=state==='hidden'||(central.length<homeRegions.length&&!next);
      locate.disabled=!next;
      const date=next ? new Date(fix.at).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'}) : '';
      locationCaption.textContent=state==='offline'?'Hors ligne':next?'Dernière position RP':'Ma position';
      locationLabel.textContent=next?.name || ({hidden:'',loading:'Recherche…',offline:'Indisponible',empty:'Lieu inconnu'}[state] ?? 'Indisponible');
      locate.title=next ? 'Recentrer sur '+next.name+' · '+date : state==='empty' ?
        'Aucune présence RP confirmée dans un lieu de la carte.' : '';
      if (next) locate.setAttribute('aria-label','Recentrer sur ma dernière position RP, '+next.name+', le '+date);
      else locate.removeAttribute('aria-label');
      if (!next) { marker.hidden=true; tracking=false; }
      else if (changed && tracking) locatePlayer();
      if (changed) refresh();
    }
    const from=get('[data-point="from"]'), to=get('[data-point="to"]');
    const via=get('[data-point="via"]');
    const flight=get('.np-at-flight'), progress=get('[data-progress]'), caption=get('.np-at-flight span');
    const search=get('.np-at-search'), query=search.querySelector('input'), list=search.querySelector('ul');
    let matches=[], cursor=0;
    const journey=get('.np-at-journey'), directions=get('.np-at-directions');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let reduceMotion=reduced.matches;
    let active='', chosen=null, routes=false, path=[];
    let preview=false,fromWorld=false;
    let route=null, track=[], distances=[], steps=[], fraction=0, playing=false, fitted=false;
    let elapsed=0, presented=0, motion=!reduceMotion;
    const skyControls=get('.np-at-clock');
    const clock=action('clock'), dial=get('.np-at-clock time'), modes=get('.np-at-sky-panel');
    const seasonChoice=get('[data-season-choice]'), forecast=get('.np-at-forecast');
    let skies='auto',nextBulletin=0,pausedAt=0;
    // L’aperçu du ciel appartient uniquement au document privé Atlas complet.
    if(!inspection)skyControls.remove();
    function bulletin(){
      if(modes.hidden||!window.NPAtlasMeteo)return;
      const now=Date.now(),season=seasonChoice.value;
      nextBulletin=now+10000;
      const keys=[...Object.keys(regions),...allKnown().filter(key=>!isSite(key))];
      const current=keys.map(key=>window.NPAtlasMeteo.sample(key,pausedAt||now,season,skies));
      const local=season!=='auto'||skies!=='auto';
      const title=document.createElement('strong');
      title.textContent=current[0].seasonLabel+' · '+(local?'Aperçu local':'Météo du monde');
      const rows=keys.map((key,i)=>{
        const row=document.createElement('div'), label=document.createElement('span');
        label.textContent=current[i].label;
        row.append((regions[key]||known(key)).name,label);
        return row;
      });
      forecast.replaceChildren(title,...rows);
      action('live-weather').hidden=!local;
    }
    function applyClimate(){
      for(const b of all('[data-weather-choice]')) b.setAttribute('aria-pressed',String(b.dataset.weatherChoice===skies));
      model?.setClimate(seasonChoice.value,skies,!motion||reduceMotion,pausedAt);
      bulletin(); refresh();
    }
    if(inspection)seasonChoice.addEventListener('change',applyClimate);
    modes.addEventListener('click',event=>{
      if(!inspection)return;
      const choice=event.target.closest('[data-weather-choice]');
      if(choice){skies=choice.dataset.weatherChoice;applyClimate();}
    });
    let cycle='auto',hour=16.5,night=0,dusk=0,transition=null;
    function openClock(open) {
      if(open&&!inspection)return;
      modes.hidden=!open;
      if(open){
        openSearch(false);openDirectory(false);
        bulletin();
      }
      clock.setAttribute('aria-expanded',String(open));
    }
    function chooseLight(mode) {
      if(!inspection)return;
      cycle=mode;
      const goal=mode==='night'?0:12;
      transition=null;
      if (mode!=='auto') {
        if (motion&&!reduceMotion) {
          const delta=(goal-hour+36)%24-12;
          transition={start:hour,delta,goal,age:0};
        } else hour=goal;
      }
      for(const b of modes.querySelector('.np-at-light').children) b.setAttribute('aria-pressed',String(b.dataset.action===mode));
      updateLight(0);
      refresh();
    }
    function updateLight(dt) {
      // Un jour fictif en 120 s. Seul le temps visible de l’atlas compte.
      if (transition) {
        const {start,goal,delta}=transition;
        const u=Math.min(1,(transition.age+=dt)/820);
        hour=(24+start+delta*u*u*(3-2*u))%24;
        if (u===1||!motion) { hour=goal; transition=null; }
      } else if (motion&&cycle==='auto') hour=(hour+dt/5000)%24;
      const sun=Math.cos((hour-12)*Math.PI/12);
      const n=limit((.19-sun)/.67,0,1);
      night=n*n*(3-2*n);
      dusk=Math.exp(-Math.pow((sun-.025)/.23,2));
      model?.setLight(night,dusk);
      const minutes=Math.floor(hour*60);
      const label=String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
      if(dial.textContent!==label) dial.textContent=label;
      const phase=night>.5?'night':'day';
      if(clock.dataset.phase!==phase) {
        clock.dataset.phase=phase;
        clock.querySelector('path').setAttribute('d',glyphs[phase]);
      }
      root.dataset.cycle=cycle;
      root.dataset.hour=hour.toFixed(5);
      root.dataset.night=night.toFixed(4);
    }
    let visible=false, w=0,h=0, frame=0, last=0, animated=0, dirty=true;
    const camera={x:0,y:0,z:1,world:0,horizon:0,dx:0,dy:0,angle:-7,pitch:42,free:0,span:1,minSpan:1,lift:0};
    const target={...camera};
    let steady=false;
    const move=(x,y)=>{ target.dx=x; target.dy=y; wake(); };
    function wake() {
      if (model && visible && !frame && !document.hidden) frame=requestAnimationFrame(tick);
    }
    function refresh() { dirty=true; wake(); }
    function setMotion(enabled) {
      if(!enabled){stopTour();endDiscovery();}
      motion=enabled;
      pausedAt=motion?0:Date.now();
      applyClimate();
      const b=action('motion');
      b.setAttribute('aria-pressed',String(motion));
      b.innerHTML=icon(motion?'pause':'play');
      b.title=motion?'Suspendre les animations':'Animer le paysage';
      root.dataset.motion=String(motion);
      if (!motion) {
        // Le temps peut avoir progressé entre deux dessins limités à 30 i/s.
        // Figer la dernière image effectivement rendue dès la pression.
        elapsed=presented;
        move(0,0); pauseFlight();
      }
      last=0; refresh();
    }
    function syncMotion(){
      if(reduceMotion===reduced.matches)return;
      reduceMotion=reduced.matches;
      setMotion(!reduceMotion);
    }
    reduced.addEventListener('change',syncMotion);
    function orient(angle,pitch) {
      target.angle=angle; target.pitch=limit(pitch,23,80);
      root.dataset.angle=target.angle.toFixed(1);
      root.dataset.pitch=target.pitch.toFixed(1);
      refresh();
    }
    function unavailable(message) {
      sound?.visible(false);
      endDiscovery();
      clearTimeout(idleTimer);
      stopTour(false);
      setImmersion(false);
      if(playing) pauseFlight();
      cancelAnimationFrame(frame);
      frame=last=0;
      model?.dispose();
      model=null;
      root.dataset.engine='unavailable';
      delete root.dataset.threeRevision;
      status.textContent=message;
      retry.hidden=false;
    }
    async function initModel(){
      if(starting||model) return;
      starting=true;
      const focusAfterRetry=document.activeElement===retry;
      retry.hidden=true;
      delete root.dataset.engine;
      status.textContent='Chargement de la carte 3D…';
      try {
        await loadModel();
        if(!root.isConnected) return;
        model=window.NPAtlas3D.create(modelCanvas,places,edges,central);
        if(!model) {
          unavailable('La carte 3D nécessite WebGL. Vérifie que l’accélération graphique est activée dans ton navigateur.');
          return;
        }
        if(inspection&&!north)prepareInspection();
        if(north){model.extend(north);unveil(model,'north',1);}
        for(const [key,region] of discovered){model.attach(key,region);unveil(model,key,1);}
        trace(0);
        root.dataset.engine='three';
        sound?.visible(visible);
        if(root.dataset.wide==='true'&&!immersive)activity();
        applyClimate();
        root.dataset.threeRevision=model.revision;
        if(inspection)visit('world');
        size();
        if(w && h) {updateLight(0);paint();}
        if(immersive)startTour();
        if(routes) itinerary();
        if(focusAfterRetry) view.focus({preventScroll:true});
        root.dispatchEvent(new Event('np:atlas-ready'));
      } catch {
        unavailable('Impossible de charger la carte 3D. Vérifie ta connexion et réessaie.');
      } finally { starting=false; }
    }
    modelCanvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault();
      unavailable('Le rendu 3D a été interrompu. La carte reprendra dès que WebGL sera disponible.');
    });
    modelCanvas.addEventListener('webglcontextrestored',initModel);
    function size() {
      w=view.clientWidth; h=view.clientHeight;
      if(h) root.style.setProperty('--scene-height',h+'px');
      if (!w || !h) return;
      titleOffsets=pins.map(pin=>10+(parseFloat(getComputedStyle(pin).marginTop)||0));
      if (!confined() && !active && !target.free && target.z===1) { target.x=.5; target.y=.5; }
      if(!tour){constrain(target);Object.assign(camera,target);}
      if(fitted&&model) {
        model.draw(camera,w,h,elapsed*.001);
        fitRoute();
      }
      refresh();
    }
    function constrain(c) {
      if (!w || !h) return;
      if(confined()){
        c.x=limit(c.x,.405,.793);
        c.y=limit(c.y,.28,.635);
        return;
      }
      const margin=c.free?0:.5*Math.max(0,1.3-c.z)/.3;
      // Les bornes des terres non découvertes ne sont jamais ajoutées à la caméra.
      let left=0,right=1,top=north?-1.11:0,bottom=1;
      for(const {origin:[x,,z]} of discovered.values()){
        left=Math.min(left,.5+(x-41)/160);
        right=Math.max(right,.5+(x+41)/160);
        top=Math.min(top,.5+(z-30)/112);
        bottom=Math.max(bottom,.5+(z+30)/112);
      }
      const bound=v=>.5+(v-.5)*(1-2*margin);
      c.x=limit(c.x,bound(left),bound(right));c.y=limit(c.y,bound(top),bound(bottom));
    }
    function aim(x,y,z,horizon=0,pose=null) {
      tracking=false;
      if(pose)Object.assign(target,pose);
      else {target.free=0;target.world=panorama?1:0;}
      target.x=x; target.y=y; target.z=limit(z,1,4.5);
      target.horizon=limit(Math.round(horizon*10000)/10000,0,1);
      constrain(target);
      root.dataset.zoom=target.z.toFixed(2);
      root.dataset.horizon=String(target.horizon);
      const out=action('zoom-out'), inside=action('zoom-in');
      const far=target.horizon===1 || (routes&&target.z===1);
      if((far && document.activeElement===out) || (target.z===4.5 && document.activeElement===inside))
        view.focus({preventScroll:true});
      out.disabled=far;
      inside.disabled=target.z===4.5;
      refresh();
    }
    function position(el,x,y) {
      el.style.transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) translate(-50%,-50%)';
    }
    function regionAnchor(key){
      const [x,y,z]=centralScenes[key]?.origin||known(key)?.origin||(key==='north'?[5,1.4,-121]:[0,3,0]);
      return model.worldPoint(x,y+3,z);
    }
    // Le point visé reste sous la molette ou entre les doigts. Un déplacement
    // libre ou les boutons du clavier ramènent la lecture au centre de la vue.
    let focusX=.5,focusY=.5,hoverRegion='';
    const fade=(a,b,t)=>{
      const k=limit((t-a)/(b-a),0,1);
      return k*k*(3-2*k);
    };
    function reading(){
      const x=w*focusX,y=h*focusY;
      const radius=Math.min(w,h)*.52;
      const distance=(u,v)=>Math.hypot(u-x,v-y)/radius;
      const free=!routes&&(panorama||preview||!active);
      const zoom=panorama?model.mapZoom:camera.z;
      const near=!free?1:panorama?fade(2,3.55,zoom):preview?fade(2.16,3.1,zoom):fade(1.04,1.75,zoom);
      const detail=fade(145,38,model.span);
      let region=free||routes||isSite(active)?'':zoneOf(active);
      let best=.84;
      // Chercher dans la projection des seuls lieux autorisés, y compris les
      // petites scènes éloignées du centre de leur région.
      if(free&&near>0){
        // Au centre d'un secteur, un lieu voisin sur l'autre rive ne doit
        // pas voler la priorité au nom de la région que l'on vise.
        let parentKey='',parentDistance=.55;
        if(panorama)for(const pin of worldPins){
          const key=pin.dataset.worldPlace;
          const d=distance(...regionAnchor(key));
          if(d<parentDistance){parentDistance=d;parentKey=zoneOf(key);}
        }
        function consider(parent,u,v){
          const d=distance(u,v);
          if(parentKey&&parent!==parentKey&&d+.06>=parentDistance)return;
          if(d<best){best=d;region=parent;}
        }
        for(const p of visiblePlaces)consider(p.region,...model.project(p.x,p.y));
        for(const key of sitePins.keys()){
          const {origin:[u,j,v],scale=1}=known(key);
          consider(siteParents[key],...model.worldPoint(u,j+3*scale,v));
        }
      }
      return {distance,free,zoom,near,detail,region};
    }
    function ink(pin,value){
      const amount=limit(value,0,1);
      pin.style.setProperty('--ink',amount.toFixed(2));
      pin.toggleAttribute('data-named',amount>.28);
    }
    function showWorldNames(here,lens){
      if(!panorama){
        for(const pin of worldPins)pin.hidden=true;
        return;
      }
      const top=Math.min(h*.25,mast.offsetTop+mast.offsetHeight+6),bottom=dock.offsetTop-5;
      const {zoom,near,distance,region}=lens;
      const anchors=worldPins.map(pin=>{
        const [x,y]=regionAnchor(pin.dataset.worldPlace);
        return {pin,x,y,d:distance(x,y)};
      });
      const visible=anchors.filter(p=>{
        p.pin.hidden=p.x<0||p.x>w||p.y<0||p.y>h;
        return !p.pin.hidden;
      }).sort((a,b)=>a.d-b.d);
      const boxes=lens.reserved=[];
      if(here)boxes.push({x:here[0],y:here[1]-17,a:17,b:23});
      // Un seul titre de région à la fois, puis les mini-zones de cette région.
      const strength=fade(1.02,1.59,zoom)*(region?fade(.70,.20,near):1);
      const hover=visible.find(p=>p.pin.dataset.worldPlace===hoverRegion)
        ||visible.find(p=>p.pin.matches(':focus-visible'));
      const target=hover||(region?visible.find(p=>zoneOf(p.pin.dataset.worldPlace)===region):visible[0]);
      for(const p of visible){
        const {pin,x,y,d}=p;
        p.amount=p!==target?0:hover&&(!region||near<.20)?1:strength*fade(.86,.25,d);
        // Éviter qu’un bouton transparent intercepte un clic sur son voisin.
        // Le reste du terrain garde une portée tactile de 48 px (selectTerrain).
        let size=28;
        for(const q of visible)if(q!==p)size=Math.min(size,Math.max(Math.abs(q.x-x),Math.abs(q.y-y)));
        pin.style.setProperty('--hit',Math.max(4,Math.floor(size))+'px');
        pin.toggleAttribute('data-detail',!!region&&near>.55);
        pin.inert=!!region&&near>.55;
        position(pin,x,y);
      }
      // Le texte se décale au besoin. La cible de clic reste sur le terrain.
      if(target?.amount>.01){
        const {pin,x,y}=target;
        const a=pin.lastElementChild.offsetWidth*.5,b=pin.lastElementChild.offsetHeight*.5;
        const u=limit(x,a+6,w-a-6);
        const v=[y+20,y-22,y+45,y-47].find(v=>v>=top+b&&v<=bottom-b&&
          !boxes.some(r=>Math.abs(u-r.x)<a+r.a+8&&Math.abs(v-r.y)<b+r.b+7));
        if(v===undefined)target.amount=0;
        else{
          boxes.push({x:u,y:v,a,b});
          pin.style.setProperty('--offset',(u-x)+'px');
          pin.style.setProperty('--rise',(v-y)+'px');
        }
      }
      for(const p of visible)ink(p.pin,p.amount);
    }
    // Poser les repères d'une seule région, puis leurs titres, en réservant
    // les cibles tactiles. Aucun autre secteur ne vient peupler le zoom.
    function localNames(items,here,lens){
      const {region,near,free,distance,detail}=lens;
      for(const [key,pin] of sitePins){
        if(!region||siteParents[key]!==region){pin.hidden=true;continue;}
        const {origin:[u,j,v],scale=1}=known(key);
        const [px,py]=model.worldPoint(u,j+3*scale,v);
        if(px<0||px>w||py<0||py>h){pin.hidden=true;continue;}
        pin.hidden=false;
        items.push({pin,px,py,site:true});
      }
      if(!region)return;
      for(const item of items)item.d=distance(item.px,item.py);
      items.sort((a,b)=>Number(!!b.player)-Number(!!a.player)||a.d-b.d);
      const top=Math.min(h*.38,mast.offsetTop+mast.offsetHeight+6);
      const bottom=(info.hidden?dock:info).offsetTop-6;
      const spots=[],boxes=lens.reserved||[];
      const blocked=(x,y,a,b)=>boxes.some(r=>Math.abs(x-r.x)<a+r.a+3&&Math.abs(y-r.y)<b+r.b+3);
      if(here&&!lens.reserved)boxes.push({x:here[0],y:here[1]-19,a:16,b:23});
      for(const item of items){
        const {pin,px,py,site,player,d}=item;
        const opacity=free?fade(.30,.85,near)*fade(1,.32,d):1;
        pin.style.setProperty('--pin',opacity.toFixed(2));
        pin.inert=opacity<.22;
        if(opacity<.02){
          if(site)pin.hidden=true;
          else pin.dataset.live='no';
          continue;
        }
        const pad=site?22:17;
        let x=px,y=py;
        const fits=()=>x>=pad+1&&x<=w-pad-1&&y>=top+pad*.65&&y<=bottom-pad*.65&&
          !spots.some(p=>Math.abs(x-p.x)<pad+p.pad&&Math.abs(y-p.y)<pad+p.pad);
        if(!player&&!fits()){
          // En cas de chevauchement, raccorder le bouton décalé à son point au sol.
          outer:for(let radius=7;radius<100;radius+=7){
            for(let step=0;step<16;step++){
              x=px+radius*Math.cos(step*Math.PI/8);y=py+radius*Math.sin(step*Math.PI/8);
              if(fits())break outer;
            }
          }
          if(!fits()){
            if(site)pin.hidden=true;
            else {pin.dataset.live='no';pin.inert=true;}
            continue;
          }
        }
        position(pin,x,y);
        pin.style.setProperty('--leader',Math.hypot(px-x,py-y)+'px');
        pin.style.setProperty('--bearing',Math.atan2(py-y,px-x)+'rad');
        spots.push({pin,x,y,pad,player,d});
        boxes.push({x,y,a:pad*.84,b:pad*.84});
      }
      for(const p of spots){
        const label=p.pin.lastElementChild;
        p.a=label.offsetWidth/2;p.b=label.offsetHeight/2;
      }
      let rank=0;
      for(const {pin,x,y,pad,a,b,player,d} of spots){
        const tx=limit(x,a+5,w-a-5),left=x-a-pad-3,right=x+a+pad+3;
        const above=y-b-(player?48:pad+3),below=y+b+pad+3;
        const options=[[tx,above],[tx,below]];
        for(const d of [.58,-.58,1,-1])options.push([x+d*a,above],[x+d*a,below]);
        if(!player)options.push([right,y],[left,y]);
        const ok=options.find(([u,v])=>u>=a+4&&u<=w-a-4&&v>=top+b&&v<=bottom-b&&!blocked(u,v,a,b));
        const [u,v]=ok||[tx,above<top+b&&below<=bottom-b?below:above];
        const priority=player||pin.dataset.spot==='yes';
        const proximity=fade(1.05,.14,d);
        const amount=priority?1:!ok?0:proximity*fade(rank*.33-.22,rank*.33+.48,detail+.32);
        ink(pin,amount);
        pin.classList.toggle('np-at-labelled',amount>.03);
        pin.style.setProperty('--name-x',(u-x)+'px');
        pin.style.setProperty('--name-y',(v-y)+'px');
        if(amount>.03){boxes.push({x:u,y:v,a,b});rank++;}
      }
    }
    function paint() {
      model.draw(camera,w,h,elapsed*.001);
      sound?.update(!motion);
      presented=elapsed;
      compassRose.style.transform='rotate('+camera.angle+'deg)';
      // À cette distance, les repères couvriraient le paysage. Leur choix
      // reste intact et leur projection est recalculée au retour.
      const distant=camera.horizon>.08;
      root.toggleAttribute('data-distant',distant);
      if(pinsLayer.inert!==distant) pinsLayer.inert=distant;
      if(distant) return;
      const overview=(!active||preview)&&!routes&&!panorama;
      const here=playerPlace && model.project(playerPlace.x,playerPlace.y);
      const lens=reading();
      showWorldNames(here,lens);
      const local=[];
      pins.forEach((pin,index)=>{
        pin.hidden=!overview;
        if (!overview) return;
        const [u,v]=model.project(...regions[pin.dataset.region].label);
        const x=preview?limit(u,82,w-122):u;
        const y=preview?limit(v,90,h-138):camera.z<=1.05?Math.min(v,h-119-titleOffsets[index]):v;
        const strength=(preview?1:.8)*(lens.region?fade(.48,.08,lens.near):1);
        pin.style.opacity=strength.toFixed(2);
        position(pin,x,y);
        pin.style.setProperty('--shift',limit(x,w<540?64:82,w-(w<540?64:82))-x+'px');
        // Réserver la place de la silhouette sans changer les coordonnées du lieu.
        // Les titres restent actionnables et suivent la rotation de la maquette.
        let lift=0;
        const titleTop=y+titleOffsets[index];
        if (here && Math.abs(here[0]-x)<(w<620?81:132)) {
          const delta=here[1]-titleTop;
          if (delta>=-14 && delta<=(w<620?58:86)) {
            const below=here[1]+18;
            lift=(below<h-(w<620?141:80) ? below : here[1]-(w<620?61:85))-titleTop;
          }
        }
        pin.style.setProperty('--np-title-shift',lift+'px');
        pin.inert=strength<.35||x<0||x>w||y<0||y>h;
      });
      // Les itinéraires donnent la priorité aux haltes du trajet.
      const labels=[];
      const labelHalf=p=>Math.min(75,p.name.length*3.1+9);
      const above=here && here[1]>h-188 && here[1]>192;
      if (routes&&here) {
        const [x,y]=here;
        labels.push({x,y,half:16},{x,y:y+26,half:16});
      }
      points.forEach((point,index)=>{
        const p=visiblePlaces[index],i=p.id,[x,y]=model.project(p.x,p.y);
        position(point,x,y);
        if (p===playerPlace) {
          marker.hidden=!Number.isFinite(x+y)||x<0||x>w||y<0||y>h;
          if (!marker.hidden) position(marker,x,y);
        }
        const outside=x<2||x>w-2||y<2||y>h-2;
        const important=path.includes(i)||chosen===i;
        const eligible=!outside&&(routes||p.region===lens.region);
        point.inert=!eligible;
        point.dataset.live=eligible?'yes':'no';
        point.dataset.spot=important?'yes':'no';
        if(!routes){
          if(eligible){
            const item={pin:point,px:x,py:y,player:p===playerPlace};
            if(item.player||important)local.unshift(item);else local.push(item);
          }
          return;
        }
        const enoughRoom=y>94 && y<h-(info.hidden?40:76) && x>47 && x<w-48;
        let show=p!==playerPlace&&eligible&&enoughRoom&&(important||camera.z>1.8);
        if(w<620 && camera.z<1.6) show=false;
        const half=labelHalf(p);
        if (show && labels.some(l=>Math.abs(x-l.x)<l.half+half && Math.abs(y-l.y)<33)) show=false;
        if (show) labels.push({x,y,half});
        if (p===playerPlace) point.dataset.playerLabel=above?'above':'below';
        else point.removeAttribute('data-player-label');
        point.classList.toggle('np-at-labelled',show);
        point.style.setProperty('--shift',limit(x,half+6,w-half-6)-x+'px');
      });
      localNames(local,here,lens);
      lines.forEach((line,index)=>{
        const i=edgeIds[index];
        const [a,b]=edges[i];
        const show=routes||!preview&&!panorama&&places[a].region===active&&places[b].region===active;
        line.style.display=show?'':'none';
        if(!show)return;
        const lit=route?.legs.some(l=>l.from===a&&l.to===b || l.from===b&&l.to===a)??false;
        const segments=model.paths[i];
        const coords=segments.filter((p,k)=>!(k%3)||k===segments.length-1)
          .map(p=>model.project(...p,.58).map(f=>f.toFixed(1)).join(' '));
        line.setAttribute('d','M'+coords.join('L'));
        line.classList.toggle('np-at-lit',lit);
      });
    }
    function viewed(key){
      if(inspection)return;
      root.dispatchEvent(new CustomEvent('np:discovery-viewed',{bubbles:true,detail:{zone:zoneOf(key)}}));
    }
    function playDiscovery(key){
      if((!known(key)&&!regions[key])||film||!model)return;
      if(immersive)activity();
      openClock(false);openSearch(false);openDirectory(false);
      if(key==='north'&&active===key)active='';
      visit(key); move(0,0);
      if(!motion||reduceMotion){
        unveil(model,key,1);Object.assign(camera,target);refresh();
        view.focus({preventScroll:true});viewed(key);return;
      }
      // Le passage dans la brume se fait dans la scène 3D de la campagne.
      // Rejouer ne modifie que la visibilité du relief sur ce navigateur.
      film={key,age:0,pose:{...target},amount:0,theme:window.NPAtlasAudio?.themeFor(zoneOf(key))};
      unveil(model,key,0);
      sound?.cinema(true);
      root.dataset.cinematic=key;
      reel.querySelector('strong').textContent=(regions[key]||known(key)).name;
      intro(0);
      reel.hidden=false;
      reel.style.setProperty('--fade',0);
      if(document.activeElement===document.body||root.contains(document.activeElement))skip.focus({preventScroll:true});
      refresh();
    }
    function endDiscovery(watched=false){
      if(!film)return;
      const key=film.key;
      if(model)unveil(model,key,1);
      Object.assign(camera,film.pose); Object.assign(target,film.pose);
      film=null;
      sound?.cinema(false);
      delete root.dataset.cinematic;
      const focus=reel.contains(document.activeElement);
      reel.hidden=true;
      if(focus)view.focus({preventScroll:true});
      if(root.dataset.wide==='true')activity();
      refresh();
      if(watched)viewed(key);
    }
    function flyIn(dt){
      const u=Math.min(1,(film.age+=dt)/duration);
      film.amount=discoveryFrame(model,film.key,film.pose,camera,u);
      intro(u);
      reel.style.setProperty('--fade',ramp(u,.555,.71)*(1-ramp(u,.89,1)));
      if(u===1)endDiscovery(true);
    }
    // La carte d’inspection contient aussi les reliefs privés. Seul le modèle
    // RP a une géométrie limitée aux découvertes du groupe, même pour un MJ.
    function startTour(){
      const rig=window.NPAtlasSurvol;
      if(!rig||inspection||!model||!w||!h||!motion||reduceMotion||routes||film||!visible)return;
      const extra=allKnown().filter(key=>permitted.has(zoneOf(key))).map(key=>{
        const scene=known(key);
        return {key,origin:scene.origin||[5,2,-122],scale:scene.scale||1,small:isSite(key)};
      });
      const stops=rig.itinerary(regions,extra);
      const pose=model.navigate(camera,1,0,0,0,0,expanded());
      const initial={...pose,world:camera.world,horizon:camera.horizon,
        angle:camera.angle+camera.dx*2.6,pitch:camera.pitch-camera.dy*2.3};
      tour=rig.create(initial,stops,tour?'':active);
      root.dataset.tour=tour.destination;
    }
    function stopTour(keepView=true){
      if(!tour)return;
      const stopped=tour;
      tour=null;
      delete root.dataset.tour;
      if(!keepView||!model||!w||!h)return;
      // Reprendre à la dernière image affichée, sans relancer de cinématique,
      // valider de visite ou rétablir brutalement l’ancien cadrage.
      const pose=model.navigate(camera,1,0,0,0,0,expanded());
      const far=camera.horizon>.08||pose.span>115||(!expanded()&&pose.z<1.3);
      preview=false;
      active=confined()?'foret':far?(expanded()?'world':''):stopped.nearest(pose).key;
      chosen=null;
      updateView();
      Object.assign(target,camera);
      orient(camera.angle,camera.pitch);
      aim(pose.x,pose.y,pose.z,camera.horizon,pose);
      Object.assign(camera,target);
    }
    function tick(now) {
      frame=0;
      if (!model || !visible || !w || !h || document.hidden) return;
      syncMotion();
      const dt=last?Math.min(200,now-last):16; last=now;
      if(motion) elapsed+=dt;
      if(!modes.hidden&&Date.now()>=nextBulletin)bulletin();
      if(playing) seek(fraction+dt/limit(route.length*108,5000,35000));
      trace(dt);
      updateLight(dt);
      if(film){
        flyIn(dt);
        paint();animated=now;wake();return;
      }
      if(tour){
        if(tour.refresh)startTour();
        // Échantillonner le mouvement au rythme du paysage. Ne pas recalculer
        // les étiquettes invisibles ni les zones cliquables à chaque image.
        if(dirty||now-animated>=33){
          Object.assign(camera,tour.advance((elapsed-presented)*.001));
          if(root.dataset.tour!==tour.destination)root.dataset.tour=tour.destination;
          model.draw(camera,w,h,elapsed*.001);
          sound?.update();
          presented=elapsed;animated=now;dirty=false;
        }
        wake();return;
      }
      let changed=dirty;
      for (const key of Object.keys(camera)) {
        const delta=target[key]-camera[key];
        if (!delta) continue;
        changed=true;
        camera[key]=Math.abs(delta)<.00015 || reduceMotion || steady ? target[key] :
          camera[key]+delta*(1-Math.exp(-dt/(key==='horizon'?162:key.length===2?130:97)));
      }
      if (changed) { constrain(camera); paint(); dirty=false; }
      const advance=motion&&now-animated>=33;
      if (advance && !changed) { model.animate(elapsed*.001); sound?.update();presented=elapsed; }
      if (changed || advance) animated=now;
      if (changed||motion||playing) wake();
    }

    function updateView() {
      focusX=focusY=.5;hoverRegion='';
      if(!routes) clearRoute();
      if(active!=='foret'||!confined())preview=false;
      root.toggleAttribute('data-preview',preview);
      root.dataset.activeRegion=active;
      panorama=active==='world';
      target.world=panorama?1:0;
      openDirectory(false); markDirectory();
      const scope=known(active);
      view.setAttribute('aria-label',scope?scope.description+' '+instructions:instructions);
      action('world')?.setAttribute('aria-pressed',String(panorama));
      root.dataset.routes=String(routes);
      action('routes').setAttribute('aria-pressed',String(routes));
      journey.hidden=!routes;
      heading.innerHTML=((active&&!preview)||routes?tool('back','back','Vue d’ensemble'):'')+
        '<h1>'+(panorama?(inspection?'Atlas complet':'Monde exploré'):scope?scope.name:active?regions[active].name:routes?'Itinéraires':'Atlas du monde')+'</h1>';
      if(isSite(active)){
        const parent=siteParents[active],title=(regions[parent]||known(nameOf(parent))).name;
        action('back').setAttribute('aria-label','Revenir à '+title);
        action('back').title='Revenir à '+title;
      }
      if(inspection)root.dispatchEvent(new Event('np:atlas-selection'));
      info.hidden=true;
      refresh();
    }
    function overview() {
      openSearch(false);
      preview=confined();fromWorld=false;
      active=confined()?'foret':''; routes=false; chosen=null; from.value=to.value=via.value='';
      orient(-7,view.clientWidth<620 ? 54 : 42);
      updateView(); homeView();
    }
    function homeView(zoom,horizon=0){
      const narrow=view.clientWidth<620;
      if(confined())aim(narrow?.552:.582,.464,zoom??(narrow?2.16:1.55),horizon);
      else aim(.5,.5,zoom??1,horizon);
    }
    function enterRegion(key) {
      const r=regions[key];
      if(!r)return;
      preview=false;fromWorld=panorama||isSite(active)&&fromWorld;
      active=key; chosen=null; routes=false; path=[];
      updateView();
      move(0,0);
      if(fitSites(key,[(r.center[0]-500)*.16,4,(r.center[1]-500)*.112]))return;
      orient(-7,w<620?54:42);
      const scale=w<560?2.54:r.scale*1.1;
      aim(r.center[0]/1000,r.center[1]/1000,scale);
    }
    function visit(key){
      if(key==='home')return overview();
      if(regions[key])return enterRegion(key);
      if(key==='north'){if(active!=='north')visitNorth();return;}
      if(key!=='world'&&!known(key))return;
      if(!isSite(key))fromWorld=panorama||isSite(active)&&fromWorld;
      active=key; chosen=null; routes=false;
      updateView();move(0,0);
      if(panorama){orient(0,54);aim(.5,.5,1);return;}
      frameRegion(key);
    }
    function frameRegion(key){
      const pose=landing(key,known(key),w);
      if(!isSite(key)&&fitSites(key,known(key).origin||[5,2,-121]))return;
      orient(pose.angle,pose.pitch);aim(pose.x,pose.y,pose.z);
    }
    function fitSites(key,origin){
      if(!model||!w||!h)return false;
      const sites=siteGroups[zoneOf(key)].filter(known);
      const local=visiblePlaces.filter(p=>p.region===key);
      if(!sites.length&&!local.length)return false;
      if(!sites.length&&!regionalFog)return false;
      const angle=-7,pitch=w<620?54:45;
      const pose=model.fitSites(origin,sites,angle,pitch,local);
      if(!camera.free&&!camera.horizon)Object.assign(camera,model.navigate(camera,1,0,0,0,0,true));
      move(0,0);orient(angle,pitch);aim(pose.x,pose.y,pose.z,0,pose);
      return true;
    }
    function visitNorth() {
      if(!north) return;
      if(active==='north') return overview();
      fromWorld=panorama||isSite(active)&&fromWorld;
      active='north'; chosen=null; routes=false; path=[];
      updateView();frameRegion('north');
    }
    // Le survol suit la longueur des sentiers. Il ne modifie jamais la position RP.
    function flightState(state) {
      playing=state==='playing';
      root.dataset.flight=state;
      const title=playing?'Suspendre le survol':state==='paused'&&fraction<1?'Reprendre le survol':'Survoler le trajet';
      const b=action('fly');
      b.innerHTML=icon(playing?'pause':state==='paused'?'play':'fly');
      b.title=title; b.setAttribute('aria-label',title);
      if (state==='idle') {
        caption.textContent=title;
        progress.removeAttribute('aria-valuetext');
        progress.value=fraction=0;
        for (const step of steps) step.button.removeAttribute('aria-current');
      }
    }
    function pauseFlight() {
      if(playing) flightState('paused');
    }
    function manual() {
      pauseFlight(); fitted=false;
    }
    function clearRoute() {
      flightState('idle');
      path=[]; route=null; track=[]; steps=[]; distances=[]; fitted=false;
      flight.hidden=true;
      model?.trail([]);
    }
    function fitRoute() {
      if(!model || !track.length) return;
      flightState('idle');
      if(!immersive) model.trail(track);
      const top=w<620?(locator.hidden?98:128):158;
      const c=model.fit(track,{top,bottom:w<620?128:91});
      move(0,0);
      orient(c.angle,c.pitch);
      aim(c.x,c.y,c.z);
      fitted=true;
    }
    function seek(value) {
      if (!track.length || !model) return;
      fitted=false;
      fraction=limit(value,0,1);
      const d=route.length*fraction;
      let i=1;
      while(i<distances.length-1 && distances[i]<d) i++;
      const part=limit((d-distances[i-1])/(distances[i]-distances[i-1]||1),0,1);
      const [x,y]=track[i-1], [u,v]=track[i];
      aim((x+(u-x)*part)/1000,(y+(v-y)*part)/1000,w<620?2.45:3.34);
      if(!immersive) model.trail(track,fraction);
      progress.value=Math.round(fraction*1000);
      const current=steps.findLastIndex(s=>s.at<=d+.0001);
      const title=places[path[current]].name+(current<path.length-1?' → '+places[path[current+1]].name:'');
      if(caption.textContent!==title) {
        caption.textContent=title;
        progress.setAttribute('aria-valuetext',title);
        steps.forEach(({button},j)=>{
          if(current===j) button.setAttribute('aria-current','step');
          else button.removeAttribute('aria-current');
        });
      }
      if(fraction===1) pauseFlight();
    }
    function fly() {
      if(playing) return pauseFlight();
      if(!track.length) return;
      flightState('playing');
      move(0,0); orient(-7,w<620?48:32);
      seek(fraction>=1?0:fraction);
      if (root.getBoundingClientRect().top<-10) root.scrollIntoView({block:'start',behavior:'instant'});
      last=0; wake();
    }
    progress.addEventListener('input',()=>{
      flightState('paused');
      seek(+progress.value/1000);
    });
    function itinerary() {
      clearRoute();
      const a=from.value,b=to.value;
      if(a!=='' && b!=='') {
        route=plan(+a,+b,{via:via.value===''?null:+via.value,paths:model?.paths,edgeIds});
        path=route.ids;
      } else path=[a,b].filter(Boolean).map(Number);
      if (path.length>1) {
        let total=0;
        directions.innerHTML='<ol>'+path.map((id,i)=>{
          const leg=route.legs[i-1];
          if(leg) total+=leg.length;
          steps.push({at:total});
          return '<li>'+(i?icon('arrow'):'')+'<button type="button" data-step="'+id+'" data-index="'+i+'">'+places[id].name+'</button>'+
            (leg?.description?'<small>'+leg.description+'</small>':'')+'</li>';
        }).join('')+'</ol>';
        all('[data-step]').forEach((button,i)=>{ steps[i].button=button; });
        track=route.legs.flatMap(({points},i)=>i?points.slice(1):points);
        distances=[0];
        for(let i=1;i<track.length;i++){
          const [u,v]=track[i], [x,y]=track[i-1];
          distances.push(distances[i-1]+Math.hypot((u-x)*.16,(v-y)*.112));
        }
        flight.hidden=false;
        fitRoute();
      } else if(a===b && a!=='') directions.textContent='Ces deux repères désignent le même lieu.';
      else directions.textContent=a===''?'Choisissez un départ sur la carte ou dans la liste.':'Choisissez une arrivée pour tracer le chemin.';
      refresh();
    }
    function openRoutes(origin=playerPlace?.id) {
      active=''; routes=true; chosen=null;
      from.value=origin??''; to.value=via.value='';
      updateView(); itinerary(); homeView();
    }
    const expanded=()=>!routes&&!!(north||discovered.size);
    const atEdge=()=>target.z===1 && (panorama||!expanded());
    function zoom(factor,px,py,dx=0,dy=0) {
      if(!model || !w || !h || (factor===1&&!dx&&!dy)) return;
      focusX=factor===1||px===undefined ? .5 : limit(px/w,0,1);
      focusY=factor===1||py===undefined ? .5 : limit(py/h,0,1);
      hoverRegion='';
      manual();
      // Cinq crans supplémentaires après le cadrage des terres connues.
      // Les rapports successifs d'un pincement s'additionnent en échelle logarithmique.
      if(target.horizon || (factor<1 && atEdge() && !routes)){
        return homeView(1,target.horizon-Math.log(factor)/(5*Math.log(1.38)));
      }
      const wide=expanded();
      // Le bouton + n’a pas de pointeur sur le sol. Rapprocher la caméra du
      // repère choisi, ou du centre habité le plus proche dans le panorama.
      // La molette, le pincement et le double-clic conservent leur ancrage.
      let focus=null;
      if(px===undefined&&factor>1&&!routes&&!tracking){
        if(chosen!=null)focus=places[chosen];
        else if(panorama||!active){
          const keys=panorama?worldPins.map(p=>p.dataset.worldPlace):central;
          const distance=key=>{
            const [x,y]=regionAnchor(key);
            return Math.hypot(x-w/2,y-h/2);
          };
          const nearest=keys.slice().sort((a,b)=>distance(a)-distance(b))[0];
          if(nearest)focus=source(zoneOf(nearest))?.origin||(nearest==='north'?[5,2,-121]:[0,3,0]);
        }else if(regions[active]){
          const [u,v]=regions[active].center;
          const distance=p=>Math.hypot(p.x-u,p.y-v);
          focus=visiblePlaces.filter(p=>p.region===active).sort((a,b)=>distance(a)-distance(b))[0];
        }else if(!isSite(active))focus=known(active)?.origin||[5,2,-121];
      }
      const next=model.navigate(target,factor,px??w/2,py??h/2,dx,dy,wide,focus);
      if(factor<1 && next.z<=1.00001){
        if(confined()){if(!preview&&!routes)return overview();return homeView(1);}
        if(wide)return visit('world');
        if(!routes && active)return overview();
        return aim(.5,.5,1);
      }
      // Interpoler la portée et le centre au même rythme laisse le relief sous
      // le pointeur, y compris au passage d’une région à la vue du monde.
      if(!camera.free && !camera.horizon)Object.assign(camera,model.navigate(camera,1,0,0,0,0,wide));
      aim(next.x,next.y,next.z,0,next);
    }
    function showPlace(id) {
      if (routes) {
        if (!from.value||to.value) { from.value=id; to.value=via.value=''; homeView(); }
        else to.value=id;
        itinerary();
        return;
      }
      const p=places[id]; chosen=id;
      info.innerHTML='<div><strong>'+p.name+'</strong>'+(p.note?'<span>'+p.note+'</span>':'')+'</div>'+
        tool('start','routes','Partir de ce lieu','Partir d’ici')+tool('dismiss','close','Fermer le lieu');
      info.hidden=false; refresh();
    }
    // La recherche ne connaît que les lieux distribués à cette session.
    const normalize=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
      .replace(/[^a-z0-9]+/g,' ').trim();
    function highlight(index) {
      cursor=index;
      const item=list.children[cursor];
      if(!matches.length || !item) return query.removeAttribute('aria-activedescendant');
      Array.from(list.children).forEach((el,i)=>el.setAttribute('aria-selected',String(index===i)));
      query.setAttribute('aria-activedescendant',item.id);
      if (item.offsetTop<list.scrollTop) list.scrollTop=item.offsetTop;
      else if (item.offsetTop+item.offsetHeight>list.scrollTop+list.clientHeight)
        list.scrollTop=item.offsetTop+item.offsetHeight-list.clientHeight;
    }
    function results() {
      const term=normalize(query.value), words=term.split(' ');
      const candidates=routes?[]:Object.entries(regions).map(([key,r])=>({name:r.name,key}));
      if(!routes)for(const key of allKnown())candidates.push({name:known(key).name,key});
      for(const {id,name,region} of visiblePlaces) {
        if(!routes && regions[region].name===name) continue;
        candidates.push({id,name,key:region});
      }
      matches=candidates.filter(p=>words.every(word=>normalize(p.name).split(' ').some(w=>w.startsWith(word))));
      if(term) matches.sort((a,b)=>Number(normalize(b.name).startsWith(term))-Number(normalize(a.name).startsWith(term)));
      list.innerHTML=matches.map(({name,key,id},i)=>
        '<li id="np-lieu-'+i+'" role="option" data-match="'+i+'">'+icon(symbol(key))+'<span>'+name+'</span>'+
        '<small>'+(isSite(key)?(regions[siteParents[key]]||known(nameOf(siteParents[key]))).name:
          id==null?'Région':regions[key].name)+'</small></li>').join('') || '<li role="presentation">Aucun lieu connu</li>';
      list.scrollTop=0; highlight(0);
    }
    function openSearch(open) {
      search.hidden=!open;
      action('find').setAttribute('aria-expanded',String(open));
      if(open) {
        pauseFlight(); openClock(false); openDirectory(false);
        query.value=''; results();
        query.focus({preventScroll:true});
      } else if(search.contains(document.activeElement)) action('find').focus({preventScroll:true});
    }
    function selectMatch(i) {
      const p=matches[i];
      if(!p) return;
      openSearch(false);
      if(known(p.key)) visit(p.key);
      else if(p.id==null) enterRegion(p.key);
      else {
        const {x,y}=places[p.id];
        if(!routes) enterRegion(p.key);
        showPlace(p.id);
        if(!routes || !route) aim(x/1000,y/1000,2.7);
      }
      view.focus({preventScroll:true});
    }
    query.addEventListener('input',results);
    list.addEventListener('click',e=>{
      const item=e.target.closest('[data-match]');
      if(item) selectMatch(+item.dataset.match);
    });
    query.addEventListener('keydown',e=>{
      if(e.isComposing || !matches.length) return;
      if(e.key==='Enter') selectMatch(cursor);
      else if(['ArrowUp','ArrowDown'].includes(e.key)) highlight((cursor+matches.length+(e.key==='ArrowDown'?1:-1))%matches.length);
      else return;
      e.stopPropagation(); e.preventDefault();
    });
    root.addEventListener('focusout',e=>{
      if(!search.hidden && e.relatedTarget && !root.contains(e.relatedTarget)) openSearch(false);
    });
    function selectTerrain(x,y) {
      if(!model || target.horizon || camera.horizon>.08) return;
      if(!routes) {
        let near=null,closest=48;
        const keys=panorama?worldPins.filter(p=>!p.hidden&&!p.inert).map(p=>p.dataset.worldPlace):preview?['foret']:
          [...sitePins.keys()].filter(k=>siteParents[k]===zoneOf(active)&&!sitePins.get(k).hidden);
        for(const key of keys){
          const [px,py]=regionAnchor(key);
          const distance=Math.hypot(x-px,y-py);
          if(distance<closest){near=key;closest=distance;}
        }
        if(near)return visit(near);
      }
      if(panorama)return;
      const hit=model.pick(x,y);
      if(!hit) return;
      const nearest=visiblePlaces.map(p=>({p,d:Math.hypot((p.x-hit[0])*.16,(p.y-hit[1])*.112)}))
        .sort((a,b)=>a.d-b.d)[0];
      if(preview&&nearest.d<24)return enterRegion('foret');
      if(nearVisible(nearest.p,x,y) && nearest.d<9 && (active||routes)) {
        if(!routes && active!==nearest.p.region) enterRegion(nearest.p.region);
        showPlace(nearest.p.id);
      } else if(!routes && !active && nearest.d<24) enterRegion(nearest.p.region);
    }
    function nearVisible(p,x,y) {
      const [u,v]=model.project(p.x,p.y);
      return Math.hypot(x-u,y-v)<48;
    }
    // L’immersion est temporaire, indépendante des repères choisis et de la brume RP.
    let immersive=false, idleTimer=0, wakeTap=false;
    function syncTrail(){
      model?.trail(immersive?[]:track,root.dataset.flight==='idle'?null:fraction);
    }
    function setImmersion(hide){
      if(immersive===hide)return;
      if(hide&&root.contains(document.activeElement)&&document.activeElement!==view)
        view.focus({preventScroll:true});
      immersive=hide;
      if(hide){
        root.dataset.immersive='true';
        startTour();
      }else{
        stopTour();
        delete root.dataset.immersive;
      }
      syncTrail();
      refresh();
    }
    function idle(){
      idleTimer=0;
      if(!root.isConnected||root.dataset.wide!=='true'||!model||document.hidden)return;
      // Laisser le temps de lire les menus et de confirmer une action RP.
      if(fingers.size||film||!directory.hidden||!search.hidden||!modes.hidden||
         get('dialog[open],details[open]:not([hidden]),select:focus,input:focus-visible,button:focus-visible,summary:focus-visible'))return;
      setImmersion(true);
    }
    function activity(){
      clearTimeout(idleTimer);
      setImmersion(false);
      if(root.dataset.wide==='true'&&root.isConnected&&!document.hidden)
        idleTimer=setTimeout(idle,3000);
    }
    function inputActivity(e){
      if(root.dataset.wide!=='true')return;
      if(e.type==='focusin'&&e.target===view)return;
      // Le premier appui réveille l’interface et permet de glisser, sans visiter le sol situé dessous.
      if(e.type==='pointerdown')wakeTap=immersive;
      activity();
    }
    for(const type of ['pointermove','pointerdown','pointerup','pointercancel','wheel','keydown','focusin','close','toggle'])
      root.addEventListener(type,inputActivity,{capture:true,passive:true});
    function expand() {
      if (document.fullscreenElement===root) { document.exitFullscreen(); return; }
      if (root.classList.contains('np-at-wide')) { root.classList.remove('np-at-wide'); syncExpand(); return; }
      sound?.fullscreen(true);
      const wide=()=>{ root.classList.add('np-at-wide'); syncExpand(); };
      if (root.requestFullscreen && document.fullscreenEnabled) root.requestFullscreen().catch(wide);
      else wide();
    }
    function syncExpand() {
      const fallback=root.classList.contains('np-at-wide');
      const open=document.fullscreenElement===root||fallback;
      if(inspection&&window.frameElement?.matches('[data-defog-frame]'))
        window.frameElement.classList.toggle('np-at-wide',fallback);
      const el=action('expand');
      el.innerHTML=icon(open?'shrink':'expand');
      el.title=open?'Quitter le plein écran':'Plein écran'; el.setAttribute('aria-label',el.title);
      root.dataset.wide=String(open);
      if(!open)sound?.fullscreen(false);
      wakeTap=false;
      if(open)view.focus({preventScroll:true});
      activity();
      size();
    }
    root.addEventListener('fullscreenchange',syncExpand);
    for(const select of [from,via,to]) select.addEventListener('change',itinerary);
    const commands={
      'find':()=>openSearch(search.hidden),'cancel-find':()=>openSearch(false),
      'fly':fly,'fit':fitRoute,
      'regions':()=>openDirectory(directory.hidden),
      'close-regions':()=>{openDirectory(false);regionToggle.focus({preventScroll:true});},
      'locate':locatePlayer,
      'world':()=>visit('world'),
      'reset':overview,'back':()=>{
        const parent=siteParents[active];
        if(!parent)return fromWorld&&!panorama&&!routes&&action('world')?visit('world'):overview();
        if(regions[parent])enterRegion(parent);else visit(nameOf(parent));
      },'zoom-in':()=>zoom(1.38),'zoom-out':()=>zoom(1/1.38),
      'routes':()=>routes ? overview() : openRoutes(), 'end':overview,
      'retry':initModel,
      'motion':()=>setMotion(!motion),
      'sound':()=>sound?.toggle(),
      'clock':()=>openClock(modes.hidden),
      'live-weather':()=>{skies='auto';seasonChoice.value='auto';applyClimate();seasonChoice.focus({preventScroll:true});},
      'day':()=>chooseLight('day'),'night':()=>chooseLight('night'),'auto':()=>chooseLight('auto'),
      'swap':()=>{ const v=to.value; to.value=from.value; from.value=v; itinerary(); },
      'expand':expand,'start':()=>openRoutes(chosen),
      'dismiss':()=>{ chosen=null; info.hidden=true; refresh(); }
    };
    root.addEventListener('click',event=>{
      if(wakeTap&&event.detail){wakeTap=false;return;}
      if(film){
        if(event.target.closest('[data-action="skip"]'))endDiscovery(true);
        else if(event.target.closest('[data-action="reel-sound"]'))sound?.toggle();
        return;
      }
      if(!modes.hidden&&!event.target.closest('.np-at-clock')) openClock(false);
      const b=event.target.closest('button');
      if(!directory.hidden && b!==regionToggle && !directory.contains(event.target)){openDirectory(false);if(!b)return;}
      if(!search.hidden && !search.contains(event.target) && b!==action('find')) { openSearch(false); if(!b) return; }
      if (!b) {
        if(!moved && view.contains(event.target) && event.detail===1) {
          const rect=view.getBoundingClientRect();
          selectTerrain(event.clientX-rect.left,event.clientY-rect.top);
        }
        return;
      }
      if (moved && view.contains(b) && event.detail) return;
      if(b.dataset.replay){playDiscovery(b.dataset.replay);return;}
      if (b.dataset.visit || b.dataset.worldPlace || b.dataset.sitePin){
        openDirectory(false);
        visit(b.dataset.visit||b.dataset.worldPlace||b.dataset.sitePin);
        view.focus({preventScroll:true});
      } else if (b.dataset.region) {
        enterRegion(b.dataset.region);
        if (b.classList.contains('np-at-pin')) view.focus({preventScroll:true});
        if (root.getBoundingClientRect().top<-10) root.scrollIntoView({block:'start',behavior:reduceMotion?'instant':'smooth'});
      } else if (b.hasAttribute('data-place')) {
        const id=+b.dataset.place;
        if(!routes&&(preview||panorama||!active))enterRegion(places[id].region);
        showPlace(id);
      }
      else if (b.hasAttribute('data-step')) {
        flightState('paused');
        seek(steps[+b.dataset.index].at/route.length);
      } else commands[b.dataset.action]?.();
    });
    root.addEventListener('keydown',e=>{
      if(film){
        if(e.key==='Escape'){e.preventDefault();e.stopPropagation();endDiscovery(true);}
        return;
      }
      if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.target!==query&&model) {
        e.preventDefault(); e.stopPropagation(); openSearch(true); return;
      }
      if(e.key==='Escape'&&!directory.hidden){
        e.stopPropagation();e.preventDefault();commands['close-regions']();return;
      }
      if(e.key==='Escape'&&(!search.hidden||playing)) {
        e.stopPropagation(); e.preventDefault();
        if(!search.hidden) openSearch(false); else pauseFlight();
        return;
      }
      if (e.key==='Escape'&&!modes.hidden) {
        e.stopPropagation(); openClock(false); clock.focus({preventScroll:true}); return;
      }
      if (e.key==='Escape' && root.dataset.wide==='true') {
        e.stopPropagation(); if (!document.fullscreenElement) expand(); return;
      }
      if (e.key==='Escape' && (!info.hidden||active||routes||target.horizon)) {
        e.stopPropagation(); info.hidden?commands.back():commands.dismiss(); view.focus({preventScroll:true}); return;
      }
      if (!model || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target!==view && !(e.target.closest('.np-at-scene button') && ['+','=','-','Home'].includes(e.key))) return;
      if (e.key.startsWith('Arrow')) manual();
      if ((atEdge()||e.shiftKey) && e.key.startsWith('Arrow')) {
        orient(target.angle+(e.key==='ArrowRight'?15:e.key==='ArrowLeft'?-15:0),
          target.pitch+(e.key==='ArrowUp'?8:e.key==='ArrowDown'?-8:0));
        e.preventDefault(); e.stopPropagation(); return;
      }
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if (delta) {
        zoom(1,w/2,h/2,-delta[0]*Math.max(80,w*.22),-delta[1]*Math.max(80,h*.22));
      }
      else if (['+','='].includes(e.key)) zoom(1.38);
      else if (e.key==='-') zoom(1/1.38);
      else if(e.key==='Home') overview();
      else return;
      e.preventDefault(); e.stopPropagation();
    });
    const fingers=new Map();
    let drag=null, moved=false;
    function anchor() {
      const [a,b]=fingers.values();
      if (!a) return null;
      const x=b?(a.x+b.x)/2:a.x, y=b?(a.y+b.y)/2:a.y;
      return { x,y,dist:b?Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)):0 };
    }
    view.addEventListener('pointerdown',e=>{
      if (!model || e.button!==0) return;
      if (!fingers.size) moved=false;
      fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      drag=anchor();
      e.target.setPointerCapture(e.pointerId);
    });
    view.addEventListener('pointermove',e=>{
      if(!model) return;
      const rect=view.getBoundingClientRect();
      if (fingers.has(e.pointerId) && drag) {
        fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
        const cur=anchor(), dx=cur.x-drag.x, dy=cur.y-drag.y;
        if (!moved && !cur.dist && Math.hypot(dx,dy)<5) return;
        manual();
        moved=true; steady=true; view.classList.add('np-at-grab');
        if (!cur.dist && (atEdge()||e.shiftKey)) {
          orient(target.angle+dx*.32,target.pitch+dy*.22);
        } else zoom(cur.dist&&drag.dist?cur.dist/drag.dist:1,cur.x-rect.left,cur.y-rect.top,dx,dy);
        drag=cur;
      } else if(e.pointerType==='mouse'){
        const x=e.clientX-rect.left,y=e.clientY-rect.top;
        if(panorama){
          let key=e.target.closest('[data-world-place]')?.dataset.worldPlace||'',nearest=44;
          if(!key)for(const pin of worldPins){
            if(pin.hidden||pin.inert)continue;
            const [u,v]=regionAnchor(pin.dataset.worldPlace),d=Math.hypot(u-x,v-y);
            if(d<nearest){nearest=d;key=pin.dataset.worldPlace;}
          }
          if(key!==hoverRegion){hoverRegion=key;refresh();}
        }
        if(motion&&!playing&&!fitted)move(x/w*2-1,y/h*2-1);
      }
    });
    function release(e) {
      fingers.delete(e.pointerId); drag=anchor();
      if (!drag) { steady=false; view.classList.remove('np-at-grab'); }
    }
    view.addEventListener('pointerup',release);
    view.addEventListener('pointercancel',release);
    view.addEventListener('lostpointercapture',release);
    view.addEventListener('pointerleave',()=>{hoverRegion='';move(0,0);refresh();});
    view.addEventListener('dblclick',e=>{
      if (!model || e.target.closest('button')) return;
      const rect=view.getBoundingClientRect();
      zoom(1.6,e.clientX-rect.left,e.clientY-rect.top);
    });
    view.addEventListener('wheel',e=>{
      if (!model || !e.deltaY) return;
      if (!e.ctrlKey && !e.shiftKey && root.dataset.wide!=='true') {
        // Sans prise de focus, la page reste défilable. À chaque butée, lui
        // rendre la molette même lorsque la carte a encore le focus.
        if (action(e.deltaY>0?'zoom-out':'zoom-in').disabled) return;
        if (e.deltaY>0 && target.z===1 && !target.horizon && !root.matches(':focus-within') &&
          document.documentElement.scrollHeight>innerHeight+1) return;
      }
      e.preventDefault();
      const rect=view.getBoundingClientRect();
      const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?h:1);
      zoom(Math.exp(-limit(delta,-150,150)*.0032),e.clientX-rect.left,e.clientY-rect.top);
    },{passive:false});
    const observer=new ResizeObserver(size);
    observer.observe(view);
    const visibility=new IntersectionObserver(entries=>{
      visible=entries[0].isIntersecting;
      if(root.isConnected)sound?.visible(visible&&!!model);
      else sound?.dispose();
      if(!visible){stopTour(false);endDiscovery();activity();}
      last=0;
      if (visible) { size(); wake(); }
    });
    visibility.observe(root);
    root.addEventListener('np:show',()=>{requestedVisit=null;activity();endDiscovery();overview();size();});
    // The Compagnon keeps tabs in the DOM while switching between them.
    const resume=()=>{
      if(root.isConnected){sound?.visible(visible&&!!model);activity();refresh();}
      else {sound?.dispose();clearTimeout(idleTimer);document.removeEventListener('visibilitychange',resume);}
    };
    document.addEventListener('visibilitychange',resume);
    openSearch(false);
    updateLight(0); setMotion(motion); overview(); size(); initModel();
  }
  window.NPCartes={render,projectDiscovery,discoveredName,discoveryIntro,discoveryMessage};
})();
