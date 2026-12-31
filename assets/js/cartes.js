/* Atlas de Nuages Polaires. La position personnelle reste en mémoire pendant la consultation. */
(() => {
  'use strict';
  const base = new URL('../images/cartes/', document.currentScript.src);
  const moduleURL = document.currentScript.src;
  let loading;
  function loadModel() {
    if (window.NPAtlas3D && window.THREE && window.NPCite && window.NPArbres && window.NPAtmosphere) return Promise.resolve();
    // Keep the 3D engine off the critical path of other Compagnon screens.
    if (!loading) loading=Promise.all(['../vendor/three/three-0.160.1.min.js','cartes-maquette.js',
      'cartes-cite.js','cartes-arbres.js','cartes-atmosphere.js'].map(file=>new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src=new URL(file,moduleURL); s.onload=resolve; s.onerror=reject; document.head.append(s);
    })));
    return loading;
  }
  const {regions, places}=window.NPAtlasLieux;
  // Les points intermédiaires servent uniquement à suivre les sentiers peints.
  const edges = [
    [0,1,[[190,382],[160,368]]], [0,2,[[215,345]]], [0,3,[[288,426],[311,439]]],
    [0,4,[[222,432]]], [4,5,[[185,492]]], [3,7,[[375,493],[400,484],[416,455]]],
    [7,6,[[467,475],[495,487]],'Forêt semi-dense'],
    [6,8,[[511,428],[525,379]],'Forêt qui se densifie'],
    [7,8,[[446,386],[484,333]],'Forêt qui se densifie'],
    [6,9,[[575,499]],'Forêt semi-dense'], [8,9,[[608,269],[683,304],[705,448],[683,481]],'Forêt dense'],
    [6,10,[[584,531],[553,572]],'Forêt semi-dense'],
    [9,10,[[670,537],[622,598]],'Forêt dense'], [8,11,[[502,255],[525,207]]],
    [10,12,[[639,661],[669,695],[602,743]],'De la forêt au sol rocailleux'],
    [12,13,[[503,777],[476,809]],'Terre rocailleuse au bord du canyon'],
    [12,14,[[624,769],[670,782]],'Terre rocailleuse au bord du canyon']
  ];
  function pathBetween(start,end) {
    const queue=[[start]], seen=new Set([start]);
    for (const path of queue) {
      const current=path[path.length-1];
      if (current===end) return path;
      for (const [a,b] of edges) {
        const next=a===current ? b : b===current ? a : -1;
        if (next>=0 && !seen.has(next)) { seen.add(next); queue.push([...path,next]); }
      }
    }
    return [];
  }
  const glyphs = {
    day:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4.2 4.2l1.5 1.5m12.6 12.6 1.5 1.5m0-15.6-1.5 1.5M5.7 18.3l-1.5 1.5',
    night:'M20.7 14.2A9 9 0 0 1 9.8 3.3a9 9 0 1 0 10.9 10.9ZM17 3v6m-3-3h6',
    pause:'M8 5v14m8-14v14',play:'M7 4v16l13-8Z',
    left:'M8 7H3V2m0 5 4-3a9 9 0 1 1-3 13',
    right:'M16 7h5V2m0 5-4-3a9 9 0 1 0 3 13',
    tilt:'m2 15 11-5 9 4-11 6-9-5Zm1-3 6-9 5 4m4-4v7m-3-3 3 3 3-3',
    labels:'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13ZM9 9a3 3 0 1 0 6 0 3 3 0 0 0-6 0Z',
    cite:'M3 21V8h3v3h3V8h2V4l2-2 2 2v4h2v3h2V8h2v13H3Zm7 0v-4a2 2 0 0 1 4 0v4M7 15v2m10-2v2',
    foret:'M12 2 6 10h3l-5 5h4l-4 4h16l-4-4h4l-5-5h3ZM12 19v3',
    marais:'M3 18q3-2 6 0t6 0 6 0M3 21q3-2 6 0t6 0 6 0M12 17V5m-4 12Q8 10 4 8m11 10q0-5 4-9M11 3a1 1 0 0 1 2 0v4a1 1 0 0 1-2 0ZM6 16l-3-3m14 4 4-4',
    canyon:'M2 5h7l-2 7 3 2-2 3 3 4H2m20-16h-5l-2 5 2 2-3 5 2 4h6M3 9h4M2 13h5m10-3h4m-5 6h6',
    routes:'M5 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm14 14a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8 5h9a3.5 3.5 0 0 1 0 7H7a3.5 3.5 0 0 0 0 7h9',
    terrain:'m2 19 8-15 5 9 2-4 5 10H2Zm5-9 3 2 3-2m2 3-3 6',
    expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
    shrink:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
    plus:'M5 12h14M12 5v14', minus:'M5 12h14', close:'M6 6 18 18M6 18 18 6',
    reset:'M12 2v4m0 12v4M2 12h4m12 0h4M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0Zm-6 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
    arrow:'M4 12h16m-6-6 6 6-6 6', swap:'M3 8h17l-5-5m6 13H4l5 5', back:'M20 12H4m6-6-6 6 6 6'
  };
  function icon(key) {
    return '<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="'+glyphs[key]+'"/></svg>';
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
  function field(key,label) {
    return '<label>'+label+'<select data-point="'+key+'"><option value="">Choisir un lieu</option>'+
      Object.entries(regions).map(([id,r])=>'<optgroup label="'+r.name+'">'+places.filter(p=>p.region===id)
        .map(p=>'<option value="'+p.id+'">'+p.name+'</option>').join('')+'</optgroup>').join('')+'</select></label>';
  }
  function markup() {
    return '<section data-atlas aria-label="Atlas de Nuages Polaires">'+
      '<div class="np-at-scene">'+
        '<div class="np-at-view" aria-label="Carte interactive. Les flèches orientent la maquette ou déplacent la vue après un zoom. Utilisez plus et moins pour zoomer." tabindex="0" role="group">'+
          '<img alt="" class="np-at-base" draggable="false" src="'+base+'monde.webp">'+
          '<div class="np-at-sky" aria-hidden="true"></div>'+
          '<canvas class="np-at-gl" aria-hidden="true" hidden></canvas>'+
          '<canvas class="np-at-three" aria-hidden="true" hidden></canvas>'+
          '<canvas class="np-at-air" aria-hidden="true"></canvas>'+
          '<svg class="np-at-lines" aria-hidden="true">'+edges.map(()=>'<path/>').join('')+'</svg>'+
          '<div class="np-at-pins">'+Object.entries(regions).map(([key,r])=>
            '<button type="button" class="np-at-pin" data-region="'+key+'"><i>'+icon(r.symbol)+'</i><span>'+r.name+'</span></button>').join('')+
          places.map(p=>'<button type="button" data-place="'+p.id+'" title="'+p.name+'" aria-label="'+p.name+'"><span>'+p.name+'</span></button>').join('')+'</div>'+
          '<div data-player-marker hidden aria-hidden="true">'+
            '<svg viewBox="0 0 36 44" fill="none"><path d="M18 42C15 36 2 29 2 18a16 16 0 1 1 32 0c0 11-13 18-16 24Z" fill="#092536" stroke="#adfff2" stroke-width="2"/>'+
            '<circle cx="18" cy="18" r="12.5" stroke="#62e0d4" stroke-opacity=".52"/>'+
            '<circle cx="18" cy="15" r="3.6" fill="#feefc8"/><path d="M11 25q1-6 7-6t7 6q-7 5-14 0Z" fill="#feefc8"/></svg></div>'+
        '</div>'+
        '<div class="np-at-heading"><h1>Atlas du monde</h1></div>'+
        '<div class="np-at-position" hidden aria-live="polite" aria-atomic="true">'+
          '<button type="button" data-action="locate" disabled>'+
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">'+
          '<circle cx="12" cy="12" r="7.5"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>'+
          '<span><small>Ma position</small><span data-position-label></span></span></button></div>'+
        '<div class="np-at-clock"><button type="button" class="np-at-tool" data-action="clock" aria-expanded="false" aria-label="Cycle jour et nuit" title="Cycle jour et nuit">'+
          icon('day')+'<time>16:30</time></button>'+
          '<div class="np-at-light" role="group" aria-label="Éclairage de la carte" hidden>'+
            '<button type="button" data-action="day" aria-pressed="false">Jour</button>'+
            '<button type="button" data-action="auto" aria-pressed="true" title="Un jour en deux minutes">Cycle</button>'+
            '<button type="button" data-action="night" aria-pressed="false">Nuit</button>'+
          '</div></div>'+
        '<div class="np-at-tools">'+tool('routes','routes','Itinéraires','Itinéraires',false)+tool('terrain','terrain','Maquette en relief','Relief',true)+tool('labels','labels','Repères',null,true)+tool('expand','expand','Plein écran')+'</div>'+
        '<div class="np-at-orbit" hidden>'+tool('rotate-left','left','Tourner à gauche')+tool('tilt','tilt','Changer l’inclinaison')+tool('rotate-right','right','Tourner à droite')+'</div>'+
        '<div class="np-at-weather">'+tool('motion','pause','Animations du paysage',null,true)+'</div>'+
        compass()+'<div class="np-at-zoom">'+tool('zoom-in','plus','Zoom avant')+tool('zoom-out','minus','Zoom arrière')+tool('reset','reset','Recentrer la carte')+'</div>'+
        '<div class="np-at-info" hidden></div>'+
      '</div>'+
      '<div class="np-at-journey" hidden><div class="np-at-fields">'+field('from','Départ')+tool('swap','swap','Inverser le trajet')+field('to','Arrivée')+
       tool('end','close','Fermer les itinéraires')+'</div><div class="np-at-directions" aria-live="polite"></div></div>'+
      '</section>';
  }

  function render(host) {
    if (!host) return;
    if (host.firstElementChild?.matches('[data-atlas]')) {
      host.firstElementChild.dispatchEvent(new Event('np:show'));
      return;
    }
    host.innerHTML=markup();
    const root=host.firstElementChild;
    const get=s=>root.querySelector(s), all=s=>Array.from(root.querySelectorAll(s));
    const action=name=>get('[data-action="'+name+'"]');
    const view=get('.np-at-view'), info=get('.np-at-info'), heading=get('.np-at-heading');
    const gl=get('.np-at-gl'), image=get('.np-at-base'), air=get('.np-at-air'), sky=air.getContext('2d');
    const modelCanvas=get('.np-at-three'), orbit=get('.np-at-orbit'), compassRose=get('.np-compass');
    let model=null, three=false;
    const pins=all('.np-at-pin'), points=all('[data-place]'), lines=all('.np-at-lines path');
    let titleOffsets=[];
    const marker=get('[data-player-marker]'), locator=get('.np-at-position'), locate=action('locate');
    const locationLabel=get('[data-position-label]'), locationCaption=locate.querySelector('small');
    let playerPlace=null, positionStamp='', tracking=false;
    function locatePlayer() {
      if (!playerPlace) return;
      const {x,y,region}=playerPlace;
      if (!routes) {
        active=region;
        chosen=null;
        updateView();
      }
      aim(x/1000,y/1000,Math.max(2.45,target.z));
      tracking=true;
    }
    root.addEventListener('np:position',({detail})=>{
      const {state,position:fix}=detail;
      const next=places.find(p=>p.key===fix?.key) || null;
      const signature=[state,next?.key,fix?.at].join('|');
      if (signature===positionStamp) return;
      positionStamp=signature;
      const changed=next!==playerPlace;
      playerPlace=next;
      locator.hidden=state==='hidden';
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
    });
    const from=get('[data-point="from"]'), to=get('[data-point="to"]');
    const journey=get('.np-at-journey'), directions=get('.np-at-directions');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const limit=(v,min,max)=>Math.max(min,Math.min(max,v));
    let active='', chosen=null, routes=false, path=[], relief=!reduced.matches;
    let elapsed=0, motion=!reduced.matches;
    const clock=action('clock'), dial=get('.np-at-clock time'), modes=get('.np-at-light');
    let cycle='auto',hour=16.5,night=0,dusk=0,transition=null;
    function openClock(open) {
      modes.hidden=!open;
      clock.setAttribute('aria-expanded',String(open));
    }
    function chooseLight(mode) {
      cycle=mode;
      const goal=mode==='night'?0:12;
      transition=null;
      if (mode!=='auto') {
        if (motion&&!reduced.matches) {
          const delta=(goal-hour+36)%24-12;
          transition={start:hour,delta,goal,age:0};
        } else hour=goal;
      }
      for(const b of modes.children) b.setAttribute('aria-pressed',String(b.dataset.action===mode));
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
      if (three) model.setLight(night,dusk);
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
    let surface=null, visible=false, w=0,h=0, bw=0,bh=0, frame=0, last=0, animated=0, dirty=true;
    const camera={x:0,y:0,z:1,dx:0,dy:0,angle:-7,pitch:42};
    const target={...camera};
    let projection, steady=false;
    const move=(x,y)=>{ target.dx=x; target.dy=y; wake(); };
    function wake() {
      if (visible && !frame && !document.hidden) frame=requestAnimationFrame(tick);
    }
    function refresh() { dirty=true; wake(); }
    function setMotion(enabled) {
      motion=enabled;
      const b=action('motion');
      b.setAttribute('aria-pressed',String(motion));
      b.innerHTML=icon(motion?'pause':'play');
      b.title=motion?'Suspendre les animations':'Animer le paysage';
      root.dataset.motion=String(motion);
      if (!motion) move(0,0);
      last=0; refresh();
    }
    reduced.addEventListener('change',()=>{
      relief=!reduced.matches;
      setMotion(relief); setTerrain();
    });
    function setTerrain() {
      if (!three && root.dataset.engine && relief && image.naturalWidth && !surface && window.NPRelief) {
        try { surface=window.NPRelief.surface(gl,image); } catch { surface=null; }
      }
      modelCanvas.hidden=orbit.hidden=!three;
      gl.hidden=three||!(surface && relief);
      image.hidden=three||!gl.hidden;
      air.hidden=false;
      action('terrain').setAttribute('aria-pressed',String(three));
      if (!relief) move(0,0);
      refresh();
    }
    function orient(angle,pitch) {
      target.angle=angle; target.pitch=limit(pitch,23,80);
      root.dataset.angle=target.angle.toFixed(1);
      root.dataset.pitch=target.pitch.toFixed(1);
      refresh();
    }
    function useModel(enabled) {
      three=enabled&&!!model;
      root.dataset.engine=three?'three':'illustration';
      root.dataset.threeRevision=model?.revision||'';
      action('terrain').hidden=!model;
      orbit.hidden=!three;
      setTerrain(); size();
      if (w && h) { updateLight(0); paint(); atmosphere(elapsed); }
    }
    modelCanvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault(); model?.dispose(); model=null; useModel(false);
    });
    function initModel(){
      loadModel().then(()=>{
        if(!root.isConnected)return;
        model=window.NPAtlas3D.create(modelCanvas,places,edges);
        useModel(!!model);
      }).catch(()=>{model=null;useModel(false);});
    }
    modelCanvas.addEventListener('webglcontextrestored',initModel);
    gl.addEventListener('webglcontextlost',e=>{
      e.preventDefault(); surface=null; gl.hidden=true; image.hidden=false; refresh();
    });
    gl.addEventListener('webglcontextrestored',setTerrain);
    image.addEventListener('load',setTerrain);
    function size() {
      w=view.clientWidth; h=view.clientHeight;
      if (!w || !h) return;
      titleOffsets=pins.map(pin=>10+(parseFloat(getComputedStyle(pin).marginTop)||0));
      bw=Math.max(w,Math.min(h*1.777,w*1.41));
      bh=Math.max(h,Math.min(w/1.777,h*1.14));
      air.width=w; air.height=h;
      if (!active && target.z===1) { target.x=three ? .5 : .4165; target.y=.5; }
      constrain(target); Object.assign(camera,target);
      refresh();
    }
    function constrain(c) {
      if (!w || !h) return;
      if (three) {
        const margin=.5*Math.max(0,1.3-c.z)/.3;
        c.x=limit(c.x,margin,1-margin); c.y=limit(c.y,margin,1-margin);
        return;
      }
      const ex=w/(2*bw*c.z), ey=h/(2*bh*c.z);
      c.x=limit(c.x,ex,1-ex); c.y=limit(c.y,ey,1-ey);
    }
    function aim(x,y,z) {
      tracking=false;
      target.x=x; target.y=y; target.z=limit(z,1,4.5);
      constrain(target);
      root.dataset.zoom=target.z.toFixed(2);
      action('zoom-out').disabled=target.z===1;
      action('zoom-in').disabled=target.z===4.5;
      refresh();
    }
    function project(x,y) {
      if (three) return model.project(x,y);
      const t=projection;
      const altitude=t.dx||t.dy ? window.NPRelief.height(x/1000,y/1000) : 0;
      return [t.left+x*t.width/1000+altitude*t.dx,t.top+y*t.height/1000+altitude*t.dy];
    }
    function position(el,x,y) {
      el.style.transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) translate(-50%,-50%)';
    }
    function trace([a,b,via]) {
      const coords=[project(places[a].x,places[a].y),...via.map(p=>project(...p)),project(places[b].x,places[b].y)];
      let d='M'+coords[0].join(' ');
      for(let i=1;i<coords.length-1;i++) {
        const [x,y]=coords[i], [u,v]=coords[i+1];
        d+='Q'+x+' '+y+' '+(x+u)/2+' '+(y+v)/2;
      }
      return d+'L'+coords.at(-1).join(' ');
    }
    function paint() {
      const width=bw*camera.z, height=bh*camera.z;
      const left=w/2-camera.x*width, top=h/2-camera.y*height;
      const amplitude=gl.hidden ? 0 : Math.min(width*.019,42);
      const dx=camera.dx*amplitude, dy=(camera.dy-.33)*amplitude*.76;
      projection={w,h,width,height,left,top,dx,dy};
      if(three) model.draw(camera,w,h,elapsed*.001);
      else if (!gl.hidden) surface(projection);
      else image.style.transform='translate3d('+left+'px,'+top+'px,0) scale('+(width/w)+','+(height/h)+')';
      compassRose.style.transform=three?'rotate('+camera.angle+'deg)':'';
      const overview=!active&&!routes;
      const here=playerPlace && project(playerPlace.x,playerPlace.y);
      pins.forEach((pin,index)=>{
        pin.hidden=!overview;
        if (!overview) return;
        const [x,y]=project(...regions[pin.dataset.region].label);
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
            lift=(below<h-(three&&w<620?141:80) ? below : here[1]-(w<620?61:85))-titleTop;
          }
        }
        pin.style.setProperty('--np-title-shift',lift+'px');
        pin.inert=x<0||x>w||y<0||y>h;
      });
      // Réserver la silhouette, puis le nom du lieu avant les étiquettes voisines.
      // Près du panneau inférieur, le nom passe au-dessus de la silhouette.
      const labels=[];
      const labelHalf=p=>Math.min(75,p.name.length*3.1+9);
      const above=here && here[1]>h-188 && here[1]>(three?192:96);
      const nameVisible=here && playerPlace.region===active && here[0]>47 && here[0]<w-48 &&
        here[1]>94 && here[1]<h-(info.hidden?40:76);
      if (here) {
        const [x,y]=here;
        labels.push({x,y,half:16},{x,y:y+26,half:16});
        if (nameVisible) {
          const half=labelHalf(playerPlace), offset=above?-32:57;
          labels.push({x,y:y+offset,half},{x,y:y+offset+(above?-16:16),half});
        }
      }
      points.forEach((point,i)=>{
        const p=places[i], [x,y]=project(p.x,p.y);
        position(point,x,y);
        if (p===playerPlace) {
          marker.hidden=!Number.isFinite(x+y)||x<0||x>w||y<0||y>h;
          if (!marker.hidden) position(marker,x,y);
        }
        const outside=x<8||x>w-8||y<10||y>h-8;
        const important=path.includes(i)||chosen===i;
        const eligible=!overview&&!outside&&(routes||p.region===active);
        point.inert=!eligible;
        point.dataset.live=eligible?'yes':'no';
        point.dataset.spot=important?'yes':'no';
        const enoughRoom=y>94 && y<h-(info.hidden?40:76) && x>47 && x<w-48;
        let show=p!==playerPlace&&eligible&&enoughRoom&&(p.region===active||important||camera.z>1.8);
        if(three && routes && w<620 && camera.z<1.6) show=false;
        const half=labelHalf(p);
        if (show && labels.some(l=>Math.abs(x-l.x)<l.half+half && Math.abs(y-l.y)<33)) show=false;
        if (show) labels.push({x,y,half});
        if (p===playerPlace) point.dataset.playerLabel=above?'above':'below';
        else point.removeAttribute('data-player-label');
        point.classList.toggle('np-at-labelled',p===playerPlace?!!nameVisible:show);
        point.style.setProperty('--shift',limit(x,half+6,w-half-6)-x+'px');
      });
      lines.forEach((line,i)=>{
        const [a,b]=edges[i], ia=path.indexOf(a), ib=path.indexOf(b);
        const lit=ia>=0 && ib>=0 && Math.abs(ia-ib)===1;
        if(three) {
          const segments=model.paths[i];
          const coords=segments.filter((p,k)=>!(k%3)||k===segments.length-1)
            .map(p=>model.project(...p,.58).map(f=>f.toFixed(1)).join(' '));
          line.setAttribute('d','M'+coords.join('L'));
        } else line.setAttribute('d',trace(edges[i]));
        line.classList.toggle('np-at-lit',lit);
      });
    }
    // La peinture reste utilisable même sans WebGL.
    function atmosphere(time) {
      if (!projection || !sky) return;
      sky.clearRect(0,0,w,h);
      if(three) return;
      const t=time*.001, unit=projection.width/1200;
      if(dusk>.001) {
        sky.fillStyle='rgba(236,91,36,'+(.29*dusk)+')'; sky.fillRect(0,0,w,h);
      }
      if(night>0) {
        sky.fillStyle='rgba(4,17,56,'+(.72*night)+')'; sky.fillRect(0,0,w,h);
        sky.save(); sky.globalCompositeOperation='lighter';
        for(let band=0;band<2;band++) {
          const tint=band?'139,110,255':'43,244,185';
          const ribbon=sky.createLinearGradient(0,-h*.19,0,h*.03);
          ribbon.addColorStop(0,'rgba('+tint+',0)');
          ribbon.addColorStop(.64,'rgba('+tint+','+(.18*night*night)+')');
          ribbon.addColorStop(.85,'rgba('+tint+','+(.51*night*night)+')');
          ribbon.addColorStop(1,'rgba('+tint+',0)');
          sky.fillStyle=ribbon;
          for(let x=0;x<w;x+=2) {
            const u=9*x/w+t*.1+2*band;
            sky.globalAlpha=.73+.15*Math.sin(9*u+t)+.11*Math.cos(23*u);
            sky.setTransform(1,0,0,1,x,h*(.18+.045*Math.sin(u)+.026*Math.cos(u*2.7-t*.26)));
            sky.fillRect(0,-h*.19,2,h*.22);
          }
        }
        sky.resetTransform();
        sky.globalAlpha=night;
        const [cx,cy]=project(600,365);
        sky.translate(cx,cy);
        sky.scale(projection.width*.105,projection.height*.128);
        // Dégager le feuillage de la pénombre et garder les feuilles visibles.
        sky.globalCompositeOperation='destination-out';
        const gap=sky.createRadialGradient(0,0,0,0,0,1);
        gap.addColorStop(0,'#000'); gap.addColorStop(.49,'#000d'); gap.addColorStop(1,'#0000');
        sky.fillStyle=gap; sky.fillRect(-1,-1,2,2);
        sky.globalCompositeOperation='lighter';
        const glow=sky.createRadialGradient(0,0,0,0,0,1);
        glow.addColorStop(0,'rgba(255,215,95,.34)');
        glow.addColorStop(.45,'rgba(255,153,51,.21)');
        glow.addColorStop(1,'rgba(255,177,71,0)');
        sky.fillStyle=glow; sky.fillRect(-1,-1,2,2); sky.restore();
      }
      for(let i=0;i<8;i++) {
        const [x,y]=project(401+i*41+26*Math.sin(t*.1+i*3),130+61*Math.sin(i*81)+5*Math.cos(t*.32+i));
        const radius=132*unit;
        sky.save(); sky.translate(x,y); sky.scale(1,.17);
        const mist=sky.createRadialGradient(0,0,0,0,0,radius);
        mist.addColorStop(0,'rgba(249,250,231,.24)'); mist.addColorStop(1,'rgba(214,236,237,0)');
        sky.fillStyle=mist; sky.fillRect(-radius,-radius,2*radius,2*radius); sky.restore();
      }
      sky.globalAlpha=night;
      for(let i=0;night>0&&i<62;i++) {
        const wave=.5+.5*Math.sin(i*31.09+t*(.85+i%4*.1));
        const [x,y]=project(584+Math.sin(i*9.3)*119+Math.sin(t*.37+i)*12,475+Math.cos(i*13.8)*132+9*Math.sin(i+t*.57));
        const r=(.44+wave)*Math.min(unit,1.55);
        sky.beginPath(); sky.fillStyle='rgba(255,244,164,'+(wave*.92)+')'; sky.arc(x,y,r,0,Math.PI*2); sky.fill();
        sky.beginPath(); sky.fillStyle='rgba(255,200,68,'+(wave*.19)+')'; sky.arc(x,y,r*2.7,0,Math.PI*2); sky.fill();
      }
      sky.globalAlpha=1;
      for(let i=0;i<16;i++) {
        const [x,y]=project(567+Math.cos(i*667)*49,151+Math.sin(i*41)*44);
        sky.fillStyle='rgba(255,255,225,'+(.34+.29*Math.sin(t*2+i*77))+')';
        sky.fillRect(x,y,(2+Math.cos(t+i))*unit*2,.86);
      }
    }
    function tick(now) {
      frame=0;
      if (!visible || !w || !h || document.hidden) return;
      const dt=last?Math.min(200,now-last):16; last=now;
      if(motion) elapsed+=dt;
      updateLight(dt);
      let changed=dirty;
      for (const key of Object.keys(camera)) {
        const delta=target[key]-camera[key];
        if (!delta) continue;
        changed=true;
        camera[key]=Math.abs(delta)<.00015 || reduced.matches || steady ? target[key] :
          camera[key]+delta*(1-Math.exp(-dt/(key.length===2?130:97)));
      }
      if (changed) { constrain(camera); paint(); dirty=false; }
      const advance=motion&&now-animated>=33;
      if (advance && three && !changed) model.animate(elapsed*.001);
      if (changed || advance) { atmosphere(elapsed); animated=now; }
      if (changed||motion) wake();
    }

    function updateView() {
      root.dataset.activeRegion=active;
      root.dataset.routes=String(routes);
      action('routes').setAttribute('aria-pressed',String(routes));
      journey.hidden=!routes;
      heading.innerHTML=(active||routes?tool('back','back','Vue d’ensemble'):'')+
        '<h1>'+(active?regions[active].name:routes?'Itinéraires':'Atlas du monde')+'</h1>';
      info.hidden=true;
      refresh();
    }
    function overview() {
      active=''; routes=false; chosen=null; from.value=to.value=''; path=[];
      orient(-7,view.clientWidth<620 ? 54 : 42);
      labels(true);
      updateView(); aim(.4165,.5,1);
    }
    function enterRegion(key) {
      const r=regions[key];
      active=key; chosen=null; routes=false; path=[];
      updateView();
      labels(true);
      const scale=three?(w<560?2.54:r.scale*1.1):w<560?Math.min(r.scale,1.76):r.scale;
      aim(r.center[0]/1000,r.center[1]/1000,scale);
    }
    function itinerary() {
      const a=from.value,b=to.value;
      path=a!==''&&b!=='' ? pathBetween(+a,+b) : [a,b].filter(Boolean).map(Number);
      if (a===b && a!=='') directions.textContent='Ces deux repères désignent le même lieu.';
      else if (path.length>1) {
        directions.innerHTML='<ol>'+path.map((id,i)=>{
          const leg=edges.find(([u,v])=>(u===id&&v===path[i-1])||(v===id&&u===path[i-1]));
          return '<li>'+(i?icon('arrow'):'')+'<button type="button" data-step="'+id+'">'+places[id].name+'</button>'+
            (leg?.[3]?'<small>'+leg[3]+'</small>':'')+'</li>';
        }).join('')+'</ol>';
      } else directions.textContent=a===''?'Choisissez un départ sur la carte ou dans la liste.':'Choisissez une arrivée pour tracer le chemin.';
      refresh();
    }
    function openRoutes(origin) {
      active=''; routes=true; chosen=null;
      labels(true);
      from.value=origin??''; to.value='';
      updateView(); itinerary(); aim(.4165,.5,1);
    }
    function zoom(factor,px=w/2,py=h/2) {
      const old=target.z, z=limit(old*factor,1,4.5);
      if (z===1 && active) { overview(); return; }
      if(three) {
        const [u,v]=model.pan(px-w/2,py-h/2);
        aim(target.x+u*(1-old/z),target.y+v*(1-old/z),z);
        return;
      }
      aim(target.x+(px-w/2)/bw*(1/old-1/z),target.y+(py-h/2)/bh*(1/old-1/z),z);
    }
    function showPlace(id) {
      if (routes) {
        if (!from.value||to.value) { from.value=id; to.value=''; }
        else to.value=id;
        itinerary();
        return;
      }
      const p=places[id]; chosen=id;
      info.innerHTML='<div><strong>'+p.name+'</strong>'+(p.note?'<span>'+p.note+'</span>':'')+'</div>'+
        tool('start','routes','Partir de ce lieu','Partir d’ici')+tool('dismiss','close','Fermer le lieu');
      info.hidden=false; refresh();
    }
    function expand() {
      if (document.fullscreenElement===root) { document.exitFullscreen(); return; }
      if (root.classList.contains('np-at-wide')) { root.classList.remove('np-at-wide'); syncExpand(); return; }
      const wide=()=>{ root.classList.add('np-at-wide'); syncExpand(); };
      if (root.requestFullscreen && document.fullscreenEnabled) root.requestFullscreen().catch(wide);
      else wide();
    }
    function syncExpand() {
      const open=document.fullscreenElement===root||root.classList.contains('np-at-wide');
      const el=action('expand');
      el.innerHTML=icon(open?'shrink':'expand');
      el.title=open?'Quitter le plein écran':'Plein écran'; el.setAttribute('aria-label',el.title);
      root.dataset.wide=String(open);
      size();
    }
    root.addEventListener('fullscreenchange',syncExpand);
    from.addEventListener('change',itinerary); to.addEventListener('change',itinerary);
    function labels(show) {
      root.dataset.labels=String(show);
      action('labels').setAttribute('aria-pressed',String(show));
      if(!show) info.hidden=true;
    }
    const commands={
      'locate':locatePlayer,
      'reset':overview,'back':overview,'zoom-in':()=>zoom(1.38),'zoom-out':()=>zoom(1/1.38),
      'routes':()=>routes ? overview() : openRoutes(), 'end':overview,
      'terrain':()=>useModel(!three),
      'motion':()=>setMotion(!motion),
      'clock':()=>openClock(modes.hidden),
      'day':()=>chooseLight('day'),'night':()=>chooseLight('night'),'auto':()=>chooseLight('auto'),
      'labels':()=>labels(root.dataset.labels!=='true'),
      'rotate-left':()=>orient(target.angle-30,target.pitch),
      'rotate-right':()=>orient(target.angle+30,target.pitch),
      'tilt':()=>orient(target.angle,target.pitch<35?42:target.pitch<57?68:27),
      'swap':()=>{ const v=to.value; to.value=from.value; from.value=v; itinerary(); },
      'expand':expand,'start':()=>openRoutes(chosen),
      'dismiss':()=>{ chosen=null; info.hidden=true; refresh(); }
    };
    root.addEventListener('click',event=>{
      if(!modes.hidden&&!event.target.closest('.np-at-clock')) openClock(false);
      const b=event.target.closest('button');
      if (!b) return;
      if (moved && view.contains(b) && event.detail) return;
      if (b.dataset.region) {
        enterRegion(b.dataset.region);
        if (b.classList.contains('np-at-pin')) view.focus({preventScroll:true});
        if (root.getBoundingClientRect().top<-10) root.scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'});
      } else if (b.hasAttribute('data-place')) showPlace(+b.dataset.place);
      else if (b.hasAttribute('data-step')) {
        const p=places[+b.dataset.step];
        aim(p.x/1000,p.y/1000,2.4);
      } else commands[b.dataset.action]?.();
    });
    root.addEventListener('keydown',e=>{
      if (e.key==='Escape'&&!modes.hidden) {
        e.stopPropagation(); openClock(false); clock.focus({preventScroll:true}); return;
      }
      if (e.key==='Escape' && root.dataset.wide==='true') {
        e.stopPropagation(); if (!document.fullscreenElement) expand(); return;
      }
      if (e.key==='Escape' && (!info.hidden||active||routes)) {
        e.stopPropagation(); info.hidden?overview():commands.dismiss(); view.focus({preventScroll:true}); return;
      }
      if (e.target!==view) return;
      if (three && (target.z===1||e.shiftKey) && e.key.startsWith('Arrow')) {
        orient(target.angle+(e.key==='ArrowRight'?15:e.key==='ArrowLeft'?-15:0),
          target.pitch+(e.key==='ArrowUp'?8:e.key==='ArrowDown'?-8:0));
        e.preventDefault(); e.stopPropagation(); return;
      }
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if (delta) aim(target.x+delta[0]*80/(bw*target.z),target.y+delta[1]*80/(bh*target.z),target.z);
      else if (['+','='].includes(e.key)) zoom(1.38);
      else if (e.key==='-') zoom(1/1.38);
      else if (e.key==='Home') overview();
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
      if (e.button!==0) return;
      if (!fingers.size) moved=false;
      fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      drag=anchor();
      e.target.setPointerCapture(e.pointerId);
    });
    view.addEventListener('pointermove',e=>{
      const rect=view.getBoundingClientRect();
      if (fingers.has(e.pointerId) && drag) {
        fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
        const cur=anchor(), dx=cur.x-drag.x, dy=cur.y-drag.y;
        if (!moved && !cur.dist && Math.hypot(dx,dy)<5) return;
        moved=true; steady=true; view.classList.add('np-at-grab');
        if (cur.dist&&drag.dist) zoom(cur.dist/drag.dist,cur.x-rect.left,cur.y-rect.top);
        if (three && !cur.dist && (target.z===1||e.shiftKey)) {
          orient(target.angle+dx*.32,target.pitch+dy*.22);
        } else if(three) {
          const [u,v]=model.pan(dx,dy); aim(target.x-u,target.y-v,target.z);
        } else aim(target.x-dx/(bw*target.z),target.y-dy/(bh*target.z),target.z);
        drag=cur;
      } else if (motion&&e.pointerType==='mouse') {
        move((e.clientX-rect.left)/w*2-1,(e.clientY-rect.top)/h*2-1);
      }
    });
    function release(e) {
      fingers.delete(e.pointerId); drag=anchor();
      if (!drag) { steady=false; view.classList.remove('np-at-grab'); }
    }
    view.addEventListener('pointerup',release);
    view.addEventListener('pointercancel',release);
    view.addEventListener('pointerleave',()=>move(0,0));
    view.addEventListener('dblclick',e=>{
      if (e.target.closest('button')) return;
      const rect=view.getBoundingClientRect();
      zoom(1.6,e.clientX-rect.left,e.clientY-rect.top);
    });
    view.addEventListener('wheel',e=>{
      if (!three && !e.ctrlKey && !e.shiftKey && root.dataset.wide!=='true') return;
      if (three && !e.ctrlKey && !e.shiftKey && e.deltaY>0 && target.z===1 && root.dataset.wide!=='true') return;
      e.preventDefault();
      const rect=view.getBoundingClientRect();
      zoom(Math.exp(-limit(e.deltaY,-150,150)*.002),e.clientX-rect.left,e.clientY-rect.top);
    },{passive:false});
    const observer=new ResizeObserver(size);
    observer.observe(view);
    const visibility=new IntersectionObserver(entries=>{
      visible=entries[0].isIntersecting;
      last=0;
      if (visible) { size(); wake(); }
    });
    visibility.observe(root);
    root.addEventListener('np:show',()=>{overview(); size();});
    // The Compagnon keeps tabs in the DOM while switching between them.
    const resume=()=>{ if (root.isConnected) refresh(); else document.removeEventListener('visibilitychange',resume); };
    document.addEventListener('visibilitychange',resume);
    action('terrain').hidden=true;
    updateLight(0); setMotion(motion); overview(); size(); setTerrain(); initModel();
  }
  window.NPCartes={render};
})();
