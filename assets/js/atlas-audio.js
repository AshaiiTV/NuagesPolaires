/* Atlas RP. Une même scène sonore suit le cadrage manuel et le survol. */
(() => {
  'use strict';
  const tracks=['vent','feuilles','cascade','oiseaux','nuit','roseaux','aurore','pluie','canopee','tonnerre'];
  // « aurore » reste le thème commun de la vue d'ensemble.
  const regional={
    foret:'sylve',cite:'vestiges',marais:'brumes',canyon:'canyon',north:'nord',
    z1:'z1',z2:'z2',z3:'z3',z4:'z4',z5:'z5'
  };
  const melodies=Object.values(regional);
  const themes=[...melodies,'tempete','boreale'];
  const owners=Object.fromEntries(Object.entries(regional).map(([region,theme])=>[theme,region]));
  const localNature=['cascade','roseaux'];
  const localTracks=[...melodies,...localNature];
  // La maquette transmet les clés autorisées, même au début du fondu,
  // où le volume et la visibilité du nouveau territoire valent encore zéro.
  function available(key,allowed){
    if(!allowed)return true;
    if(key==='roseaux')return allowed.has('marais')||allowed.has('z3');
    if(key==='cascade')return ['cite','canyon','north','z1','z3','z4','z5'].some(k=>allowed.has(k));
    return !owners[key]||allowed.has(owners[key]);
  }
  const openArea=(area,allowed)=>!allowed||allowed.has(area.key||area.climateKey);
  const openCue=(cue,allowed)=>cue&&melodies.includes(cue.theme)&&available(cue.theme,allowed)&&
    (!allowed||!cue.key||allowed.has(cue.key));
  const guarded=key=>/^(nord|z[1-5])$/.test(key);
  function themeFor(zone,parents=globalThis.NPAtlasLieux?.siteParents){
    const region=parents?.[zone]||zone;
    return region==='nord'?'nord':regional[region];
  }
  // Les deux projections suivent exactement l'ouverture du terrain en 3D.
  function crescendo(amount){
    const open=clamp(amount);
    return {gain:1.72*open**1.15,cutoff:850+11900*open**1.4};
  }
  // Vent, feuillage, eaux vives, oiseaux, vie nocturne et roseaux.
  const colors={
    cite:   [.58,.27,.12,.43,.33,.00],
    foret:  [.17,.91,.05,.80,.72,.01],
    marais: [.20,.30,.00,.33,.82,.86],
    canyon: [.79,.06,.24,.14,.15,.00],
    north:  [.39,.16,.69,.34,.34,.11],
    z1:     [.40,.17,.76,.35,.19,.09],
    z2:     [.26,.71,.05,.74,.57,.05],
    z3:     [.25,.38,.20,.53,.78,.70],
    z4:     [.92,.04,.00,.09,.13,.00],
    z5:     [.86,.02,.08,.04,.07,.00]
  };
  const clamp=v=>Math.max(0,Math.min(1,v));
  function smooth(a,b,v){
    const t=clamp((v-a)/(b-a));
    return t*t*(3-2*t);
  }
  function score({parts,norm,near,night,dusk,aurora,storm,approach,wet,cloud,mist,snow}){
    // Au loin la harpe reprend la ligne principale. Les districts qui se
    // chevauchent se partagent la même place dans l'orchestration.
    const close=smooth(.28,.80,near);
    const tempest=Math.max(smooth(.12,.45,storm),.14*approach);
    const lights=(1-tempest)*smooth(.005,.31,aurora*(1-.34*cloud));
    const land=1-tempest-lights;
    const haze=Math.max(.82*smooth(.42,.94,mist),.58*smooth(.25,.95,wet));
    const focus=land*close*(1-.35*snow)*(1-.44*haze);
    const harp=.78+.13*night+.11*dusk+.13*(1-near);
    const score={
      tempete:1.54*tempest,boreale:1.18*lights,
      cutoff:11400-5400*night-2800*(.46*snow+.24*mist)-2050*wet+4700*lights+2200*tempest
    };
    let accent=0;
    for(const key of melodies){
      const part=focus*smooth(.3,.86,(parts[key]||0)/norm);
      score[key]=part*(key==='sylve'?.89:key==='vestiges'?.94:1);
      accent+=part*(key==='sylve'?.39:.64);
    }
    score.aurore=harp*(1-.92*tempest-.68*lights-accent);
    return score;
  }
  // Les districts sont ceux du rendu météo, après application de la brume.
  // Les lieux secondaires héritent du milieu de leur région.
  function mix({x,z,azimuth,span,night,dusk,zones,falls,allowed,seconds=0,weatherFade=1,aurora=0,discovery}){
    const forestOnly=allowed?.size===1&&allowed.has('foret');
    const cascades=available('cascade',allowed);
    const sum=[0,0,0,0,0,0];
    const parts={};
    let total=0,water=0,pan=0,rain=0,drops=0,storm=0,wind=0,approach=0,cloud=0,mist=0,snow=0;
    for(const area of zones){
      if(!openArea(area,allowed))continue;
      const tone=colors[area.climateKey];
      if(!tone||area.amount<=0)continue;
      const dx=(x-area.x)/area.rx,dz=(z-area.z)/area.rz;
      // Tant que la forêt est seule, déplacer la caméra dans la brume ne
      // fait pas basculer le mix vers le paysage qu'elle masque.
      const weight=forestOnly?area.amount:area.amount*Math.exp(-1.6*(dx*dx+dz*dz));
      for(let i=0;i<tone.length;i++)sum[i]+=weight*tone[i];
      const theme=regional[area.climateKey];
      if(theme)parts[theme]=(parts[theme]||0)+weight;
      const state=area.state;
      if(state){
        const shower=state.rain??0;
        const leaves=tone[1];
        rain+=weight*shower*(1-.45*leaves);
        drops+=weight*shower*leaves;
        storm+=weight*(state.storm??0);
        mist+=weight*(state.mist??0);
        snow+=weight*(state.snow??0);
        cloud+=weight*(state.cloud??0);
        approach+=weight*(state.approach??0);
        // Même oscillation que les rafales sur les particules du paysage.
        const gust=.74+.23*Math.sin(.86*seconds+(x-area.x)*.09);
        const front=state.weather==='storm'?1:(state.approach??0);
        wind+=weight*((state.wind??.25)-.25+front*gust);
      }
      total+=weight;
    }
    if(cascades)for(const fall of falls){
      if(allowed&&fall.region&&!allowed.has(fall.region))continue;
      const dx=fall.x-x,dz=fall.z-z;
      const progress=fall.region?zones.find(area=>area.key===fall.region)?.amount||0:1;
      const strength=progress*Math.exp(-(dx*dx+dz*dz)/320);
      if(strength<=water)continue;
      water=strength;
      pan=Math.tanh((dx*Math.cos(azimuth)-dz*Math.sin(azimuth))/15)*.47;
    }
    const near=1/(1+Math.pow(span/133,2));
    const norm=Math.max(.24,total),local=near/norm;
    const [air,leaves,stream,birds,owls,pond]=sum;
    const weather=weatherFade/norm,wet=(rain+.45*drops)*weather;
    const cover=clamp((.46*snow+.24*mist)*weather),breeze=wind*weather;
    const shelter=clamp(.65*wet+.33*storm*weather+.7*cover);
    const sound={
      vent:.19*(1-clamp(total/.24)*near)+.72*air*local*(1-.45*cover)+.31*breeze*near,
      feuilles:leaves*local*(.75+.32*breeze)*(1-.26*night)*(1-.61*wet-.45*cover),
      cascade:cascades?Math.max(stream*local,.74*water*near):0,
      pluie:.78*rain*weather*near,canopee:.88*drops*weather*near,
      oiseaux:birds*local*(1-night)*(1-shelter),
      nuit:owls*local*night*(1-.83*shelter),roseaux:available('roseaux',allowed)?pond*local*(.8+.2*night):0,
      pan:pan*water,
      ...score({parts,norm,near,night,dusk,aurora,wet,storm:storm*weather,approach:approach*weather,
        cloud:cloud*weather,mist:mist*weather,snow:snow*weather})
    };
    if(openCue(discovery,allowed)){
      const cue=crescendo(discovery.amount);
      for(const key of themes)sound[key]=0;
      sound.aurore=.31*(1-discovery.amount);
      sound[discovery.theme]=cue.gain;
      sound.cutoff=cue.cutoff;
    }
    return sound;
  }

  // Écouter les mêmes décharges que la maquette. Les lieux d'une même
  // région partagent une impulsion, on ne garde que l'écho le plus proche.
  function strike(frame,meteo){
    if(frame.still||!frame.weatherFade)return null;
    let best=null;
    for(const area of frame.zones){
      if(!openArea(area,frame.allowed))continue;
      if(!(area.amount>0 && area.state?.storm>.08))continue;
      const {age,index,cycle}=meteo.impulse(area.climateKey,frame.seconds);
      if(age<0||age>1.47)continue;
      const {u,v}=meteo.strikeOffset(index,cycle);
      const x=area.x+u*area.rx,z=area.z+v*area.rz;
      const distance=Math.hypot(x-frame.x,z-frame.z);
      const level=area.amount*area.state.storm*frame.weatherFade/(1+(distance/43)**2);
      if(level<.07||level<=(best?.level??0))continue;
      const delay=1.5+Math.min(3,distance*.052);
      best={area,x,z,level,due:frame.seconds-age+delay,rate:1+u*.14};
    }
    return best;
  }

  // Préparer le raccord de chaque boucle une seule fois après décodage.
  function crossfade(source,buffer,seconds=1.3){
    const pad=Math.round(.08*buffer.sampleRate),end=buffer.length-pad;
    const n=Math.min(Math.round(seconds*buffer.sampleRate),Math.floor((end-pad)/3));
    for(let i=0;i<buffer.numberOfChannels;i++){
      const pcm=buffer.getChannelData(i);
      for(let j=0;j<n;j++){
        const t=Math.PI*.5*j/n;
        pcm[end-n+j]=pcm[end-n+j]*Math.cos(t)+pcm[pad+j]*Math.sin(t);
      }
    }
    source.loopStart=(pad+n)/buffer.sampleRate;
    source.loopEnd=end/buffer.sampleRate;
  }

  const script=typeof document==='undefined'?'':document.currentScript?.src;
  const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
  function audioContext(){
    try{return new Audio({sampleRate:32000});}catch{return new Audio();}
  }
  async function decode(context,key,signal){
    if(guarded(key)){
      const response=await fetch('/.netlify/functions/atlas-musique?zone='+key,{cache:'no-store',signal});
      if(!response.ok)throw new Error('Thème non disponible');
      return context.decodeAudioData(await response.arrayBuffer());
    }
    if(window.NPAtlasAudioFiles){
      const data=window.NPAtlasAudioFiles[key].split(',')[1];
      return context.decodeAudioData(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
    }
    const response=await fetch(new URL('../audio/atlas/'+key+'.mp3',script),{signal});
    if(!response.ok)throw new Error('Piste indisponible');
    return context.decodeAudioData(await response.arrayBuffer());
  }
  // Choix de la session seulement. Une découverte automatique ne doit pas
  // rétablir un son coupé explicitement dans l'Atlas ou à l'accueil.
  const musicLevel=.59,natureLevel=.68;
  let muted=false,masterLevel=100;
  const masterGain=()=> (masterLevel/100)**2;
  // Les trois commandes ont le même niveau. Le silence garde en mémoire
  // le dernier niveau audible pour le bouton du haut-parleur.
  function volumeControls(root,change){
    const sliders=[];
    for(const group of root.querySelectorAll('.np-at-master')){
      const input=document.createElement('input'),readout=document.createElement('span');
      input.type='range';input.min=0;input.max=100;input.value=0;
      input.dataset.volume='master';
      input.setAttribute('aria-label','Volume général de l’Atlas');
      readout.setAttribute('aria-hidden','true');
      group.append(input,readout);
      sliders.push({input,readout});
      input.addEventListener('input',()=>{
        const level=input.valueAsNumber;
        if(level>0)masterLevel=level;
        muted=level===0;
        change(!muted);
      });
    }
    return {
      show(on){
        const level=on?masterLevel:0;
        for(const {input,readout} of sliders){
          if(input.valueAsNumber!==level)input.value=level;
          input.style.setProperty('--level',level+'%');
          input.setAttribute('aria-valuetext',level+' %');
          readout.textContent=level+' %';
        }
      },
      dispose(){for(const {input,readout} of sliders){input.remove();readout.remove();}}
    };
  }
  function createPremiere(hall,onState){
    if(!Audio)return null;
    let scene,session;
    const controls=volumeControls(hall,on=>{
      if(!on){silence();state('muted');return;}
      if(!session||hall.dataset.music==='blocked'){play();return;}
      controls.show(true);
      session.master?.gain.setTargetAtTime(masterGain(),session.context.currentTime,.025);
    });
    function state(value){
      hall.dataset.music=value;
      controls.show(value==='loading'||value==='playing');
      onState(value);
    }
    function silence(){
      const old=session;
      session=null;
      if(!old)return;
      old.controller.abort();
      old.context.onstatechange=null;
      old.context.close().catch(()=>{});
    }
    function stop(){
      silence();scene=null;state('muted');
    }
    function apply(){
      if(!session?.source||!scene?.ready)return;
      const {context,gain,filter,source}=session;
      // Le décodage peut précéder la première image de plusieurs secondes.
      // Ne pas consommer l'introduction pendant le chargement du paysage.
      if(!session.playing){
        session.playing=true;
        source.start(0,entryOffset(scene.key,source.buffer));
      }
      const cue=crescendo(scene.amount);
      gain.gain.setTargetAtTime(cue.gain*musicLevel**2,context.currentTime,.075);
      filter.frequency.setTargetAtTime(cue.cutoff,context.currentTime,.1);
      if(scene.finished&&!session.finished){
        session.finished=true;
        // Tenir la dernière note pendant le titre, puis retrouver le silence.
        gain.gain.setTargetAtTime(0,context.currentTime+1.4,.72);
        source.stop(context.currentTime+6);
      }
    }
    function visibility(){
      if(!session)return;
      const {context}=session;
      if(document.hidden)context.suspend().catch(()=>{});
      else context.resume().catch(()=>{});
    }
    function play(){
      if(!scene)return;
      silence();
      let context;
      try{context=audioContext();}catch{state('blocked');return;}
      const part=session={context,controller:new AbortController()};
      const fail=()=>{if(session===part){silence();state('blocked');}};
      const ready=async()=>{
        if(session!==part||document.hidden)return;
        if(context.state!=='running'){state('blocked');return;}
        if(part.started){if(part.source)state('playing');return;}
        part.started=true;
        state('loading');
        try{
          const buffer=await decode(context,scene.key,part.controller.signal);
          if(session!==part)return;
          const source=part.source=context.createBufferSource();
          const gain=part.gain=context.createGain(),filter=part.filter=context.createBiquadFilter();
          gain.gain.value=0;filter.frequency.value=850;filter.type='lowpass';
          const master=part.master=context.createGain();
          master.gain.value=masterGain();
          source.buffer=buffer;source.connect(gain);gain.connect(filter);filter.connect(master);master.connect(context.destination);
          source.onended=()=>{if(session===part){silence();state('muted');}};
          state('playing');apply();
        }catch{fail();}
      };
      context.onstatechange=ready;
      state(context.state==='running'?'loading':'blocked');
      context.resume().then(ready).catch(fail);
    }
    document.addEventListener('visibilitychange',visibility);
    state('muted');
    return {
      begin(zone,{still}){
        stop();
        const key=themeFor(zone);
        if(!melodies.includes(key))return;
        scene={key,amount:0,finished:false};
        if(!still&&!muted)play();
      },
      progress(fraction,amount){
        if(!scene)return;
        scene.ready=true;scene.amount=amount;scene.finished=fraction>=1;apply();
      },
      toggle(){
        muted=!!session&&hall.dataset.music!=='blocked';
        if(muted){silence();state('muted');}else play();
      },
      stop,
      dispose(){
        stop();controls.dispose();document.removeEventListener('visibilitychange',visibility);
        muted=false;masterLevel=100;
      }
    };
  }

  // Départs de phrases choisis pour que la résolution tombe sur le titre.
  function entryOffset(key,buffer){
    const seconds={z1:1.9,z3:4.7,z4:8.5,z5:18,canyon:2,brumes:6.5}[key]||0;
    return buffer.duration>seconds+10?seconds:0;
  }
  function create(root,readFrame,icon){
    const buttons=root.querySelectorAll('[data-action=sound],[data-action=reel-sound]');
    if(!Audio)return null;
    const layers=new Map(),pending=new Map(),failed=new Set(),localSources=new Map();
    let context,master,nature,music,filter,pan,loading,stopTimer,last=-Infinity;
    let thunderBuffer,echo;
    let enabled=false,automatic=!muted,active=false,closed=false;
    const audible=()=>enabled&&active&&!closed&&!document.hidden&&root.isConnected;
    const faders=volumeControls(root,on=>{
      automatic=false;
      if(!enabled||!on||!context){
        enabled=on;
        if(on)failed.clear();
        sync();
      }else{
        faders.show(true);
        master.gain.setTargetAtTime(masterGain(),context.currentTime,.025);
      }
    });
    function state(value){
      faders.show(enabled);
      if(root.dataset.audio===value)return;
      root.dataset.audio=value;
      for(const button of buttons){
        button.setAttribute('aria-pressed',String(enabled));
        button.setAttribute('aria-busy',String(value==='loading'));
        button.title=value==='error'?'Son indisponible · Réessayer':enabled?'Couper le son':'Activer le son';
        button.setAttribute('aria-label',button.title);
        button.innerHTML=icon(enabled?'sound':'quiet');
      }
    }
    function cancelThunder(){
      if(!echo)return;
      if(echo.source){
        echo.gain.gain.setTargetAtTime(0,context.currentTime,.08);
        echo.source.stop(context.currentTime+.4);
      }
      echo=null;
    }
    function thunder(frame,now){
      if(!thunderBuffer)return;
      if(echo&&(frame.still||!frame.weatherFade||!frame.zones.includes(echo.area)||!openArea(echo.area,frame.allowed)||
          !echo.area.amount||!echo.area.state?.storm))cancelThunder();
      if(!echo?.source){
        // Un éclair proche peut encore prendre le pas sur un grondement
        // lointain en attente. Ne jamais interrompre un tonnerre déjà lancé.
        const fresh=strike(frame,window.NPAtlasMeteo);
        if(fresh&&(!echo||fresh.level>1.5*echo.level))echo=fresh;
      }
      if(!echo||frame.seconds<echo.due)return;
      const dx=echo.x-frame.x,dz=echo.z-frame.z;
      const direction=Math.tanh((dx*Math.cos(frame.azimuth)-dz*Math.sin(frame.azimuth))/28);
      const volume=echo.area.amount*Math.sqrt(echo.area.state.storm)*frame.weatherFade/
        (1+(dx*dx+dz*dz)/2300+(frame.span/170)**2);
      if(!echo.source){
        const event=echo;
        const source=event.source=context.createBufferSource(),gain=event.gain=context.createGain();
        const stereo=event.pan=context.createStereoPanner?.();
        source.buffer=thunderBuffer;
        source.playbackRate.value=event.rate;
        source.connect(gain);gain.connect(stereo||nature);stereo?.connect(nature);
        gain.gain.value=volume;
        if(stereo)stereo.pan.value=.54*direction;
        source.onended=()=>{
          source.disconnect();gain.disconnect();stereo?.disconnect();
          if(echo===event)echo=null;
        };
        source.start();
      }
      echo.gain.gain.setTargetAtTime(volume,now,.45);
      echo.pan?.pan.setTargetAtTime(.54*direction,now,.35);
    }
    function update(force=false){
      if(!audible()||!context||!layers.size)return;
      const now=context.currentTime;
      if(!force&&now-last<.12)return;
      last=now;
      const frame=readFrame();
      if(!frame)return;
      const sound=mix(frame);
      for(const key of localTracks)if(!available(key,frame.allowed))release(key);
      for(const key of localNature)if(available(key,frame.allowed))requestLayer(key);
      const cue=openCue(frame.discovery,frame.allowed)?frame.discovery:null;
      // Conserver la harpe pendant le décodage ou si un thème manque.
      // Un aller-retour sur la carte ne redémarre jamais une phrase à zéro.
      for(const key of themes){
        if(layers.has(key)||!available(key,frame.allowed)||(sound[key]<.025&&cue?.theme!==key))continue;
        sound.aurore=Math.max(sound.aurore,.76*sound[key]);
        requestLayer(key);
      }
      if(layers.has('tempete')){
        const space=1-.15*sound.tempete;
        sound.pluie*=space;sound.canopee*=space;sound.vent*=space;
      }
      for(const [key,gain] of layers){
        const musical=key==='aurore'||themes.includes(key);
        const transition=cue?.theme===key ? .12 : cue ? .42 : 1.05;
        const fade=musical?transition:key==='vent'?1.1:.65;
        gain.setTargetAtTime(sound[key],now,fade);
      }
      thunder(frame,now);
      filter.frequency.setTargetAtTime(sound.cutoff,now,cue ? .14 : 1.1);
      pan?.pan.setTargetAtTime(sound.pan,now,.55);
    }
    function open(){
      context=audioContext();
      const gain=()=>{const node=context.createGain();node.gain.value=0;return node;};
      master=gain();nature=gain();music=gain();filter=context.createBiquadFilter();
      filter.type='lowpass';filter.frequency.value=10500;filter.Q.value=-.5;
      filter.connect(music);music.connect(master);nature.connect(master);
      pan=context.createStereoPanner?.();
      pan?.connect(nature);
      const limiter=context.createDynamicsCompressor();
      limiter.threshold.value=-6;limiter.knee.value=5;limiter.ratio.value=8;
      master.connect(limiter);limiter.connect(context.destination);
      music.gain.value=musicLevel**2;
      nature.gain.value=natureLevel**2;
    }
    function requestLayer(key){
      if(layers.has(key)||pending.has(key)||failed.has(key))return;
      const request=new AbortController();
      pending.set(key,request);
      return add(key,request.signal).catch(()=>{
        if(!request.signal.aborted)failed.add(key);
      }).finally(()=>{if(pending.get(key)===request)pending.delete(key);});
    }
    async function add(key,signal){
      const buffer=await decode(context,key,signal);
      if(closed||signal?.aborted)return;
      if(localTracks.includes(key)){
        const frame=readFrame();
        if(!frame||!available(key,frame.allowed))return;
      }
      if(key==='tonnerre'){thunderBuffer=buffer;return;}
      const source=context.createBufferSource(),gain=context.createGain();
      if(key!=='aurore')crossfade(source,buffer,{boreale:2.6,brumes:3.2,vestiges:1.9,sylve:.45,
        nord:1.7,z1:1.3,z2:1.2,z3:1.25,z4:1.6,z5:2.2,canyon:1.6}[key]);
      source.buffer=buffer;source.loop=true;
      gain.gain.value=0;
      source.connect(gain);
      if(key==='feuilles'){
        // Réserver les fréquences aiguës aux gouttes qui frappent le feuillage.
        const leaves=context.createBiquadFilter();
        leaves.type='lowpass';leaves.frequency.value=3900;leaves.Q.value=-2;
        gain.connect(leaves);leaves.connect(nature);
      }else if(key==='aurore'||themes.includes(key))gain.connect(filter);
      else gain.connect(key==='cascade'&&pan?pan:nature);
      layers.set(key,gain.gain);
      if(localTracks.includes(key))localSources.set(key,source);
      const premiere=themes.includes(key)&&readFrame()?.discovery?.theme===key;
      source.start(0,premiere?entryOffset(key,buffer):source.loopStart);
      update(true);
    }
    function release(key){
      pending.get(key)?.abort();pending.delete(key);failed.delete(key);
      const source=localSources.get(key);
      if(!source)return;
      layers.get(key).setTargetAtTime(0,context.currentTime,.009);
      source.onended=()=>source.disconnect();
      source.stop(context.currentTime+.05);
      localSources.delete(key);layers.delete(key);
    }
    function conceal(zone){
      const region=zone==='nord'?'north':zone;
      if(echo?.area.key===region)cancelThunder();
      if(!regional[region])return;
      release(regional[region]);
      const frame=readFrame();
      if(frame?.allowed){
        const remaining=new Set(frame.allowed);
        remaining.delete(region);
        for(const key of localNature)if(!available(key,remaining))release(key);
      }
    }
    function failure(){
      if(!audible())return;
      enabled=false;automatic=false;
      context?.suspend().catch(()=>{});
      state('error');
    }
    function sync(){
      if(closed)return;
      clearTimeout(stopTimer);
      if(!audible()){
        cancelThunder();
        state(enabled?'suspended':'muted');
        if(!context)return;
        master.gain.setTargetAtTime(0,context.currentTime,.035);
        const pause=()=>{if(!closed&&!audible())context.suspend().catch(()=>{});};
        if(!active||document.hidden)pause();
        else stopTimer=setTimeout(pause,200);
        return;
      }
      try{
        if(!context)open();
        // Déverrouiller la sortie dans le geste utilisateur, avant tout fetch.
        context.resume().then(()=>{
          if(audible()&&layers.size)state('playing');
        }).catch(failure);
        master.gain.setTargetAtTime(masterGain(),context.currentTime,.09);
        state(layers.size?'playing':'loading');
        update(true);
        // Le geste peut activer le son pendant la reconstruction du relief.
        // Attendre la première vue avant de demander une ambiance régionale.
        const allowed=readFrame()?.allowed??new Set();
        const missing=tracks.filter(k=>available(k,allowed)&&(k==='tonnerre'?!thunderBuffer:!layers.has(k)));
        if(!loading&&missing.length){
          loading=Promise.allSettled(missing.map(requestLayer)).then(()=>{
            loading=null;
            if(!audible())return;
            if(!layers.size)failure();
            else state('playing');
          });
        }
      }catch{failure();}
    }
    state('muted');
    return {
      update,conceal,
      cinema(on){
        if(!automatic||root.dataset.wide==='true')return;
        enabled=on&&!muted&&!!navigator.userActivation?.hasBeenActive;
        sync();
      },
      toggle(){automatic=false;enabled=!enabled;muted=!enabled;if(enabled)failed.clear();sync();},
      fullscreen(on){if(automatic){enabled=on&&!muted;sync();}},
      visible(on){active=on;if(on&&muted)enabled=false;sync();},
      dispose(){
        faders.dispose();
        for(const request of pending.values())request.abort();
        pending.clear();localSources.clear();
        closed=true;clearTimeout(stopTimer);cancelThunder();layers.clear();thunderBuffer=null;
        context?.close().catch(()=>{});
      }
    };
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={mix,strike,themeFor,crescendo};
  else window.NPAtlasAudio={create,createPremiere,themeFor};
})();
