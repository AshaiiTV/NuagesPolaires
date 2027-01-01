/* Atlas RP. Une même scène sonore suit le cadrage manuel et le survol. */
(() => {
  'use strict';
  const tracks=['vent','feuilles','cascade','oiseaux','nuit','roseaux','aurore','pluie','canopee','tonnerre'];
  // « aurore » est le thème de harpe commun. Les cinq variations entrent
  // lorsque leur paysage ou leur phénomène devient perceptible.
  const themes=['sylve','vestiges','brumes','tempete','boreale'];
  // Part du thème local par rapport à la harpe. Le lac garde la harpe seule.
  const regional={
    foret:['sylve',1],z2:['sylve',.72],cite:['vestiges',.74],canyon:['vestiges',1],
    z4:['vestiges',.65],marais:['brumes',1],z3:['brumes',.77],z1:['sylve',.60],z5:['brumes',.63]
  };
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
    const focus=land*close*(1-.58*snow)*(1-haze);
    const voice=key=>focus*smooth(.35,.91,parts[key]/norm);
    const woods=voice('sylve'),ruins=voice('vestiges'),marsh=voice('brumes')+land*haze;
    const harp=.78+.13*night+.11*dusk+.13*(1-near);
    return {
      aurore:harp*(1-.92*tempest-.68*lights-.39*woods-.60*ruins-.52*marsh),
      sylve:.89*woods,vestiges:.94*ruins,brumes:marsh,
      tempete:1.54*tempest,boreale:1.18*lights,
      cutoff:11400-5400*night-2800*(.46*snow+.24*mist)-2050*wet+4700*lights+2200*tempest
    };
  }
  // Les districts sont ceux du rendu météo, après application de la brume.
  // Les lieux secondaires héritent du milieu de leur région.
  function mix({x,z,azimuth,span,night,dusk,zones,falls,seconds=0,weatherFade=1,aurora=0}){
    const sum=[0,0,0,0,0,0];
    const parts={sylve:0,vestiges:0,brumes:0};
    let total=0,water=0,pan=0,rain=0,drops=0,storm=0,wind=0,approach=0,cloud=0,mist=0,snow=0;
    for(const area of zones){
      const tone=colors[area.climateKey];
      if(!tone||area.amount<=0)continue;
      const dx=(x-area.x)/area.rx,dz=(z-area.z)/area.rz;
      const weight=area.amount*Math.exp(-1.6*(dx*dx+dz*dz));
      for(let i=0;i<tone.length;i++)sum[i]+=weight*tone[i];
      const theme=regional[area.climateKey];
      if(theme)parts[theme[0]]+=weight*theme[1];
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
    for(const fall of falls){
      const dx=fall.x-x,dz=fall.z-z;
      const strength=Math.exp(-(dx*dx+dz*dz)/320);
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
    return {
      vent:.19*(1-clamp(total/.24)*near)+.72*air*local*(1-.45*cover)+.31*breeze*near,
      feuilles:leaves*local*(.75+.32*breeze)*(1-.26*night)*(1-.61*wet-.45*cover),
      cascade:Math.max(stream*local,.74*water*near),
      pluie:.78*rain*weather*near,canopee:.88*drops*weather*near,
      oiseaux:birds*local*(1-night)*(1-shelter),
      nuit:owls*local*night*(1-.83*shelter),roseaux:pond*local*(.8+.2*night),
      pan:pan*water,
      ...score({parts,norm,near,night,dusk,aurora,wet,storm:storm*weather,approach:approach*weather,
        cloud:cloud*weather,mist:mist*weather,snow:snow*weather})
    };
  }

  // Écouter les mêmes décharges que la maquette. Les lieux d'une même
  // région partagent une impulsion, on ne garde que l'écho le plus proche.
  function strike(frame,meteo){
    if(frame.still||!frame.weatherFade)return null;
    let best=null;
    for(const area of frame.zones){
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
  function create(root,readFrame,icon){
    const button=root.querySelector('[data-action=sound]');
    const controls=root.querySelector('.np-at-volumes');
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context){button.hidden=controls.hidden=true;return null;}
    const volume=key=>controls.querySelector('[data-volume='+key+']');
    const layers=new Map(),pending=new Set(),failed=new Set();
    let context,master,nature,music,filter,pan,loading,stopTimer,last=-Infinity;
    let thunderBuffer,echo;
    let enabled=false,automatic=true,active=false,closed=false;
    const audible=()=>enabled&&active&&!closed&&!document.hidden&&root.isConnected;
    function state(value){
      if(root.dataset.audio===value)return;
      root.dataset.audio=value;
      button.setAttribute('aria-pressed',String(enabled));
      button.setAttribute('aria-busy',String(value==='loading'));
      button.title=value==='error'?'Son indisponible · Réessayer':enabled?'Couper le son':'Activer le son';
      button.setAttribute('aria-label',button.title);
      button.innerHTML=icon(enabled?'sound':'quiet');
    }
    function levels(){
      if(!context)return;
      music.gain.setTargetAtTime((volume('music').valueAsNumber/100)**2,context.currentTime,.05);
      nature.gain.setTargetAtTime((volume('nature').valueAsNumber/100)**2,context.currentTime,.05);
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
      if(echo&&(frame.still||!frame.weatherFade||!frame.zones.includes(echo.area)||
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
      // Conserver la harpe pendant le décodage ou si un thème manque.
      // Un aller-retour sur la carte ne redémarre jamais une phrase à zéro.
      for(const key of themes){
        if(layers.has(key)||sound[key]<.025)continue;
        sound.aurore=Math.max(sound.aurore,.76*sound[key]);
        if(!pending.has(key)&&!failed.has(key)&&volume('music').valueAsNumber>0){
          pending.add(key);
          add(key).catch(()=>failed.add(key)).finally(()=>pending.delete(key));
        }
      }
      // Dégager les cordes sous l'averse sans atténuer le tonnerre ni
      // toucher à l'ambiance si l'on écoute la nature seule.
      if(layers.has('tempete')){
        const space=1-.15*sound.tempete*clamp(volume('music').valueAsNumber/59);
        sound.pluie*=space;sound.canopee*=space;sound.vent*=space;
      }
      for(const [key,gain] of layers){
        const fade=key==='aurore'||themes.includes(key)?1.05:key==='vent'?1.1:.65;
        gain.setTargetAtTime(sound[key],now,fade);
      }
      thunder(frame,now);
      filter.frequency.setTargetAtTime(sound.cutoff,now,1.1);
      pan?.pan.setTargetAtTime(sound.pan,now,.55);
    }
    function open(){
      try{context=new Context({sampleRate:32000});}catch{context=new Context();}
      const gain=()=>{const node=context.createGain();node.gain.value=0;return node;};
      master=gain();nature=gain();music=gain();filter=context.createBiquadFilter();
      filter.type='lowpass';filter.frequency.value=10500;filter.Q.value=-.5;
      filter.connect(music);music.connect(master);nature.connect(master);
      pan=context.createStereoPanner?.();
      pan?.connect(nature);
      const limiter=context.createDynamicsCompressor();
      limiter.threshold.value=-6;limiter.knee.value=5;limiter.ratio.value=8;
      master.connect(limiter);limiter.connect(context.destination);
      levels();
    }
    async function add(key){
      let raw;
      if(window.NPAtlasAudioFiles){
        const data=window.NPAtlasAudioFiles[key].split(',')[1];
        raw=Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer;
      }else{
        const result=await fetch(new URL('../audio/atlas/'+key+'.mp3',script));
        if(!result.ok)throw new Error('Piste indisponible');
        raw=await result.arrayBuffer();
      }
      const buffer=await context.decodeAudioData(raw);
      if(closed)return;
      if(key==='tonnerre'){thunderBuffer=buffer;return;}
      const source=context.createBufferSource(),gain=context.createGain();
      if(key!=='aurore')crossfade(source,buffer,{boreale:2.6,brumes:3.2,vestiges:1.9,sylve:.45}[key]);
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
      source.start(0,source.loopStart);
      update(true);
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
        master.gain.setTargetAtTime(1,context.currentTime,.22);
        state(layers.size?'playing':'loading');
        update(true);
        const missing=tracks.filter(k=>k==='tonnerre'?!thunderBuffer:!layers.has(k));
        if(!loading&&missing.length){
          loading=Promise.allSettled(missing.map(add)).then(()=>{
            loading=null;
            if(!audible())return;
            if(!layers.size)failure();
            else state('playing');
          });
        }
      }catch{failure();}
    }
    controls.addEventListener('input',()=>{levels();update(true);});
    state('muted');
    return {
      update,
      toggle(){automatic=false;enabled=!enabled;if(enabled)failed.clear();sync();},
      fullscreen(on){if(automatic){enabled=on;sync();}},
      visible(on){active=on;sync();},
      dispose(){
        closed=true;clearTimeout(stopTimer);cancelThunder();layers.clear();thunderBuffer=null;
        context?.close().catch(()=>{});
      }
    };
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={mix,strike};
  else window.NPAtlasAudio={create};
})();
